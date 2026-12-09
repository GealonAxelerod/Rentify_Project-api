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

    public StaffController(AppDbContext context, IAdminService adminService)
    {
        _context = context;
        _adminService = adminService;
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
