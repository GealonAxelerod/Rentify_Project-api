using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Rentify_Project_api.Data;
using Rentify_Project_api.DTO.Incoming;
using Rentify_Project_api.Models;
using Rentify_Project_api.Services;

namespace Rentify_Project_api.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class StaffController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly IAdminService _adminService;
    private readonly IWebHostEnvironment? _env;

    public StaffController(AppDbContext context, IAdminService adminService, IWebHostEnvironment? env = null)
    {
        _context = context;
        _adminService = adminService;
        _env = env;
    }

    /// <summary>Get all staff applications.</summary>
    [Authorize("AdminOnly")]
    [HttpGet("applications")]
    public async Task<IActionResult> GetApplications()
    {
        var apps = await _context.StaffApplications
            .Include(a => a.Applicant)
            .Include(a => a.Listing)
            .ToListAsync();
        return Ok(apps);
    }

    /// <summary>Get a staff application by ID.</summary>
    [Authorize("AdminOnly")]
    [HttpGet("applications/{id}")]
    public async Task<IActionResult> GetApplicationById(int id)
    {
        var app = await _context.StaffApplications
            .Include(a => a.Applicant)
            .Include(a => a.Listing)
            .Include(a => a.Reviewer)
            .FirstOrDefaultAsync(a => a.ApplicationId == id);
        return app == null ? NotFound() : Ok(app);
    }

    // No raw "create application" endpoint here on purpose: the review flow
    // (AdminService.ReviewApplicationAsync) builds the staff account from
    // ApplicantPasswordHash, so applications must come from the auth routes
    // that store it — POST /api/auth/register-staff and /api/auth/apply-staff.

    /// <summary>Get all staff assignments.</summary>
    [Authorize("AdminOnly")]
    [HttpGet("assignments")]
    public async Task<IActionResult> GetAssignments()
    {
        var assignments = await _context.StaffAssignments
            .Include(a => a.StaffUser)
            .Include(a => a.Listing)
            .ToListAsync();
        return Ok(assignments);
    }

    /// <summary>Assign staff to a listing.</summary>
    [Authorize("AdminOnly")]
    [HttpPost("assignments")]
    public async Task<IActionResult> Assign([FromBody] CreateStaffAssignmentRequest request)
    {
        var assignment = new StaffAssignment
        {
            UserId = request.UserId,
            ListingId = request.ListingId,
            Active = request.Active,
            ActiveAt = request.Active ? DateTime.UtcNow : null
        };
        _context.StaffAssignments.Add(assignment);
        await _context.SaveChangesAsync();
        return Ok(assignment);
    }

    // ── Staff workspace read endpoints (AdminOrStaff) ────────────────────

    /// <summary>
    /// Bookings list for the staff workspace — same projection as the admin
    /// bookings dashboard but accessible to Staff role.
    /// GET /api/staff/bookings
    /// </summary>
    [Authorize("AdminOrStaff")]
    [HttpGet("bookings")]
    public async Task<IActionResult> GetBookings()
    {
        var bookings = await _adminService.GetAdminBookingsAsync();
        return Ok(bookings);
    }

    /// <summary>
    /// Listings list for the staff workspace — same projection as the admin
    /// items dashboard but accessible to Staff role.
    /// GET /api/staff/listings
    /// </summary>
    [Authorize("AdminOrStaff")]
    [HttpGet("listings")]
    public async Task<IActionResult> GetListings()
    {
        var items = await _adminService.GetAdminItemsAsync();
        return Ok(items);
    }

    /// <summary>
    /// Create a listing from the staff workspace. Same logic as the admin
    /// POST /api/admin/items — delegates to the shared AdminService.
    /// POST /api/staff/listings
    /// </summary>
    [Authorize("AdminOrStaff")]
    [HttpPost("listings")]
    public async Task<IActionResult> CreateListing([FromBody] AdminItemCreateRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        var item = await _adminService.CreateAdminItemAsync(request);
        return Created($"api/staff/listings/{item.Id}", item);
    }

    /// <summary>
    /// Update listing information (title, owner, category, daily rate) from the staff workspace.
    /// PUT /api/staff/listings/{id}
    /// </summary>
    [Authorize("AdminOrStaff")]
    [HttpPut("listings/{id}")]
    public async Task<IActionResult> UpdateListing(int id, [FromBody] AdminItemCreateRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        var updated = await _adminService.UpdateAdminItemAsync(id, request);
        return updated == null ? NotFound() : Ok(updated);
    }

    /// <summary>
    /// Approve or reject a listing from the staff workspace.
    /// POST /api/staff/listings/{id}/approvals
    /// </summary>
    [Authorize("AdminOrStaff")]
    [HttpPost("listings/{id}/approvals")]
    public async Task<IActionResult> ApproveListing(int id, [FromBody] CreateApprovalRequest request)
    {
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var reviewerUserId))
            return Unauthorized();

        var listing = await _context.Listings.FindAsync(id);
        if (listing == null) return NotFound();

        var approval = new ListingApproval
        {
            ListingId = id,
            ReviewerUserId = reviewerUserId,
            Decision = request.Decision,
            ReviewedAt = DateTime.UtcNow,
            Notes = request.Notes
        };
        _context.ListingApprovals.Add(approval);

        // Reflect decision on the listing status
        if (request.Decision?.ToLowerInvariant() == "approved")
            listing.Status = "active";
        else if (request.Decision?.ToLowerInvariant() == "rejected")
            listing.Status = "rejected";

        await _context.SaveChangesAsync();
        // Return a plain DTO — the entity has navigation properties (Listing, Reviewer → User)
        // that form circular references and cause a JSON serialization exception.
        return Ok(new
        {
            approval.ApprovalId,
            approval.ListingId,
            approval.ReviewerUserId,
            approval.Decision,
            approval.ReviewedAt,
            approval.Notes
        });
    }

    private static readonly HashSet<string> AllowedRentalStatuses = new(StringComparer.OrdinalIgnoreCase)
    {
        "submitted", "under_review", "ready", "active", "completed", "cancelled"
    };

    /// <summary>
    /// Update a booking's status from the staff workspace.
    /// PATCH /api/staff/bookings/{id}/status
    /// </summary>
    [Authorize("AdminOrStaff")]
    [HttpPatch("bookings/{id}/status")]
    public async Task<IActionResult> UpdateBookingStatus(int id, [FromBody] UpdateStatusRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        var normalizedStatus = (request.Status ?? string.Empty).Trim().ToLowerInvariant();
        if (!AllowedRentalStatuses.Contains(normalizedStatus))
            return BadRequest(new { error = $"Invalid status '{request.Status}'. Allowed: submitted, under_review, ready, active, completed, cancelled." });

        var rental = await _context.Rentals.FindAsync(id);
        if (rental == null) return NotFound();

        var oldStatus = rental.Status;
        var changedBy = int.TryParse(User.FindFirst("sub")?.Value, out var sub) ? sub : (int?)null;
        rental.Status = normalizedStatus;
        _context.RentalStatusHistories.Add(new RentalStatusHistory
        {
            RentalId = id,
            OldStatus = oldStatus,
            NewStatus = normalizedStatus,
            ChangedBy = changedBy,
            ChangedAt = DateTime.UtcNow
        });
        _context.ActivityLogs.Add(new ActivityLog
        {
            UserId = changedBy,
            Action = $"RentalStatusChanged:{normalizedStatus}",
            EntityType = "Rental",
            EntityId = id,
            OccurredAt = DateTime.UtcNow
        });
        var notifType = await _context.NotificationTypes.FirstOrDefaultAsync(nt => nt.TypeName == "BookingStatus");
        if (notifType == null)
        {
            notifType = new NotificationType { TypeName = "BookingStatus", Description = "Rental status updated" };
            _context.NotificationTypes.Add(notifType);
            await _context.SaveChangesAsync();
        }
        _context.Notifications.Add(new Notification
        {
            UserId = rental.CustomerUserId,
            NotificationTypeId = notifType.NotificationTypeId,
            Message = $"Your rental #{id} status was updated from '{oldStatus}' to '{normalizedStatus}'.",
            CreatedAt = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();

        var updated = await _context.Rentals
            .Include(r => r.Customer).ThenInclude(c => c!.User)
            .Include(r => r.Listing).ThenInclude(l => l!.Category)
            .Include(r => r.Payments)
            .FirstAsync(r => r.RentalId == id);
        return Ok(BookingMapper.Map(updated));
    }

    /// <summary>
    /// Verify a rental booking by its tracking number (QR code verification).
    /// GET /api/staff/verify-tracking/{trackingNumber}
    /// </summary>
    [Authorize("AdminOrStaff")]
    [HttpGet("verify-tracking/{trackingNumber}")]
    public async Task<IActionResult> VerifyTracking(string trackingNumber)
    {
        var code = (trackingNumber ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(code))
            return BadRequest(new { error = "Tracking number is required." });

        var rental = await _context.Rentals
            .Include(r => r.Customer).ThenInclude(c => c!.User)
            .Include(r => r.Listing).ThenInclude(l => l!.Category)
            .Include(r => r.Payments)
            .FirstOrDefaultAsync(r => r.TrackingNumber == code);
        if (rental == null)
            return NotFound(new { error = "No rental found for that tracking number." });

        return Ok(BookingMapper.Map(rental));
    }

    /// <summary>
    /// Inclusive access mode: staff-assisted / kiosk booking for walk-in customers without devices.
    /// POST /api/staff/assisted-booking
    /// </summary>
    [Authorize("AdminOrStaff")]
    [HttpPost("assisted-booking")]
    public async Task<IActionResult> CreateAssistedBooking([FromBody] StaffAssistedBookingRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var staffUserId))
            return Unauthorized();

        var listing = await _context.Listings.AsNoTracking().FirstOrDefaultAsync(l => l.ListingId == request.ListingId);
        if (listing == null)
            return BadRequest(new { error = $"Listing {request.ListingId} does not exist." });
        if (!string.Equals(listing.Status, "active", StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(listing.Status, "approved", StringComparison.OrdinalIgnoreCase))
            return BadRequest(new { error = $"Listing '{listing.Title}' is not available for booking." });

        var days = (request.EndDate.ToDateTime(TimeOnly.MinValue) - request.StartDate.ToDateTime(TimeOnly.MinValue)).Days;
        if (days < 1)
            return BadRequest(new { error = "End date must be after start date." });

        var overlapping = await _context.Rentals.AnyAsync(r =>
            r.ListingId == request.ListingId &&
            r.Status != "cancelled" &&
            r.StartDate < request.EndDate &&
            r.EndDate > request.StartDate);
        if (overlapping)
            return Conflict(new { error = "This listing is already booked for the selected dates." });

        var email = request.CustomerEmail.Trim().ToLowerInvariant();
        var customerUser = await _context.Users.Include(u => u.Customer).FirstOrDefaultAsync(u => u.Email == email);
        if (customerUser == null)
        {
            customerUser = new User
            {
                Email = email,
                UserName = request.CustomerName.Trim(),
                LoginType = "User",
                IsActive = true,
                CreatedAt = DateTime.UtcNow
            };
            customerUser.PasswordHash = new Microsoft.AspNetCore.Identity.PasswordHasher<User>()
                .HashPassword(customerUser, Guid.NewGuid().ToString("N"));
            _context.Users.Add(customerUser);
            await _context.SaveChangesAsync();

            var parts = request.CustomerName.Trim().Split(' ', 2, StringSplitOptions.RemoveEmptyEntries);
            _context.Customers.Add(new Customer
            {
                CustomerId = customerUser.UserId,
                FirstName = parts.Length > 0 ? parts[0] : request.CustomerName.Trim(),
                LastName = parts.Length > 1 ? parts[1] : string.Empty,
                Phone = request.CustomerPhone?.Trim(),
                Status = false
            });
            await _context.SaveChangesAsync();
        }

        var trackingNumber = $"RT-{DateTime.UtcNow:yyyyMMdd}-{Guid.NewGuid().ToString("N")[..8].ToUpperInvariant()}";
        var total = days * listing.DailyRate;
        var rental = new Rental
        {
            ListingId = listing.ListingId,
            CustomerUserId = customerUser.UserId,
            StartDate = request.StartDate,
            EndDate = request.EndDate,
            Channel = "kiosk",
            Status = "submitted",
            TrackingNumber = trackingNumber,
            CreatedAt = DateTime.UtcNow
        };
        _context.Rentals.Add(rental);
        await _context.SaveChangesAsync();

        _context.RentalStatusHistories.Add(new RentalStatusHistory
        {
            RentalId = rental.RentalId,
            OldStatus = null,
            NewStatus = "submitted",
            ChangedBy = staffUserId,
            ChangedAt = DateTime.UtcNow
        });
        _context.Payments.Add(new Payment
        {
            RentalId = rental.RentalId,
            Amount = total,
            Provider = request.PaymentMethod ?? "cod",
            Status = "pending"
        });
        _context.ActivityLogs.Add(new ActivityLog
        {
            UserId = staffUserId,
            Action = "AssistedBookingCreated",
            EntityType = "Rental",
            EntityId = rental.RentalId,
            OccurredAt = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();

        return StatusCode(StatusCodes.Status201Created, new
        {
            rental.RentalId,
            rental.TrackingNumber,
            rental.Status,
            rental.Channel,
            total
        });
    }

    // ── Staff Messages & Complaints (AdminOrStaff) ────────────────────────

    /// <summary>
    /// Returns all customer direct message threads and support/complaint requests
    /// from the database for the Staff "Messages &amp; Complaints" inbox.
    /// GET /api/staff/messages
    /// </summary>
    [Authorize("AdminOrStaff")]
    [HttpGet("messages")]
    public async Task<IActionResult> GetMessages()
    {
        var staffUsers = await _context.Users.AsNoTracking()
            .Where(u => u.LoginType == "Staff" || u.LoginType == "Admin")
            .Select(u => new { u.UserId, u.UserName })
            .ToListAsync();
        var staffIds = staffUsers.Select(u => u.UserId).ToHashSet();
        var staffNameMap = staffUsers.ToDictionary(
            u => u.UserId,
            u => string.IsNullOrWhiteSpace(u.UserName) ? "Rentify Staff" : u.UserName);

        var customers = await _context.Customers.AsNoTracking()
            .ToDictionaryAsync(c => c.CustomerId, c => $"{c.FirstName} {c.LastName}".Trim());

        var users = await _context.Users.AsNoTracking()
            .Select(u => new { u.UserId, u.UserName, u.Email })
            .ToDictionaryAsync(u => u.UserId);

        var threads = new List<StaffThreadDto>();

        // 1. Direct customer <-> staff chat threads (SupportRequestId == null)
        var directMessages = await _context.Messages.AsNoTracking()
            .Where(m => m.SupportRequestId == null &&
                        (staffIds.Contains(m.SenderId) || staffIds.Contains(m.RecipientId)))
            .OrderBy(m => m.CreatedAt)
            .ToListAsync();

        var groupedDirect = directMessages
            .Select(m => new
            {
                Message = m,
                CustomerId = staffIds.Contains(m.SenderId) ? m.RecipientId : m.SenderId
            })
            .Where(x => !staffIds.Contains(x.CustomerId))
            .GroupBy(x => x.CustomerId);

        foreach (var group in groupedDirect)
        {
            var customerId = group.Key;
            var msgs = group.Select(x => x.Message).OrderBy(m => m.CreatedAt).ToList();
            if (msgs.Count == 0) continue;

            var userInfo = users.GetValueOrDefault(customerId);
            var customerName = customers.GetValueOrDefault(customerId);
            if (string.IsNullOrWhiteSpace(customerName))
                customerName = !string.IsNullOrWhiteSpace(userInfo?.UserName) ? userInfo.UserName : $"Customer #{customerId}";

            var unreadCount = msgs.Count(m => m.SenderId == customerId && m.ReadAt == null);
            var threadMessages = msgs.Select(m =>
            {
                var isStaff = staffIds.Contains(m.SenderId);
                return new StaffThreadMessageDto
                {
                    Id = m.MessageId.ToString(),
                    From = isStaff ? "staff" : "customer",
                    SenderName = isStaff
                        ? staffNameMap.GetValueOrDefault(m.SenderId, "Rentify Staff")
                        : customerName,
                    Text = m.MessageText,
                    AttachmentUrl = m.AttachmentUrl,
                    AttachmentName = m.AttachmentName,
                    SentAt = m.CreatedAt
                };
            }).ToList();

            threads.Add(new StaffThreadDto
            {
                Id = $"msg-{customerId}",
                Type = "message",
                CustomerId = customerId,
                CustomerName = customerName,
                CustomerEmail = userInfo?.Email ?? string.Empty,
                Subject = "Direct Message (Customer Support)",
                Category = "message",
                Status = unreadCount > 0 ? "open" : "resolved",
                CreatedAt = msgs[0].CreatedAt,
                Messages = threadMessages
            });
        }

        // 2. Support requests & complaints from SupportRequests table
        var supportRequests = await _context.SupportRequests.AsNoTracking()
            .OrderByDescending(sr => sr.CreatedAt)
            .ToListAsync();

        var supportReplies = await _context.Messages.AsNoTracking()
            .Where(m => m.SupportRequestId != null)
            .OrderBy(m => m.CreatedAt)
            .ToListAsync();

        var repliesByRequest = supportReplies
            .GroupBy(m => m.SupportRequestId!.Value)
            .ToDictionary(g => g.Key, g => g.ToList());

        foreach (var sr in supportRequests)
        {
            var customerId = sr.UserId ?? 0;
            var userInfo = customerId > 0 ? users.GetValueOrDefault(customerId) : null;
            var customerName = customerId > 0 ? customers.GetValueOrDefault(customerId) : null;
            if (string.IsNullOrWhiteSpace(customerName))
                customerName = !string.IsNullOrWhiteSpace(userInfo?.UserName) ? userInfo.UserName : "Customer";

            var threadMessages = new List<StaffThreadMessageDto>
            {
                new()
                {
                    Id = $"req-{sr.RequestId}-0",
                    From = "customer",
                    SenderName = customerName,
                    Text = sr.Message,
                    SentAt = sr.CreatedAt
                }
            };

            if (repliesByRequest.TryGetValue(sr.RequestId, out var replies))
            {
                foreach (var reply in replies)
                {
                    var isStaff = staffIds.Contains(reply.SenderId);
                    threadMessages.Add(new StaffThreadMessageDto
                    {
                        Id = reply.MessageId.ToString(),
                        From = isStaff ? "staff" : "customer",
                        SenderName = isStaff
                            ? staffNameMap.GetValueOrDefault(reply.SenderId, "Rentify Staff")
                            : customerName,
                        Text = reply.MessageText,
                        AttachmentUrl = reply.AttachmentUrl,
                        AttachmentName = reply.AttachmentName,
                        SentAt = reply.CreatedAt
                    });
                }
            }

            var normalizedStatus = string.Equals(sr.Status, "resolved", StringComparison.OrdinalIgnoreCase)
                ? "resolved"
                : "open";
            var subjectLabel = string.IsNullOrWhiteSpace(sr.Category)
                ? sr.Subject
                : $"[{sr.Category}] {sr.Subject}";

            threads.Add(new StaffThreadDto
            {
                Id = $"req-{sr.RequestId}",
                Type = "support",
                CustomerId = sr.UserId,
                CustomerName = customerName,
                CustomerEmail = userInfo?.Email ?? string.Empty,
                Subject = subjectLabel,
                Category = sr.Category,
                Status = normalizedStatus,
                CreatedAt = sr.CreatedAt,
                Messages = threadMessages
            });
        }

        var ordered = threads
            .OrderByDescending(t => t.Messages.LastOrDefault()?.SentAt ?? t.CreatedAt)
            .ToList();

        return Ok(new { threads = ordered });
    }

    /// <summary>
    /// Staff replies to a customer direct message thread ("msg-{customerId}") or
    /// support request ("req-{requestId}"). Persisted to the Messages table.
    /// POST /api/staff/messages/{threadId}/reply
    /// </summary>
    [Authorize("AdminOrStaff")]
    [HttpPost("messages/{threadId}/reply")]
    public async Task<IActionResult> ReplyToMessageThread(string threadId, [FromBody] StaffMessageReplyRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var staffUserId))
            return Unauthorized();

        var text = request.Text.Trim();
        if (string.IsNullOrWhiteSpace(text))
            return BadRequest(new { error = "Reply text is required." });

        var staffUser = await _context.Users.AsNoTracking()
            .Where(u => u.UserId == staffUserId)
            .Select(u => u.UserName)
            .FirstOrDefaultAsync();
        var senderName = string.IsNullOrWhiteSpace(staffUser) ? "Rentify Staff" : staffUser;
        var now = DateTime.UtcNow;

        if (threadId.StartsWith("msg-", StringComparison.OrdinalIgnoreCase) &&
            int.TryParse(threadId[4..], out var customerId))
        {
            var customerExists = await _context.Users.AsNoTracking().AnyAsync(u => u.UserId == customerId);
            if (!customerExists)
                return NotFound(new { error = "Customer conversation not found." });

            // Mark unread customer messages as read when staff replies.
            var unread = await _context.Messages
                .Where(m => m.SupportRequestId == null && m.SenderId == customerId && m.ReadAt == null)
                .ToListAsync();
            foreach (var u in unread)
                u.ReadAt = now;

            var reply = new Message
            {
                SenderId = staffUserId,
                RecipientId = customerId,
                MessageText = text,
                CreatedAt = now
            };
            _context.Messages.Add(reply);
            await NotifyCustomerOfReplyAsync(customerId, "New reply from Rentify Staff in your Messages inbox.");
            await _context.SaveChangesAsync();

            return StatusCode(StatusCodes.Status201Created, new StaffThreadMessageDto
            {
                Id = reply.MessageId.ToString(),
                From = "staff",
                SenderName = senderName,
                Text = reply.MessageText,
                SentAt = reply.CreatedAt
            });
        }

        if (threadId.StartsWith("req-", StringComparison.OrdinalIgnoreCase) &&
            int.TryParse(threadId[4..], out var requestId))
        {
            var sr = await _context.SupportRequests.FirstOrDefaultAsync(r => r.RequestId == requestId);
            if (sr == null)
                return NotFound(new { error = "Support request not found." });

            var reply = new Message
            {
                SenderId = staffUserId,
                RecipientId = sr.UserId ?? staffUserId,
                SupportRequestId = sr.RequestId,
                MessageText = text,
                CreatedAt = now
            };
            _context.Messages.Add(reply);
            if (sr.UserId.HasValue)
                await NotifyCustomerOfReplyAsync(sr.UserId.Value, $"Staff replied to your support request: \"{sr.Subject}\".");
            await _context.SaveChangesAsync();

            return StatusCode(StatusCodes.Status201Created, new StaffThreadMessageDto
            {
                Id = reply.MessageId.ToString(),
                From = "staff",
                SenderName = senderName,
                Text = reply.MessageText,
                SentAt = reply.CreatedAt
            });
        }

        return BadRequest(new { error = "Invalid thread identifier." });
    }

    private async Task NotifyCustomerOfReplyAsync(int customerUserId, string messageText)
    {
        var notifType = await _context.NotificationTypes.FirstOrDefaultAsync(nt => nt.TypeName == "Message");
        if (notifType == null)
        {
            notifType = new NotificationType { TypeName = "Message", Description = "Staff message or support reply" };
            _context.NotificationTypes.Add(notifType);
            await _context.SaveChangesAsync();
        }
        _context.Notifications.Add(new Notification
        {
            UserId = customerUserId,
            NotificationTypeId = notifType.NotificationTypeId,
            Message = messageText,
            CreatedAt = DateTime.UtcNow
        });
    }

    /// <summary>
    /// Staff replies with an optional image/document attachment via multipart/form-data.
    /// POST /api/staff/messages/{threadId}/reply-with-attachment
    /// </summary>
    [Authorize("AdminOrStaff")]
    [HttpPost("messages/{threadId}/reply-with-attachment")]
    [Consumes("multipart/form-data")]
    public async Task<IActionResult> ReplyToMessageThreadWithAttachment(string threadId)
    {
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var staffUserId))
            return Unauthorized();

        var text = (Request.Form["text"].ToString() ?? string.Empty).Trim();
        var attachment = Request.Form.Files.GetFile("attachment");
        if (string.IsNullOrWhiteSpace(text) && attachment == null)
            return BadRequest(new { error = "Reply text or an attachment is required." });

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

        var staffUser = await _context.Users.AsNoTracking()
            .Where(u => u.UserId == staffUserId)
            .Select(u => u.UserName)
            .FirstOrDefaultAsync();
        var senderName = string.IsNullOrWhiteSpace(staffUser) ? "Rentify Staff" : staffUser;
        var now = DateTime.UtcNow;

        if (threadId.StartsWith("msg-", StringComparison.OrdinalIgnoreCase) &&
            int.TryParse(threadId[4..], out var customerId))
        {
            var customerExists = await _context.Users.AsNoTracking().AnyAsync(u => u.UserId == customerId);
            if (!customerExists)
                return NotFound(new { error = "Customer conversation not found." });

            var unread = await _context.Messages
                .Where(m => m.SupportRequestId == null && m.SenderId == customerId && m.ReadAt == null)
                .ToListAsync();
            foreach (var u in unread)
                u.ReadAt = now;

            var reply = new Message
            {
                SenderId = staffUserId,
                RecipientId = customerId,
                MessageText = text,
                AttachmentUrl = attachmentUrl,
                AttachmentName = attachmentName,
                CreatedAt = now
            };
            _context.Messages.Add(reply);
            await NotifyCustomerOfReplyAsync(customerId, "New reply from Rentify Staff in your Messages inbox.");
            await _context.SaveChangesAsync();

            return StatusCode(StatusCodes.Status201Created, new StaffThreadMessageDto
            {
                Id = reply.MessageId.ToString(),
                From = "staff",
                SenderName = senderName,
                Text = reply.MessageText,
                AttachmentUrl = reply.AttachmentUrl,
                AttachmentName = reply.AttachmentName,
                SentAt = reply.CreatedAt
            });
        }

        if (threadId.StartsWith("req-", StringComparison.OrdinalIgnoreCase) &&
            int.TryParse(threadId[4..], out var requestId))
        {
            var sr = await _context.SupportRequests.FirstOrDefaultAsync(r => r.RequestId == requestId);
            if (sr == null)
                return NotFound(new { error = "Support request not found." });

            var reply = new Message
            {
                SenderId = staffUserId,
                RecipientId = sr.UserId ?? staffUserId,
                SupportRequestId = sr.RequestId,
                MessageText = text,
                AttachmentUrl = attachmentUrl,
                AttachmentName = attachmentName,
                CreatedAt = now
            };
            _context.Messages.Add(reply);
            if (sr.UserId.HasValue)
                await NotifyCustomerOfReplyAsync(sr.UserId.Value, $"Staff replied to your support request: \"{sr.Subject}\".");
            await _context.SaveChangesAsync();

            return StatusCode(StatusCodes.Status201Created, new StaffThreadMessageDto
            {
                Id = reply.MessageId.ToString(),
                From = "staff",
                SenderName = senderName,
                Text = reply.MessageText,
                AttachmentUrl = reply.AttachmentUrl,
                AttachmentName = reply.AttachmentName,
                SentAt = reply.CreatedAt
            });
        }

        return BadRequest(new { error = "Invalid thread identifier." });
    }

    /// <summary>
    /// Updates the status ("open" or "resolved") of a customer message thread or support request.
    /// PATCH /api/staff/messages/{threadId}/status
    /// </summary>
    [Authorize("AdminOrStaff")]
    [HttpPatch("messages/{threadId}/status")]
    public async Task<IActionResult> UpdateMessageThreadStatus(string threadId, [FromBody] StaffThreadStatusRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        var normalized = request.Status.Trim().ToLowerInvariant();
        if (normalized != "open" && normalized != "resolved")
            return BadRequest(new { error = "Status must be 'open' or 'resolved'." });

        if (threadId.StartsWith("req-", StringComparison.OrdinalIgnoreCase) &&
            int.TryParse(threadId[4..], out var requestId))
        {
            var sr = await _context.SupportRequests.FirstOrDefaultAsync(r => r.RequestId == requestId);
            if (sr == null)
                return NotFound(new { error = "Support request not found." });

            sr.Status = normalized;
            await _context.SaveChangesAsync();
            return Ok(new { id = threadId, status = normalized });
        }

        if (threadId.StartsWith("msg-", StringComparison.OrdinalIgnoreCase) &&
            int.TryParse(threadId[4..], out var customerId))
        {
            var msgs = await _context.Messages
                .Where(m => m.SupportRequestId == null && m.SenderId == customerId)
                .OrderByDescending(m => m.CreatedAt)
                .ToListAsync();
            if (msgs.Count == 0)
                return NotFound(new { error = "Customer conversation not found." });

            if (normalized == "resolved")
            {
                var now = DateTime.UtcNow;
                foreach (var m in msgs.Where(m => m.ReadAt == null))
                    m.ReadAt = now;
            }
            else
            {
                msgs[0].ReadAt = null;
            }

            await _context.SaveChangesAsync();
            return Ok(new { id = threadId, status = normalized });
        }

        return BadRequest(new { error = "Invalid thread identifier." });
    }
}

public class StaffThreadDto
{
    public string Id { get; set; } = string.Empty;
    public string Type { get; set; } = string.Empty;
    public int? CustomerId { get; set; }
    public string CustomerName { get; set; } = string.Empty;
    public string CustomerEmail { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Status { get; set; } = "open";
    public DateTime CreatedAt { get; set; }
    public List<StaffThreadMessageDto> Messages { get; set; } = new();
}

public class StaffThreadMessageDto
{
    public string Id { get; set; } = string.Empty;
    public string From { get; set; } = string.Empty;
    public string SenderName { get; set; } = string.Empty;
    public string Text { get; set; } = string.Empty;
    public string? AttachmentUrl { get; set; }
    public string? AttachmentName { get; set; }
    public DateTime SentAt { get; set; }
}

public class StaffMessageReplyRequest
{
    [System.ComponentModel.DataAnnotations.Required]
    [System.ComponentModel.DataAnnotations.StringLength(4000, MinimumLength = 1)]
    public string Text { get; set; } = string.Empty;
}

public class StaffThreadStatusRequest
{
    [System.ComponentModel.DataAnnotations.Required]
    public string Status { get; set; } = string.Empty;
}

public class StaffAssistedBookingRequest
{
    [System.ComponentModel.DataAnnotations.Range(1, int.MaxValue)]
    public int ListingId { get; set; }

    [System.ComponentModel.DataAnnotations.Required]
    [System.ComponentModel.DataAnnotations.StringLength(100, MinimumLength = 2)]
    public string CustomerName { get; set; } = string.Empty;

    [System.ComponentModel.DataAnnotations.Required]
    [System.ComponentModel.DataAnnotations.EmailAddress]
    [System.ComponentModel.DataAnnotations.StringLength(150)]
    public string CustomerEmail { get; set; } = string.Empty;

    [System.ComponentModel.DataAnnotations.StringLength(30)]
    public string? CustomerPhone { get; set; }

    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }

    [System.ComponentModel.DataAnnotations.StringLength(30)]
    public string? PaymentMethod { get; set; }
}
