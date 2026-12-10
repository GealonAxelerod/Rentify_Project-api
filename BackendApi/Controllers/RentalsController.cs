using System.Text.Json;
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
public class RentalsController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly IAdminNotificationBroadcaster? _broadcaster;

    public RentalsController(AppDbContext context, IAdminNotificationBroadcaster? broadcaster = null)
    {
        _context = context;
        _broadcaster = broadcaster;
    }

    /// <summary>Get all rentals.</summary>
    [Authorize("AdminOnly")]
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var rentals = await _context.Rentals
            .Include(r => r.Listing)
            .Include(r => r.Customer)
            .ToListAsync();
        return Ok(rentals);
    }

    /// <summary>Get a rental by ID.</summary>
    [Authorize("AdminOnly")]
    [HttpGet("{id}")]
    public async Task<IActionResult> GetById(int id)
    {
        var rental = await _context.Rentals
            .Include(r => r.Listing)
            .Include(r => r.Customer)
            .Include(r => r.Payments)
            .Include(r => r.StatusHistory)
            .Include(r => r.Cancellations)
            .FirstOrDefaultAsync(r => r.RentalId == id);
        return rental == null ? NotFound() : Ok(rental);
    }

    /// <summary>
    /// Return the caller's own rentals in the shape MyRentals reads.
    /// GET /api/rentals/my
    /// </summary>
    [Authorize("UserOrAdmin")]
    [HttpGet("my")]
    public async Task<IActionResult> GetMy()
    {
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var customerUserId))
            return Unauthorized();

        await RentalStatusTransitionHelper.CompleteExpiredRentalsAsync(_context);

        var rentals = await _context.Rentals
            .Where(r => r.CustomerUserId == customerUserId)
            .Include(r => r.Listing).ThenInclude(l => l!.Images)
            .Include(r => r.Cancellations)
            .Include(r => r.StatusHistory!).ThenInclude(h => h.ChangedByUser)
            .OrderByDescending(r => r.CreatedAt)
            .ToListAsync();

        var result = rentals.Select(r =>
        {
            var cancellation = r.Cancellations?.OrderByDescending(c => c.CancelledAt).FirstOrDefault();
            var image = r.Listing?.Images?.OrderBy(i => i.UploadedAt).FirstOrDefault()?.ImageUrl;
            var history = (r.StatusHistory ?? Enumerable.Empty<RentalStatusHistory>())
                .OrderBy(h => h.ChangedAt)
                .Select(h => new
                {
                    historyId = h.HistoryId,
                    rentalId = h.RentalId,
                    oldStatus = h.OldStatus,
                    newStatus = h.NewStatus,
                    changedBy = h.ChangedBy,
                    changedByName = h.ChangedByUser?.UserName,
                    changedAt = h.ChangedAt,
                })
                .ToList();
            var isRejected = history.Any(h => string.Equals(h.newStatus, "rejected", StringComparison.OrdinalIgnoreCase))
                || (cancellation?.Reason?.StartsWith("Rejected", StringComparison.OrdinalIgnoreCase) ?? false);
            return new
            {
                id = r.RentalId,
                itemId = r.ListingId,
                item = r.Listing?.Title ?? "(unknown item)",
                image,
                startDate = r.StartDate.ToString("MMM d"),
                endDate = r.EndDate.ToString("MMM d"),
                _start = r.StartDate.ToString("yyyy-MM-dd"),
                _end = r.EndDate.ToString("yyyy-MM-dd"),
                dayCount = (r.EndDate.ToDateTime(TimeOnly.MinValue) - r.StartDate.ToDateTime(TimeOnly.MinValue)).Days,
                total = (double)((r.EndDate.ToDateTime(TimeOnly.MinValue) - r.StartDate.ToDateTime(TimeOnly.MinValue)).Days * (r.Listing?.DailyRate ?? 0)),
                status = r.Status ?? "submitted",
                createdAt = r.CreatedAt,
                trackingNumber = r.TrackingNumber,
                cancelledAt = cancellation?.CancelledAt,
                cancellationReason = cancellation?.Reason,
                isRejected,
                statusHistory = history,
            };
        });

        return Ok(result);
    }

    /// <summary>
    /// Book a cart of items in one batch. For each item the backend creates a
    /// rental (Status "submitted" + first status-history entry) and a pending
    /// payment (days × listing daily rate, provider = paymentMethod), then
    /// returns the mock-shaped <c>{ rentals: [...] }</c> the frontend reads.
    /// </summary>
    [Authorize("UserOrAdmin")]
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateRentalRequest request)
    {
        // The customer is the caller themselves — a booking can only be made
        // for the token's own user.
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var customerUserId))
            return Unauthorized();

        var bookings = new List<object>();
        var changedBy = int.TryParse(User.FindFirst("sub")?.Value, out var sub) ? sub : (int?)null;

        await using var tx = _context.Database.IsRelational()
            ? await _context.Database.BeginTransactionAsync()
            : null;

        foreach (var item in request.Items)
        {
            var listing = await _context.Listings.AsNoTracking().FirstOrDefaultAsync(l => l.ListingId == item.ItemId);
            if (listing == null)
                return BadRequest(new { error = $"Listing {item.ItemId} does not exist" });

            if (!string.Equals(listing.Status, "active", StringComparison.OrdinalIgnoreCase) &&
                !string.Equals(listing.Status, "approved", StringComparison.OrdinalIgnoreCase))
                return BadRequest(new { error = $"Listing {item.ItemId} is not available for booking." });

            var days = (item.EndDate.ToDateTime(TimeOnly.MinValue) - item.StartDate.ToDateTime(TimeOnly.MinValue)).Days;
            if (days < 1)
                return BadRequest(new { error = $"Invalid dates for listing {item.ItemId}: end must be after start" });

            var hasOverlap = await _context.Rentals.AnyAsync(r =>
                r.ListingId == item.ItemId &&
                r.Status != "cancelled" &&
                r.Status != "rejected" &&
                r.StartDate < item.EndDate &&
                r.EndDate > item.StartDate);
            if (hasOverlap)
                return Conflict(new { error = $"Listing '{listing.Title}' is already booked for the selected dates." });

            var total = days * listing.DailyRate;

            // A tracking number the customer can read off the receipt (or its
            // QR code) to reference this booking with staff. "RT-" is reserved
            // for rentals (refund requests use "RF-").
            var random = Guid.NewGuid();
            var trackingNumber = $"RT-{DateTime.UtcNow:yyyyMMdd}-{random.ToString("N")[..8].ToUpperInvariant()}";

            var now = DateTime.UtcNow;
            var rental = new Rental
            {
                ListingId = item.ItemId,
                CustomerUserId = customerUserId,
                StartDate = item.StartDate,
                EndDate = item.EndDate,
                CreatedAt = now,
                Status = "under_review",
                TrackingNumber = trackingNumber
            };
            _context.Rentals.Add(rental);
            await _context.SaveChangesAsync(); // insert first so the generated RentalId is available

            // Record the initial "submitted" checkpoint and the automatic transition
            // to "under_review" so Process History reflects both stages.
            _context.RentalStatusHistories.Add(new RentalStatusHistory
            {
                RentalId = rental.RentalId,
                OldStatus = null,
                NewStatus = "submitted",
                ChangedBy = changedBy,
                ChangedAt = now
            });
            _context.RentalStatusHistories.Add(new RentalStatusHistory
            {
                RentalId = rental.RentalId,
                OldStatus = "submitted",
                NewStatus = "under_review",
                ChangedBy = changedBy,
                ChangedAt = now.AddMilliseconds(1)
            });

            // A pending payment so the refund-request flow (and the listing's
            // admin views) always have a payment to attach to.
            _context.Payments.Add(new Payment
            {
                RentalId = rental.RentalId,
                Amount = total,
                Provider = request.PaymentMethod,
                Status = "pending"
            });
            _context.ActivityLogs.Add(new ActivityLog
            {
                UserId = customerUserId,
                Action = "RentalCreated",
                EntityType = "Rental",
                EntityId = rental.RentalId,
                OccurredAt = DateTime.UtcNow
            });
            await NotifyCustomerAsync(customerUserId, "Booking",
                $"Your booking for '{listing.Title}' (Ref: {trackingNumber}) has been submitted.",
                "Rental booking submitted");
            await _context.SaveChangesAsync();

            await AdminNotificationHelper.NotifyAdminAsync(_context, _broadcaster, "Booking",
                $"New booking #{rental.RentalId} for '{listing.Title}' (Ref: {trackingNumber}) — Total: ₱{total:N2}.",
                "New rental booking");

            bookings.Add(new
            {
                rental.RentalId,
                itemId = item.ItemId,
                total,
                rental.Status,
                rental.TrackingNumber
            });
        }

        if (tx != null)
            await tx.CommitAsync();

        return StatusCode(StatusCodes.Status201Created, new { rentals = bookings });
    }

    /// <summary>
    /// Update rental status.
    /// PUT /api/rentals/{id}/status — canonical.
    /// PATCH /api/admin/bookings/{id}/status — alias used by the admin UI.
    /// Body: { "status": "...", "reason": "..." }
    /// </summary>
    [Authorize("AdminOrStaff")]
    [HttpPut("{id}/status")]
    [HttpPatch("/api/admin/bookings/{id}/status")]
    public async Task<IActionResult> UpdateStatus(int id, [FromBody] UpdateStatusRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);

        var rental = await _context.Rentals.FindAsync(id);
        if (rental == null) return NotFound();

        var changedBy = int.TryParse(User.FindFirst("sub")?.Value, out var sub) ? sub : (int?)null;
        var (ok, error) = await RentalStatusTransitionHelper.ApplyTransitionAsync(
            _context, rental, request.Status, changedBy, request.Reason);
        if (!ok) return BadRequest(new { error });

        await _context.SaveChangesAsync();

        // The admin UI does `await res.json()` and replaces the row, so return the
        // updated booking in the same shape as GET /api/admin/bookings (not 204).
        var updated = await _context.Rentals
            .Include(r => r.Customer).ThenInclude(c => c!.User)
            .Include(r => r.Listing).ThenInclude(l => l!.Category)
            .Include(r => r.Payments)
            .FirstAsync(r => r.RentalId == id);
        return Ok(BookingMapper.Map(updated));
    }

    /// <summary>Get status history for a rental (Admin, Staff, or the owning customer).</summary>
    [Authorize("UserOrAdmin")]
    [HttpGet("{id}/status-history")]
    public async Task<IActionResult> GetStatusHistory(int id)
    {
        var rental = await _context.Rentals.AsNoTracking().FirstOrDefaultAsync(r => r.RentalId == id);
        if (rental == null) return NotFound();

        if (!User.IsInRole("Admin") && !User.IsInRole("Staff"))
        {
            if (!int.TryParse(User.FindFirst("sub")?.Value, out var callerId) || rental.CustomerUserId != callerId)
                return Forbid();
        }

        var history = await _context.RentalStatusHistories
            .Where(h => h.RentalId == id)
            .Include(h => h.ChangedByUser)
            .OrderBy(h => h.ChangedAt)
            .Select(h => new
            {
                h.HistoryId,
                h.RentalId,
                h.OldStatus,
                h.NewStatus,
                h.ChangedBy,
                ChangedByName = h.ChangedByUser != null ? h.ChangedByUser.UserName : null,
                h.ChangedAt
            })
            .ToListAsync();
        return Ok(history);
    }

    /// <summary>Get cancellations for a rental.</summary>
    [Authorize("AdminOrStaff")]
    [HttpGet("{id}/cancellations")]
    public async Task<IActionResult> GetCancellations(int id)
    {
        var cancellations = await _context.RentalCancellations
            .Where(c => c.RentalId == id)
            .ToListAsync();
        return Ok(cancellations);
    }

    // ── Customer-side refund requests ("My Rentals" page) ─────────────────
    // Mirrors the frontend mock's GET/POST /api/rentals/refund-requests. Rows
    // are mapped through RefundRequestMapper, so a customer-created request and
    // the admin-reviewed view of it share one shape.

    /// <summary>
    /// List the refund requests a customer has made.
    /// GET /api/rentals/refund-requests?customerId={id}
    /// </summary>
    [Authorize("UserOrAdmin")]
    [HttpGet("refund-requests")]
    public async Task<IActionResult> GetRefundRequests(int customerId)
    {
        // A customer can only read their own requests; admins can read any.
        if (!User.HasClaim(c => c.Type == "role" && c.Value == "Admin")
            && int.TryParse(User.FindFirst("sub")?.Value, out var sub) && sub != customerId)
            return Forbid();

        var refunds = await _context.Refunds
            .Where(r => r.Payment!.Rental!.CustomerUserId == customerId)
            .Include(r => r.Payment)
            .ThenInclude(p => p!.Rental)
            .ThenInclude(rt => rt!.Customer)
            .ThenInclude(c => c!.User)
            .Include(r => r.Payment)
            .ThenInclude(p => p!.Rental)
            .ThenInclude(rt => rt!.Listing)
            .ThenInclude(l => l!.Category)
            .OrderByDescending(r => r.CreatedAt)
            .ToListAsync();

        return Ok(refunds.Select(RefundRequestMapper.Map));
    }

    /// <summary>
    /// Submit a refund request against the caller's own rental.
    /// POST /api/rentals/refund-requests — one per rental (409 otherwise).
    /// </summary>
    [Authorize("UserOrAdmin")]
    [HttpPost("refund-requests")]
    public async Task<IActionResult> CreateRefundRequest([FromBody] CreateRefundRequestRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);

        // The caller may only open a request on their own rental.
        if (!User.HasClaim(c => c.Type == "role" && c.Value == "Admin")
            && int.TryParse(User.FindFirst("sub")?.Value, out var sub) && sub != request.CustomerId)
            return Forbid();

        var rental = await _context.Rentals
            .Include(r => r.Payments)
            .Include(r => r.Customer).ThenInclude(c => c!.User)
            .Include(r => r.Listing).ThenInclude(l => l!.Category)
            .FirstOrDefaultAsync(r => r.RentalId == request.RentalId);
        if (rental == null) return NotFound();

        if (rental.CustomerUserId != request.CustomerId)
            return NotFound(); // not their rental

        // One pending refund request per rental — a resolved or rejected request
        // allows the customer to re-file, matching the frontend guard.
        var existing = await _context.Refunds.AnyAsync(r => r.Payment!.RentalId == request.RentalId && r.Status == "pending");
        if (existing)
            return Conflict(new { error = "A refund request is already pending for this rental" });

        // A Refund row must attach to a payment (non-nullable FK).
        var payment = rental.Payments?.FirstOrDefault();
        if (payment == null)
            return BadRequest(new { error = "No payment found for this rental to attach a refund to" });

        if (request.Amount <= 0 || request.Amount > payment.Amount)
            return BadRequest(new { error = $"Refund amount must be between 0.01 and {payment.Amount:F2}." });

        var refund = new Refund
        {
            PaymentId = payment.PaymentId,
            Amount = request.Amount,
            Reason = request.Reason,
            PhoneNumber = request.PhoneNumber,
            Status = "pending",
            CreatedAt = DateTime.UtcNow
        };
        _context.Refunds.Add(refund);
        await _context.SaveChangesAsync();

        await AdminNotificationHelper.NotifyAdminAsync(_context, _broadcaster, "Payout",
            $"New refund request #{refund.RefundId} for Rental #{rental.RentalId} (₱{refund.Amount:N2}).",
            "Refund request submitted");

        // Rebuild the navigation graph and return the same shape the admin UI uses.
        var saved = await _context.Refunds
            .Include(r => r.Payment)
            .ThenInclude(p => p!.Rental)
            .ThenInclude(rt => rt!.Customer)
            .ThenInclude(c => c!.User)
            .Include(r => r.Payment)
            .ThenInclude(p => p!.Rental)
            .ThenInclude(rt => rt!.Listing)
            .ThenInclude(l => l!.Category)
            .FirstAsync(r => r.RefundId == refund.RefundId);
        return CreatedAtAction(nameof(GetById), new { id = rental.RentalId }, RefundRequestMapper.Map(saved));
    }

    // ── Customer-side reviews ("My Rentals" page) ─────────────────────────
    // Mirrors the frontend mock's GET/POST /api/rentals/reviews. Rows are keyed
    // by rental + reviewer; the legacy admin path (POST /api/reviews with
    // RentalPaymentId) stays intact and untouched.

    /// <summary>
    /// List the reviews a customer has submitted.
    /// GET /api/rentals/reviews?customerId={id}
    /// </summary>
    [Authorize("UserOrAdmin")]
    [HttpGet("reviews")]
    public async Task<IActionResult> GetReviews(int customerId)
    {
        // A customer can only read their own reviews; admins can read any.
        if (!User.HasClaim(c => c.Type == "role" && c.Value == "Admin")
            && int.TryParse(User.FindFirst("sub")?.Value, out var sub) && sub != customerId)
            return Forbid();

        var reviews = await _context.Reviews
            .Where(rv => rv.ReviewerId == customerId)
            .OrderByDescending(rv => rv.CreatedAt)
            .ToListAsync();

        return Ok(reviews.Select(ToReviewResponse));
    }

    /// <summary>
    /// Submit a review against a rental.
    /// POST /api/rentals/reviews — one review per rental (409 otherwise).
    /// </summary>
    [Authorize("UserOrAdmin")]
    [HttpPost("reviews")]
    public async Task<IActionResult> CreateReview([FromBody] CreateRentalReviewRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);

        // The caller may only review their own rental; an admin may act on any.
        if (!User.HasClaim(c => c.Type == "role" && c.Value == "Admin")
            && int.TryParse(User.FindFirst("sub")?.Value, out var sub) && sub != request.CustomerId)
            return Forbid();

        var rental = await _context.Rentals.FirstOrDefaultAsync(r => r.RentalId == request.RentalId);
        if (rental == null) return NotFound();

        if (rental.CustomerUserId != request.CustomerId)
            return NotFound(); // not their rental

        // One review per rental (per customer), matching the frontend guard.
        var existing = await _context.Reviews
            .AnyAsync(rv => rv.RentalId == request.RentalId && rv.ReviewerId == request.CustomerId);
        if (existing)
            return Conflict(new { error = "A review already exists for this rental" });

        var review = new Review
        {
            Rating = request.Rating,
            Status = "published",
            ReviewerId = request.CustomerId, // the rental's customer, not necessarily the caller
            RentalId = request.RentalId,
            Message = request.Message,
            CreatedAt = DateTime.UtcNow
        };
        _context.Reviews.Add(review);
        await _context.SaveChangesAsync();

        return StatusCode(StatusCodes.Status201Created, ToReviewResponse(review));
    }

    // ── Customer-side cancellation ("My Rentals" page) ─────────────────
    /// <summary>
    /// Cancel the caller's own rental. Writes a RentalCancellation row, moves
    /// the rental to "cancelled" (with a status-history entry), and returns
    /// the shape My Rentals reads back: { status, cancelledAt,
    /// cancellationReason }.
    /// </summary>
    [Authorize("UserOrAdmin")]
    [HttpPost("{id}/cancel")]
    public async Task<IActionResult> Cancel(int id, [FromBody] CancelRentalRequest? request)
    {
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var sub))
            return Unauthorized();

        var rental = await _context.Rentals.FirstOrDefaultAsync(r => r.RentalId == id);
        if (rental == null) return NotFound();

        // A customer may only cancel their own rental; an admin may act on any.
        if (!User.HasClaim(c => c.Type == "role" && c.Value == "Admin")
            && rental.CustomerUserId != sub)
            return Forbid();

        if (rental.Status == "cancelled")
            return Conflict(new { error = "This rental has already been cancelled" });

        var cancelledAt = DateTime.UtcNow;
        var reason = request?.Reason;

        _context.RentalCancellations.Add(new RentalCancellation
        {
            RentalId = id,
            CancelledByUserId = sub,
            Reason = reason,
            CancelledAt = cancelledAt
        });

        var oldStatus = rental.Status;
        rental.Status = "cancelled";
        _context.RentalStatusHistories.Add(new RentalStatusHistory
        {
            RentalId = id,
            OldStatus = oldStatus,
            NewStatus = "cancelled",
            ChangedBy = sub,
            ChangedAt = cancelledAt
        });
        _context.ActivityLogs.Add(new ActivityLog
        {
            UserId = sub,
            Action = "RentalCancelled",
            EntityType = "Rental",
            EntityId = id,
            OccurredAt = cancelledAt
        });
        await NotifyCustomerAsync(rental.CustomerUserId, "BookingCancelled",
            $"Your rental #{id} has been cancelled.",
            "Rental cancelled");
        await _context.SaveChangesAsync();

        return Ok(new
        {
            rental.RentalId,
            status = "cancelled",
            cancelledAt,
            cancellationReason = reason
        });
    }

    // ── Customer-side review submission ("Return & Review" page) ────────
    /// <summary>
    /// POST /api/rentals/{id}/review — the ReturnReview form. One review per
    /// rental (409 otherwise). Persists the overall rating, text, the
    /// detailedRatings map (as JSON) and the submitted photos.
    /// </summary>
    [Authorize("UserOrAdmin")]
    [HttpPost("{id}/review")]
    public async Task<IActionResult> SubmitReview(int id, [FromBody] RentalReviewSubmitRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var sub))
            return Unauthorized();

        var rental = await _context.Rentals.FirstOrDefaultAsync(r => r.RentalId == id);
        if (rental == null) return NotFound();

        if (!User.HasClaim(c => c.Type == "role" && c.Value == "Admin")
            && rental.CustomerUserId != sub)
            return Forbid();

        var existing = await _context.Reviews
            .AnyAsync(rv => rv.RentalId == id && rv.ReviewerId == sub);
        if (existing)
            return Conflict(new { error = "A review already exists for this rental" });

        var review = new Review
        {
            Rating = request.Rating,
            Status = "published",
            ReviewerId = rental.CustomerUserId,
            RentalId = id,
            Message = request.ReviewText,
            DetailedRatingsJson = request.DetailedRatings != null
                ? JsonSerializer.Serialize(request.DetailedRatings)
                : null,
            CreatedAt = DateTime.UtcNow
        };
        if (request.Photos is { Count: > 0 })
        {
            var now = DateTime.UtcNow;
            foreach (var photo in request.Photos)
                review.Photos.Add(new ReviewPhoto { Url = photo, CreatedAt = now });
        }
        _context.Reviews.Add(review);
        await _context.SaveChangesAsync();

        return StatusCode(StatusCodes.Status201Created, ToReviewResponse(review));
    }

    /// <summary>
    /// The customer-review shape the My Rentals page reads:
    /// { id, rentalId, customerId, rating, message, submittedAt }.
    /// </summary>
    private static object ToReviewResponse(Review rv) => new
    {
        id = rv.ReviewId,
        rv.ReviewId,
        rentalId = rv.RentalId ?? 0,
        customerId = rv.ReviewerId ?? 0,
        rv.Rating,
        rv.Message,
        submittedAt = rv.CreatedAt
    };

    private async Task NotifyCustomerAsync(int userId, string typeName, string message, string typeDescription)
    {
        var notifType = await _context.NotificationTypes
            .FirstOrDefaultAsync(nt => nt.TypeName == typeName);
        if (notifType == null)
        {
            notifType = new NotificationType { TypeName = typeName, Description = typeDescription };
            _context.NotificationTypes.Add(notifType);
            await _context.SaveChangesAsync();
        }
        _context.Notifications.Add(new Notification
        {
            UserId = userId,
            NotificationTypeId = notifType.NotificationTypeId,
            Message = message,
            CreatedAt = DateTime.UtcNow
        });
    }
}
