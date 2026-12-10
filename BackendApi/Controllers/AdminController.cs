using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Rentify_Project_api.Data;
using Rentify_Project_api.DTO.Incoming;
using Rentify_Project_api.DTO.Outcoming;
using Rentify_Project_api.Models;
using Rentify_Project_api.Services;

namespace Rentify_Project_api.Controllers;

[ApiController]
[Authorize("AdminOnly")]
[Route("api/[controller]")]
public class AdminController : ControllerBase
{
    private readonly IAdminService _adminService;
    private readonly AppDbContext _context;
    private readonly IAdminNotificationBroadcaster _broadcaster;

    public AdminController(IAdminService adminService, AppDbContext context, IAdminNotificationBroadcaster broadcaster)
    {
        _adminService = adminService;
        _context = context;
        _broadcaster = broadcaster;
    }

    // ── Staff applications ───────────────────────────────────────────────

    /// <summary>Get all pending staff applications waiting for admin review.</summary>
    [HttpGet("staff-applications/pending")]
    public async Task<IActionResult> GetPendingApplications()
    {
        var apps = await _adminService.GetPendingApplicationsAsync();
        return Ok(apps);
    }

    /// <summary>Get all staff applications (all statuses).</summary>
    [HttpGet("staff-applications")]
    public async Task<IActionResult> GetAllApplications()
    {
        var apps = await _adminService.GetAllApplicationsAsync();
        return Ok(apps);
    }

    /// <summary>
    /// Approve or reject a staff application. This is the single canonical
    /// review flow: it creates the staff account and emails the staff code
    /// on approval. The thin status-flip in StaffController was removed in
    /// favour of this endpoint.
    /// Decision must be "approved" or "rejected" (case-insensitive).
    /// The applicant is notified automatically.
    /// </summary>
    [HttpPut("staff-applications/{id}/review")]
    public async Task<IActionResult> ReviewApplication(int id, [FromBody] ReviewStaffApplicationRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        if (int.TryParse(User.FindFirst("sub")?.Value, out var adminUserId))
            request.AdminUserId = adminUserId;
        var result = await _adminService.ReviewApplicationAsync(id, request);
        if (result.Message.Contains("not found"))
            return NotFound(result);
        if (result.Message.Contains("already been processed") || result.Message.Contains("already exists"))
            return Conflict(result);
        return Ok(result);
    }

    /// <summary>
    /// Re-generate and re-email a staff code for an approved application whose code email failed or was lost.
    /// Inactivates the previous code automatically.
    /// </summary>
    [HttpPost("staff-applications/{id}/reissue-code")]
    public async Task<IActionResult> ReissueStaffCode(int id)
    {
        var result = await _adminService.ReissueStaffCodeForApplicationAsync(id);
        if (result.Message.Contains("not found"))
            return NotFound(result);
        if (result.Message.Contains("Only approved"))
            return BadRequest(result);
        return Ok(result);
    }

    /// <summary>
    /// Reset a staff member's code by StaffId and email it to their registered Gmail.
    /// Only available for staff accounts created via the staff-application flow (linked ApplicationId).
    /// </summary>
    [HttpPost("staff/{staffId}/reset-code")]
    public async Task<IActionResult> ResetStaffCode(int staffId)
    {
        var result = await _adminService.ResetStaffCodeAsync(staffId);
        if (result.Message.Contains("not found") || result.Message.Contains("Invalid staff ID"))
            return NotFound(result);
        if (result.Message.Contains("not a staff account") || result.Message.Contains("not linked"))
            return BadRequest(result);
        return Ok(result);
    }

    // ── Staff account creation ───────────────────────────────────────────

    /// <summary>
    /// Create a unique staff account for an approved applicant.
    /// Requires the ApplicationId to be in "approved" status.
    /// The applicant is notified with their new staff email.
    /// </summary>
    [HttpPost("staff-accounts")]
    public async Task<IActionResult> CreateStaffAccount([FromBody] CreateStaffAccountRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        var result = await _adminService.CreateStaffAccountAsync(request);
        if (result.Message.Contains("not found") ||
            result.Message.Contains("must be Approved") ||
            result.Message.Contains("does not match") ||
            result.Message.Contains("already exists"))
            return BadRequest(result);
        return Ok(result);
    }

    // ── Staff members dashboard ──────────────────────────────────────────

    /// <summary>
    /// Get all admin-created staff accounts with their linked application
    /// and original customer identity. This is the staff section of the admin dashboard.
    /// </summary>
    [HttpGet("staff")]
    public async Task<IActionResult> GetAllStaff()
    {
        var staff = await _adminService.GetAllStaffAsync();
        return Ok(staff);
    }

    /// <summary>Activate or deactivate a staff account. Body: { "status": "active" | "inactive" }.</summary>
    [HttpPatch("staff/{id:int}/status")]
    public async Task<IActionResult> UpdateStaffStatus(int id, [FromBody] UpdateStatusRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        var (error, staff) = await _adminService.UpdateStaffStatusAsync(id, request);
        return error switch
        {
            "invalid_status" => BadRequest(new { error = "Staff status must be 'active' or 'inactive'." }),
            "not_found" => NotFound(new { error = "Staff member not found." }),
            _ => Ok(staff)
        };
    }

    // ── Notifications ────────────────────────────────────────────────────
    /// <summary>Get all notifications sent to the admin account.</summary>
    [HttpGet("notifications")]
    public async Task<IActionResult> GetNotifications()
    {
        var notifications = await _adminService.GetAdminNotificationsAsync();
        return Ok(notifications);
    }

    /// <summary>Mark a single admin notification as read.</summary>
    [HttpPut("notifications/{id:int}/read")]
    public async Task<IActionResult> MarkNotificationRead(int id)
    {
        var ok = await _adminService.MarkAdminNotificationReadAsync(id);
        return ok ? NoContent() : NotFound(new { error = "Notification not found." });
    }

    /// <summary>Mark all admin notifications as read.</summary>
    [HttpPut("notifications/read-all")]
    public async Task<IActionResult> MarkAllNotificationsRead()
    {
        var updated = await _adminService.MarkAllAdminNotificationsReadAsync();
        return Ok(new { updated });
    }

    /// <summary>Real-time Server-Sent Events stream for admin notifications.</summary>
    [HttpGet("notifications/stream")]
    public async Task StreamNotifications(CancellationToken cancellationToken)
    {
        Response.Headers["Content-Type"] = "text/event-stream";
        Response.Headers["Cache-Control"] = "no-cache";
        Response.Headers["Connection"] = "keep-alive";
        Response.Headers["X-Accel-Buffering"] = "no";

        var reader = _broadcaster.Subscribe(out var clientId);
        try
        {
            await Response.WriteAsync(": connected\n\n", cancellationToken);
            await Response.Body.FlushAsync(cancellationToken);

            var jsonOptions = new JsonSerializerOptions(JsonSerializerDefaults.Web);
            while (!cancellationToken.IsCancellationRequested)
            {
                using var heartbeatCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
                heartbeatCts.CancelAfter(TimeSpan.FromSeconds(25));
                try
                {
                    if (await reader.WaitToReadAsync(heartbeatCts.Token))
                    {
                        while (reader.TryRead(out var notification))
                        {
                            var payload = JsonSerializer.Serialize(notification, jsonOptions);
                            await Response.WriteAsync($"event: notification\ndata: {payload}\n\n", cancellationToken);
                        }
                        await Response.Body.FlushAsync(cancellationToken);
                    }
                }
                catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
                {
                    await Response.WriteAsync(": keepalive\n\n", cancellationToken);
                    await Response.Body.FlushAsync(cancellationToken);
                }
            }
        }
        catch (OperationCanceledException)
        {
            // Client disconnected cleanly
        }
        finally
        {
            _broadcaster.Unsubscribe(clientId);
        }
    }

    // ── Users overview ───────────────────────────────────────────────────

    /// <summary>Get all registered users (passwords excluded).</summary>
    [HttpGet("users")]
    public async Task<IActionResult> GetAllUsers()
    {
        var users = await _adminService.GetAllUsersAsync();
        return Ok(users);
    }

    // ── Bookings (rentals) dashboard ─────────────────────────────────────

    /// <summary>
    /// Admin booking list: rentals joined with customer, listing/category and payments,
    /// projected to the row shape the admin UI renders.
    /// (The PATCH /api/admin/bookings/{id}/status alias lives on RentalsController so the
    /// status update stays next to the other rental mutations.)
    /// </summary>
    [HttpGet("bookings")]
    public async Task<IActionResult> GetBookings()
    {
        var bookings = await _adminService.GetAdminBookingsAsync();
        return Ok(bookings);
    }

    // ── Customers dashboard ────────────────────────────────────────────

    /// <summary>Get all customers for the Customers dashboard (admin).</summary>
    [HttpGet("customers")]
    public async Task<IActionResult> GetCustomers()
    {
        var customers = await _adminService.GetAdminCustomersAsync();
        return Ok(customers);
    }

    /// <summary>
    /// Activate or deactivate a customer account. Body: { "status": "active" | "inactive" }.
    /// 400 for an unrecognized status, 404 for a missing customer.
    /// Success returns the updated customer row. (CSRF: the frontend fetches a
    /// one-time token from GET /api/auth/csrf and echoes it in X-CSRF-TOKEN;
    /// enforcement there is a follow-up, per AuthController.Csrf.)
    /// </summary>
    [HttpPatch("customers/{id:int}/status")]
    public async Task<IActionResult> UpdateCustomerStatus(int id, [FromBody] UpdateStatusRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        var result = await _adminService.UpdateCustomerStatusAsync(id, request);
        switch (result.Error)
        {
            case "invalid_status":
                return BadRequest(new { error = "Customer status must be 'active' or 'inactive'." });
            case "not_found":
                return NotFound(new { error = "Customer not found." });
            default:
                return Ok(result.Customer);
        }
    }

    // ── Items (listings) dashboard ─────────────────────────────────────

    /// <summary>Get all listings for the admin Rentals page, row-shaped for the table.</summary>
    [HttpGet("items")]
    public async Task<IActionResult> GetItems()
    {
        var items = await _adminService.GetAdminItemsAsync();
        return Ok(items);
    }

    /// <summary>
    /// Create a listing manually from the admin dashboard. The free-form owner
    /// name is matched to a user (or materialized as a placeholder user); the
    /// listing starts "pending" unless IsFeatured is sent true.
    /// Returns the created row (201) — the frontend then uploads images to it.
    /// </summary>
    [HttpPost("items")]
    public async Task<IActionResult> CreateItem([FromBody] AdminItemCreateRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        int.TryParse(User.FindFirst("sub")?.Value, out var adminUserId);
        var item = await _adminService.CreateAdminItemAsync(request, adminUserId > 0 ? adminUserId : null);
        return Created($"api/admin/items/{item.Id}", item);
    }

    // ── Refund requests ──────────────────────────────────────────────────

    /// <summary>Get all refund requests across payments, newest first.</summary>
    [HttpGet("refund-requests")]
    public async Task<IActionResult> GetRefundRequests()
    {
        var requests = await _adminService.GetRefundRequestsAsync();
        return Ok(requests);
    }

    /// <summary>
    /// Approve or reject a pending refund request. Body: { "status": "approved" | "rejected" }.
    /// 400 for an unrecognized status, 404 for a missing request, 409 if already reviewed.
    /// Success returns the updated request with "reviewedAt" set.
    /// </summary>
    [HttpPatch("refund-requests/{id}/status")]
    public async Task<IActionResult> UpdateRefundRequestStatus(int id, [FromBody] UpdateStatusRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        var result = await _adminService.UpdateRefundRequestStatusAsync(id, request);
        switch (result.Error)
        {
            case "invalid_status":
                return BadRequest(new { error = $"Refund status must be 'approved' or 'rejected'." });
            case "not_found":
                return NotFound(new { error = "Refund request not found." });
            case "already_reviewed":
                return Conflict(new { error = "This refund request has already been reviewed." });
            default:
                return Ok(result.Refund);
        }
    }

    // ── Reviews dashboard ────────────────────────────────────────────────

    /// <summary>Get all reviews for admin moderation.</summary>
    [HttpGet("reviews")]
    public async Task<IActionResult> GetReviews()
    {
        var reviews = await _adminService.GetAdminReviewsAsync();
        return Ok(reviews);
    }

    /// <summary>
    /// Update a review's visibility status. Body: { "status": "published" | "flagged" | "hidden" | "removed" }.
    /// </summary>
    [HttpPatch("reviews/{id}/status")]
    public async Task<IActionResult> UpdateReviewStatus(int id, [FromBody] UpdateStatusRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        var status = (request.Status ?? string.Empty).Trim().ToLowerInvariant();
        if (status is not ("published" or "flagged" or "hidden" or "removed"))
            return BadRequest(new { error = "Status must be 'published', 'flagged', 'hidden', or 'removed'." });

        var review = await _adminService.UpdateReviewStatusAsync(id, status);
        if (review == null) return NotFound(new { error = "Review not found." });
        return Ok(review);
    }

    // ── Overview / Analytics ─────────────────────────────────────────────

    /// <summary>Get dashboard overview stats for the admin overview page.</summary>
    [HttpGet("overview/stats")]
    public async Task<IActionResult> GetOverviewStats()
    {
        var stats = await _adminService.GetOverviewStatsAsync();
        return Ok(stats);
    }

    /// <summary>Get revenue grouped by category for earnings chart.</summary>
    [HttpGet("overview/revenue-by-category")]
    public async Task<IActionResult> GetRevenueByCategory()
    {
        var revenue = await _adminService.GetRevenueByCategoryAsync();
        return Ok(revenue);
    }

    /// <summary>Get recent activity for the dashboard.</summary>
    [HttpGet("overview/recent-activity")]
    public async Task<IActionResult> GetRecentActivity([FromQuery] int limit = 10)
    {
        var activity = await _adminService.GetRecentActivityAsync(limit);
        return Ok(activity);
    }

    /// <summary>Get monthly earnings for the earnings page chart.</summary>
    [HttpGet("overview/monthly-earnings")]
    public async Task<IActionResult> GetMonthlyEarnings([FromQuery] int months = 6)
    {
        var earnings = await _adminService.GetMonthlyEarningsAsync(months);
        return Ok(earnings);
    }

    /// <summary>Get full earnings data for the Earnings page.</summary>
    [HttpGet("earnings")]
    public async Task<IActionResult> GetEarningsData()
    {
        var earnings = await _adminService.GetEarningsDataAsync();
        return Ok(earnings);
    }

    /// <summary>Get system-wide audit logs (who, what, when).</summary>
    [HttpGet("audit-logs")]
    public async Task<IActionResult> GetAuditLogs([FromQuery] int limit = 100)
    {
        var adminUserId = int.TryParse(User.FindFirst("sub")?.Value, out var sub) ? sub : (int?)null;
        _context.ActivityLogs.Add(new ActivityLog
        {
            UserId = adminUserId,
            Action = "AdminViewAuditLogs",
            EntityType = "ActivityLog",
            OccurredAt = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();

        var take = Math.Clamp(limit, 1, 500);
        var logs = await _context.ActivityLogs
            .Include(a => a.User)
            .OrderByDescending(a => a.OccurredAt)
            .Take(take)
            .Select(a => new
            {
                a.LogId,
                a.UserId,
                UserEmail = a.User != null ? a.User.Email : null,
                UserName = a.User != null ? a.User.UserName : null,
                a.Action,
                a.EntityType,
                a.EntityId,
                a.OccurredAt
            })
            .ToListAsync();
        return Ok(logs);
    }

    /// <summary>Get summary report of rentals and revenue, or export as CSV (?format=csv).</summary>
    [HttpGet("reports/summary")]
    public async Task<IActionResult> GetReportsSummary([FromQuery] string? format = null)
    {
        var adminUserId = int.TryParse(User.FindFirst("sub")?.Value, out var sub) ? sub : (int?)null;
        _context.ActivityLogs.Add(new ActivityLog
        {
            UserId = adminUserId,
            Action = string.Equals(format, "csv", StringComparison.OrdinalIgnoreCase)
                ? "AdminExportReportsCsv"
                : "AdminViewReportsSummary",
            EntityType = "Report",
            OccurredAt = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();

        var rentals = await _context.Rentals
            .AsNoTracking()
            .Include(r => r.Payments)
            .ToListAsync();

        var totalRentals = rentals.Count;
        var byStatus = rentals
            .GroupBy(r => r.Status ?? "unknown")
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .OrderBy(x => x.Status)
            .ToList();
        var totalRevenue = rentals
            .SelectMany(r => r.Payments ?? Enumerable.Empty<Payment>())
            .Where(p => p.Status != "refunded")
            .Sum(p => p.Amount);
        var avgDays = totalRentals > 0
            ? Math.Round(rentals.Average(r => (r.EndDate.ToDateTime(TimeOnly.MinValue) - r.StartDate.ToDateTime(TimeOnly.MinValue)).Days), 2)
            : 0;

        if (string.Equals(format, "csv", StringComparison.OrdinalIgnoreCase))
        {
            var sb = new System.Text.StringBuilder();
            sb.AppendLine("Metric,Value");
            sb.AppendLine($"TotalRentals,{totalRentals}");
            sb.AppendLine($"TotalRevenue,{totalRevenue:F2}");
            sb.AppendLine($"AverageDurationDays,{avgDays}");
            foreach (var row in byStatus)
                sb.AppendLine($"Status_{row.Status},{row.Count}");
            return File(System.Text.Encoding.UTF8.GetBytes(sb.ToString()), "text/csv", $"rentify-summary-{DateTime.UtcNow:yyyy-MM-dd}.csv");
        }

        return Ok(new
        {
            totalRentals,
            totalRevenue,
            averageDurationDays = avgDays,
            byStatus
        });
    }
}
