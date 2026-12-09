using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Rentify_Project_api.Data;
using Rentify_Project_api.Models;

namespace Rentify_Project_api.Controllers;

/// <summary>
/// Owner ↔ customer messaging backed by the <see cref="Message"/> table.
///
/// The "Owner" is the single Admin account (RegisterAdmin enforces one), and
/// conversations are *derived* from message pairs rather than stored in their own
/// table. A conversation is therefore keyed by the customer's user id: the owner's
/// thread with customer N is the (Owner, N) pair.
///
/// Attachments: the frontend may post an "attachment" file, but the schema has no
/// attachment column yet. The endpoint accepts the field and stores the text only;
/// attachment persistence is a follow-up (see Message model).
/// </summary>
[ApiController]
[Authorize("UserOrAdmin")]
[Route("api/[controller]")]
public class MessagesController : ControllerBase
{
    private const string OwnerName = "Rentify Owner";

    private readonly AppDbContext _context;
    public MessagesController(AppDbContext context) => _context = context;

    /// <summary>The caller's user id (JWT "sub" claim; MapInboundClaims is off, so the claim name is preserved).</summary>
    private int CurrentUserId()
    {
        var sub = User.FindFirst("sub")?.Value;
        if (!int.TryParse(sub, out var id))
            throw new InvalidOperationException("Authenticated caller has no numeric identity claim.");
        return id;
    }

    /// <summary>The canonical Owner account id, or 0 when no admin has registered yet.</summary>
    private async Task<int> OwnerUserIdAsync() =>
        await _context.Users.AsNoTracking()
            .Where(u => u.LoginType == "Admin")
            .Select(u => u.UserId)
            .FirstOrDefaultAsync();

    private bool IsOwner() => User.IsInRole("Admin");

    // ── GET /api/messages — inbox ─────────────────────────────────────────
    [HttpGet]
    public async Task<IActionResult> List()
    {
        var me = CurrentUserId();
        var owner = await OwnerUserIdAsync();

        // No owner configured yet: an empty inbox is the correct, honest state.
        if (owner == 0)
            return Ok(new { conversations = new object[0] });

        if (IsOwner())
        {
            // Owner sees one conversation per customer that exists.
            var customers = await _context.Customers.AsNoTracking()
                .OrderBy(c => c.FirstName)
                .ToListAsync();

            // All owner↔customer traffic in one round trip, grouped in memory.
            var traffic = await _context.Messages.AsNoTracking()
                .Where(m => m.SenderId == owner || m.RecipientId == owner)
                .ToListAsync();

            var conversations = new List<object>();
            foreach (var c in customers)
            {
                var pair = traffic
                    .Where(m => (m.SenderId == owner && m.RecipientId == c.CustomerId) ||
                                (m.RecipientId == owner && m.SenderId == c.CustomerId))
                    .ToList();
                var last = pair.OrderByDescending(m => m.CreatedAt).FirstOrDefault();
                var unread = pair.Count(m => m.SenderId == c.CustomerId && m.RecipientId == owner && m.ReadAt == null);
                conversations.Add(new
                {
                    id = c.CustomerId,
                    otherParticipantName = $"{c.FirstName} {c.LastName}".Trim(),
                    lastMessage = last?.MessageText,
                    unreadCount = unread,
                    ownerOnline = c.Status, // other participant (the customer) is live
                    lastMessageAt = last?.CreatedAt
                });
            }
            return Ok(new { conversations });
        }

        // Customer: exactly one conversation, with the owner.
        var customerPair = await _context.Messages.AsNoTracking()
            .Where(m => (m.SenderId == owner && m.RecipientId == me) ||
                        (m.SenderId == me && m.RecipientId == owner))
            .ToListAsync();
        var customerLast = customerPair.OrderByDescending(m => m.CreatedAt).FirstOrDefault();
        var customerUnread = customerPair.Count(m => m.SenderId == owner && m.RecipientId == me && m.ReadAt == null);
        var conversation = new
        {
            id = me,
            otherParticipantName = OwnerName,
            lastMessage = customerLast?.MessageText,
            unreadCount = customerUnread,
            ownerOnline = false, // owner's live status is not tracked
            lastMessageAt = customerLast?.CreatedAt
        };
        return Ok(new { conversations = new[] { (object)conversation } });
    }

    // ── POST /api/messages/conversations — start a customer's thread ─────
    [HttpPost("conversations")]
    [Authorize] // only customers reach here (frontend guards !isOwner)
    public IActionResult CreateConversation()
    {
        // Conversations are derived, not stored — there is nothing to insert.
        // Return the customer's own id so the client can address the thread.
        return Ok(new { id = CurrentUserId() });
    }

    // ── GET /api/messages/{conversationId} — the thread ───────────────────
    [HttpGet("{conversationId:int}")]
    public async Task<IActionResult> GetThread(int conversationId)
    {
        var me = CurrentUserId();
        var owner = await OwnerUserIdAsync();
        if (owner == 0)
            return NotFound(new { error = "The Owner account must be configured before messaging is available." });

        int a, b; // a = owner id, b = customer id (the stable conversation key)
        if (IsOwner())
        {
            var cust = await _context.Customers.AsNoTracking().FirstOrDefaultAsync(c => c.CustomerId == conversationId);
            if (cust == null) return NotFound(new { error = "Conversation not found." });
            (a, b) = (owner, conversationId);
        }
        else
        {
            if (conversationId != me) return Unauthorized(new { error = "Not your conversation." });
            (a, b) = (owner, me);
        }

        var pair = await _context.Messages.AsNoTracking()
            .Where(m => (m.SenderId == a && m.RecipientId == b) ||
                        (m.SenderId == b && m.RecipientId == a))
            .OrderBy(m => m.CreatedAt)
            .ToListAsync();

        // Opening the thread clears the caller's unread badge.
        // Set-based update: the pair above is AsNoTracking, so we must not rely on
        // the tracked entities — write ReadAt directly to the matching rows.
        var now = DateTime.UtcNow;
        var other = IsOwner() ? b : a;
        var marked = await _context.Messages
            .Where(m => (m.SenderId == other && m.RecipientId == me)
                    && (m.ReadAt == null))
            .ExecuteUpdateAsync(s => s.SetProperty(m => m.ReadAt, now));
        if (marked > 0)
        {
            // The in-memory copy is untracked, so refresh its read state for the caller.
            pair.Where(m => m.RecipientId == me && m.ReadAt == null)
                .ToList()
                .ForEach(m => m.ReadAt = now);
        }

        var last = pair.OrderByDescending(m => m.CreatedAt).FirstOrDefault();
        var otherName = IsOwner()
            ? await _context.Customers.AsNoTracking()
                .Where(c => c.CustomerId == b)
                .Select(c => c.FirstName + " " + c.LastName)
                .FirstOrDefaultAsync()
            : OwnerName;

        var messages = pair.Select(m => new
        {
            id = m.MessageId,
            text = m.MessageText,
            attachmentUrl = (string?)null, // no attachment column yet
            attachmentName = (string?)null,
            sentAt = m.CreatedAt,
            isMine = m.SenderId == me,
            isRead = m.SenderId == me ? m.ReadAt != null : true
        }).ToList();

        var conversation = new
        {
            id = conversationId,
            otherParticipantName = otherName?.Trim() ?? OwnerName,
            ownerOnline = IsOwner()
                ? await _context.Customers.AsNoTracking().Where(c => c.CustomerId == b).Select(c => c.Status).FirstOrDefaultAsync()
                : false,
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
        var owner = await OwnerUserIdAsync();
        if (owner == 0)
            return NotFound(new { error = "The Owner account must be configured before messaging is available." });

        int sender, receiver;
        if (IsOwner())
        {
            if (conversationId == owner)
                return BadRequest(new { error = "Cannot send a message to yourself." });
            var cust = await _context.Customers.AsNoTracking().FirstOrDefaultAsync(c => c.CustomerId == conversationId);
            if (cust == null) return NotFound(new { error = "Conversation not found." });
            (sender, receiver) = (owner, conversationId);
        }
        else
        {
            if (conversationId != me)
                return Unauthorized(new { error = "Not your conversation." });
            (sender, receiver) = (me, owner);
        }

        var text = Request.Form["text"].ToString() ?? string.Empty;
        // An "attachment" file may be present; it is not persisted yet (no column).

        var message = new Message
        {
            SenderId = sender,
            RecipientId = receiver,
            MessageText = text,
            CreatedAt = DateTime.UtcNow
        };
        _context.Messages.Add(message);
        await _context.SaveChangesAsync();

        return Created($"/api/messages/{conversationId}", new { ok = true, id = message.MessageId });
    }
}
