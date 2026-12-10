using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Rentify_Project_api.Data;
using Rentify_Project_api.Models;
using Rentify_Project_api.Services;

namespace Rentify_Project_api.Controllers;

/// <summary>
/// Staff ↔ customer messaging backed by the <see cref="Message"/> table.
///
/// Customers message the Rentify Staff team from their floating Messages window.
/// Any active Staff (or Admin) account can read and reply to customer threads;
/// messages are persisted in the database so staff can see messages left while
/// offline and customers see staff replies in their message window.
/// </summary>
[ApiController]
[Authorize("UserOrAdmin")]
[Route("api/[controller]")]
public class MessagesController : ControllerBase
{
    private const string StaffTeamName = "Rentify Staff";

    private readonly AppDbContext _context;
    private readonly IWebHostEnvironment? _env;

    public MessagesController(AppDbContext context, IWebHostEnvironment? env = null)
    {
        _context = context;
        _env = env;
    }

    /// <summary>The caller's user id (JWT "sub" claim; MapInboundClaims is off, so the claim name is preserved).</summary>
    private int CurrentUserId()
    {
        var sub = User.FindFirst("sub")?.Value;
        if (!int.TryParse(sub, out var id))
            throw new InvalidOperationException("Authenticated caller has no numeric identity claim.");
        return id;
    }

    private bool IsStaffOrAdmin() => User.IsInRole("Staff") || User.IsInRole("Admin");

    /// <summary>All active Staff and Admin user IDs that represent the Rentify Staff team.</summary>
    private async Task<List<int>> StaffUserIdsAsync() =>
        await _context.Users.AsNoTracking()
            .Where(u => (u.LoginType == "Staff" || u.LoginType == "Admin") && u.IsActive)
            .Select(u => u.UserId)
            .ToListAsync();

    /// <summary>Canonical recipient ID when a customer initiates a message to Staff (prefers active Staff, falls back to active Admin).</summary>
    private async Task<int> PrimaryStaffUserIdAsync()
    {
        var staffId = await _context.Users.AsNoTracking()
            .Where(u => u.LoginType == "Staff" && u.IsActive)
            .OrderBy(u => u.UserId)
            .Select(u => u.UserId)
            .FirstOrDefaultAsync();
        if (staffId != 0) return staffId;

        return await _context.Users.AsNoTracking()
            .Where(u => u.LoginType == "Admin" && u.IsActive)
            .OrderBy(u => u.UserId)
            .Select(u => u.UserId)
            .FirstOrDefaultAsync();
    }

    private async Task<bool> HasActiveStaffAsync() =>
        await _context.Users.AsNoTracking()
            .AnyAsync(u => u.LoginType == "Staff" && u.IsActive);

    // ── GET /api/messages — inbox ─────────────────────────────────────────
    [HttpGet]
    public async Task<IActionResult> List()
    {
        var me = CurrentUserId();
        var staffIds = await StaffUserIdsAsync();

        // No staff or admin configured yet: an empty inbox is the honest state.
        if (staffIds.Count == 0)
            return Ok(new { conversations = new object[0] });

        if (IsStaffOrAdmin())
        {
            // Staff/Admin sees one conversation per customer that exists.
            var customers = await _context.Customers.AsNoTracking()
                .OrderBy(c => c.FirstName)
                .ToListAsync();

            var traffic = await _context.Messages.AsNoTracking()
                .Where(m => m.SupportRequestId == null &&
                            (staffIds.Contains(m.SenderId) || staffIds.Contains(m.RecipientId)))
                .Select(m => new
                {
                    m.SenderId,
                    m.RecipientId,
                    m.MessageText,
                    m.AttachmentName,
                    m.CreatedAt,
                    m.ReadAt,
                    CustomerId = staffIds.Contains(m.SenderId) ? m.RecipientId : m.SenderId
                })
                .ToListAsync();

            var trafficByCustomer = traffic
                .Where(m => !staffIds.Contains(m.CustomerId))
                .GroupBy(m => m.CustomerId)
                .ToDictionary(g => g.Key, g => g.OrderByDescending(x => x.CreatedAt).ToList());

            var conversations = new List<object>();
            foreach (var c in customers)
            {
                trafficByCustomer.TryGetValue(c.CustomerId, out var pair);
                var last = pair?.FirstOrDefault();
                var unread = pair?.Count(m => m.SenderId == c.CustomerId && staffIds.Contains(m.RecipientId) && m.ReadAt == null) ?? 0;
                conversations.Add(new
                {
                    id = c.CustomerId,
                    otherParticipantName = $"{c.FirstName} {c.LastName}".Trim(),
                    lastMessage = !string.IsNullOrWhiteSpace(last?.MessageText)
                        ? last!.MessageText
                        : (last?.AttachmentName != null ? $"📎 {last.AttachmentName}" : null),
                    unreadCount = unread,
                    ownerOnline = c.Status,
                    lastMessageAt = last?.CreatedAt
                });
            }
            return Ok(new { conversations });
        }

        // Customer: exactly one conversation, with Rentify Staff.
        var customerPair = await _context.Messages.AsNoTracking()
            .Where(m => m.SupportRequestId == null &&
                        ((staffIds.Contains(m.SenderId) && m.RecipientId == me) ||
                         (m.SenderId == me && staffIds.Contains(m.RecipientId))))
            .ToListAsync();
        var customerLast = customerPair.OrderByDescending(m => m.CreatedAt).FirstOrDefault();
        var customerUnread = customerPair.Count(m => staffIds.Contains(m.SenderId) && m.RecipientId == me && m.ReadAt == null);
        var staffOnline = await HasActiveStaffAsync();
        var conversation = new
        {
            id = me,
            otherParticipantName = StaffTeamName,
            lastMessage = !string.IsNullOrWhiteSpace(customerLast?.MessageText)
                ? customerLast!.MessageText
                : (customerLast?.AttachmentName != null ? $"📎 {customerLast.AttachmentName}" : null),
            unreadCount = customerUnread,
            ownerOnline = staffOnline,
            lastMessageAt = customerLast?.CreatedAt
        };
        return Ok(new { conversations = new[] { (object)conversation } });
    }

    // ── GET /api/messages/unread-count ──────────────────────────────────
    [HttpGet("unread-count")]
    public async Task<IActionResult> UnreadCount()
    {
        var me = CurrentUserId();
        var staffIds = await StaffUserIdsAsync();
        if (staffIds.Count == 0)
            return Ok(new { unreadCount = 0 });

        int count;
        if (IsStaffOrAdmin())
        {
            count = await _context.Messages.AsNoTracking()
                .CountAsync(m => m.SupportRequestId == null
                    && !staffIds.Contains(m.SenderId)
                    && staffIds.Contains(m.RecipientId)
                    && m.ReadAt == null);
        }
        else
        {
            count = await _context.Messages.AsNoTracking()
                .CountAsync(m => m.SupportRequestId == null
                    && staffIds.Contains(m.SenderId)
                    && m.RecipientId == me
                    && m.ReadAt == null);
        }

        return Ok(new { unreadCount = count });
    }

    // ── GET /api/messages/support-threads — customer's support requests + staff replies ─
    [HttpGet("support-threads")]
    public async Task<IActionResult> GetSupportThreads()
    {
        var me = CurrentUserId();
        var staffIds = await StaffUserIdsAsync();

        var requests = await _context.SupportRequests.AsNoTracking()
            .Where(sr => sr.UserId == me)
            .OrderByDescending(sr => sr.CreatedAt)
            .ToListAsync();

        var requestIds = requests.Select(r => r.RequestId).ToList();
        var replies = requestIds.Count > 0
            ? await _context.Messages.AsNoTracking()
                .Where(m => m.SupportRequestId != null && requestIds.Contains(m.SupportRequestId.Value))
                .OrderBy(m => m.CreatedAt)
                .ToListAsync()
            : new List<Message>();

        var repliesByRequest = replies
            .GroupBy(m => m.SupportRequestId!.Value)
            .ToDictionary(g => g.Key, g => g.ToList());

        var threads = requests.Select(sr =>
        {
            repliesByRequest.TryGetValue(sr.RequestId, out var reqReplies);
            var messages = new List<object>
            {
                new
                {
                    id = $"req-{sr.RequestId}-0",
                    text = sr.Message,
                    attachmentUrl = (string?)null,
                    attachmentName = (string?)null,
                    sentAt = sr.CreatedAt,
                    isMine = true,
                    isRead = true
                }
            };
            if (reqReplies != null)
            {
                foreach (var m in reqReplies)
                {
                    var isMine = m.SenderId == me && !staffIds.Contains(m.SenderId);
                    messages.Add(new
                    {
                        id = m.MessageId.ToString(),
                        text = m.MessageText,
                        attachmentUrl = m.AttachmentUrl,
                        attachmentName = m.AttachmentName,
                        sentAt = m.CreatedAt,
                        isMine,
                        isRead = true
                    });
                }
            }
            return new
            {
                requestId = sr.RequestId,
                category = sr.Category,
                subject = sr.Subject,
                status = sr.Status,
                createdAt = sr.CreatedAt,
                messages
            };
        }).ToList();

        return Ok(new { threads });
    }

    // ── POST /api/messages/conversations — start a customer's thread ─────
    [HttpPost("conversations")]
    [Authorize]
    public IActionResult CreateConversation()
    {
        return Ok(new { id = CurrentUserId() });
    }

    // ── GET /api/messages/{conversationId} — the thread ───────────────────
    [HttpGet("{conversationId:int}")]
    public async Task<IActionResult> GetThread(int conversationId)
    {
        var me = CurrentUserId();
        var staffIds = await StaffUserIdsAsync();
        if (staffIds.Count == 0)
            return NotFound(new { error = "A Staff account must be configured before messaging is available." });

        int customerId;
        if (IsStaffOrAdmin())
        {
            var cust = await _context.Customers.AsNoTracking().FirstOrDefaultAsync(c => c.CustomerId == conversationId);
            if (cust == null) return NotFound(new { error = "Conversation not found." });
            customerId = conversationId;
        }
        else
        {
            if (conversationId != me) return Unauthorized(new { error = "Not your conversation." });
            customerId = me;
        }

        var pair = await _context.Messages
            .Where(m => m.SupportRequestId == null &&
                        ((staffIds.Contains(m.SenderId) && m.RecipientId == customerId) ||
                         (m.SenderId == customerId && staffIds.Contains(m.RecipientId))))
            .OrderBy(m => m.CreatedAt)
            .ToListAsync();

        // Opening the thread clears the caller's unread badge.
        var now = DateTime.UtcNow;
        var unreadToMark = IsStaffOrAdmin()
            ? pair.Where(m => m.SenderId == customerId && staffIds.Contains(m.RecipientId) && m.ReadAt == null).ToList()
            : pair.Where(m => staffIds.Contains(m.SenderId) && m.RecipientId == me && m.ReadAt == null).ToList();

        if (unreadToMark.Count > 0)
        {
            foreach (var msg in unreadToMark)
                msg.ReadAt = now;
            await _context.SaveChangesAsync();
        }

        var last = pair.OrderByDescending(m => m.CreatedAt).FirstOrDefault();
        var otherName = IsStaffOrAdmin()
            ? await _context.Customers.AsNoTracking()
                .Where(c => c.CustomerId == customerId)
                .Select(c => c.FirstName + " " + c.LastName)
                .FirstOrDefaultAsync()
            : StaffTeamName;

        var staffOnline = IsStaffOrAdmin()
            ? await _context.Customers.AsNoTracking().Where(c => c.CustomerId == customerId).Select(c => c.Status).FirstOrDefaultAsync()
            : await HasActiveStaffAsync();

        var isStaffCaller = IsStaffOrAdmin();
        var messages = pair.Select(m =>
        {
            var isMine = isStaffCaller ? staffIds.Contains(m.SenderId) : m.SenderId == me;
            return new
            {
                id = m.MessageId,
                text = m.MessageText,
                attachmentUrl = m.AttachmentUrl,
                attachmentName = m.AttachmentName,
                sentAt = m.CreatedAt,
                isMine,
                isRead = isMine ? m.ReadAt != null : true
            };
        }).ToList();

        var conversation = new
        {
            id = conversationId,
            otherParticipantName = otherName?.Trim() ?? StaffTeamName,
            ownerOnline = staffOnline,
            lastMessage = last?.MessageText,
            unreadCount = 0,
            lastMessageAt = last?.CreatedAt
        };

        return Ok(new { conversation, messages });
    }

    // ── POST /api/messages/{conversationId} — send ────────────────────────
    [HttpPost("{conversationId:int}")]
    [Consumes("multipart/form-data")]
    public async Task<IActionResult> Send(int conversationId)
    {
        var me = CurrentUserId();
        var primaryStaff = await PrimaryStaffUserIdAsync();
        if (primaryStaff == 0)
            return NotFound(new { error = "A Staff account must be configured before messaging is available." });

        int sender, receiver;
        if (IsStaffOrAdmin())
        {
            var staffIds = await StaffUserIdsAsync();
            if (staffIds.Contains(conversationId))
                return BadRequest(new { error = "Cannot send a message to a staff account here." });
            var cust = await _context.Customers.AsNoTracking().FirstOrDefaultAsync(c => c.CustomerId == conversationId);
            if (cust == null) return NotFound(new { error = "Conversation not found." });
            (sender, receiver) = (me, conversationId);
        }
        else
        {
            if (conversationId != me)
                return Unauthorized(new { error = "Not your conversation." });
            (sender, receiver) = (me, primaryStaff);
        }

        var text = (Request.Form["text"].ToString() ?? string.Empty).Trim();
        var attachment = Request.Form.Files.GetFile("attachment");
        if (string.IsNullOrWhiteSpace(text) && attachment == null)
            return BadRequest(new { error = "Message text or an attachment is required." });

        string? attachmentUrl = null;
        string? attachmentName = null;
        if (attachment != null)
        {
            try
            {
                (attachmentUrl, attachmentName) = await MessageAttachmentHelper.SaveAsync(attachment, _env);
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { error = ex.Message });
            }
        }

        var message = new Message
        {
            SenderId = sender,
            RecipientId = receiver,
            MessageText = text,
            AttachmentUrl = attachmentUrl,
            AttachmentName = attachmentName,
            CreatedAt = DateTime.UtcNow
        };
        _context.Messages.Add(message);
        await _context.SaveChangesAsync();

        return Created($"/api/messages/{conversationId}", new
        {
            ok = true,
            id = message.MessageId,
            attachmentUrl,
            attachmentName
        });
    }
}
