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

    /// <summary>
    /// Update a booking's status from the staff workspace.
    /// PATCH /api/staff/bookings/{id}/status
    /// </summary>
    [Authorize("AdminOrStaff")]
    [HttpPatch("bookings/{id}/status")]
    public async Task<IActionResult> UpdateBookingStatus(int id, [FromBody] UpdateStatusRequest request)
    {
        var rental = await _context.Rentals.FindAsync(id);
        if (rental == null) return NotFound();

        var oldStatus = rental.Status;
        rental.Status = request.Status;
        _context.RentalStatusHistories.Add(new RentalStatusHistory
        {
            RentalId = id,
            OldStatus = oldStatus,
            NewStatus = request.Status,
            ChangedBy = int.TryParse(User.FindFirst("sub")?.Value, out var sub) ? sub : null,
            ChangedAt = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();

        var updated = await _context.Rentals
            .Include(r => r.Customer).ThenInclude(c => c!.User)
            .Include(r => r.Listing).ThenInclude(l => l!.Category)
            .Include(r => r.Payments)
            .FirstAsync(r => r.RentalId == id);
        return Ok(BookingMapper.Map(updated));
    }
}
