using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Rentify_Project_api.Data;
using Rentify_Project_api.DTO.Incoming;
using Rentify_Project_api.DTO.Outcoming;
using Rentify_Project_api.Models;

namespace Rentify_Project_api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class ListingsController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly IWebHostEnvironment _env;

    public ListingsController(AppDbContext context, IWebHostEnvironment env)
    {
        _context = context;
        _env = env;
    }

    /// <summary>Get all listings (public storefront).</summary>
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        // Presentation projection for the storefront: owner display names,
        // uploaded image URLs and PUBLISHED review stats are computed here so
        // the frontend reads card-ready rows (no extra round-trips).
        var ownerIds = await _context.Listings.Select(l => l.OwnerUserId).Distinct().ToListAsync();
        var ownerDisplayNames = await ResolveOwnerDisplayNamesAsync(ownerIds);

        var listings = await _context.Listings
            .Include(l => l.Category)
            .Include(l => l.Owner)
            .Include(l => l.Images)
            .ToListAsync();

        // Published-review stats are computed against a flat snapshot and
        // grouped in memory: the EF provider cannot translate the nested
        // ordered-collection projection the storefront needs, so we load the
        // flat pieces (review rows, reviewer names, and both review → listing
        // paths: rental directly, or legacy payment → rental) and aggregate.
        var published = await _context.Reviews
            .Where(r => r.Status == "published" && (r.RentalId != null || r.RentalPaymentId != null))
            .Select(r => new
            {
                r.ReviewId,
                r.Rating,
                r.CreatedAt,
                r.Message,
                r.RentalId,
                r.RentalPaymentId,
                // Plain ternaries — the `?.` operator is illegal inside
                // expression-tree projections (CS8072) but this shape translates
                // to the LEFT JOIN we want.
                ReviewerName = r.Reviewer != null ? r.Reviewer.UserName : null,
                ReviewerEmail = r.Reviewer != null ? r.Reviewer.Email : null,
            })
            .ToListAsync();

        var rentalIds = published
            .Where(r => r.RentalId != null)
            .Select(r => r.RentalId!.Value)
            .Distinct()
            .ToList();
        var paymentIds = published
            .Where(r => r.RentalPaymentId != null)
            .Select(r => r.RentalPaymentId!.Value)
            .Distinct()
            .ToList();

        var listingByRentalId = await _context.Rentals
            .Where(r => rentalIds.Contains(r.RentalId))
            .ToDictionaryAsync(r => r.RentalId, r => r.ListingId);
        var listingByPaymentId = await _context.Payments
            .Where(p => paymentIds.Contains(p.PaymentId))
            .Select(p => new { p.PaymentId, p.Rental.ListingId })
            .ToDictionaryAsync(p => p.PaymentId, p => p.ListingId);

        var reviewStats = new Dictionary<int, ReviewStatsGroup>();
        foreach (var review in published)
        {
            // The rental path wins when both FKs are set; otherwise the legacy
            // payment path.
            int? listingId = null;
            if (review.RentalId != null
                && listingByRentalId.TryGetValue(review.RentalId.Value, out var viaRental))
            {
                listingId = viaRental;
            }
            else if (review.RentalPaymentId != null
                && listingByPaymentId.TryGetValue(review.RentalPaymentId.Value, out var viaPayment))
            {
                listingId = viaPayment;
            }
            if (listingId == null) continue; // review points at a row that no longer exists

            if (!reviewStats.TryGetValue(listingId.Value, out var stats))
            {
                stats = new ReviewStatsGroup { ListingId = listingId.Value };
                reviewStats[listingId.Value] = stats;
            }
            stats.Count += 1;
            stats.Sum += review.Rating;
            stats.Entries.Add(new ReviewEntry
            {
                ReviewerName = review.ReviewerName,
                ReviewerEmail = review.ReviewerEmail,
                Rating = review.Rating,
                CreatedAt = review.CreatedAt,
                Message = review.Message,
            });
        }

        var responses = listings.Select(listing =>
        {
            try
            {
                reviewStats.TryGetValue(listing.ListingId, out var stats);
                return BuildListingResponse(
                    listing,
                    ownerDisplayNames.TryGetValue(listing.OwnerUserId, out var ownerName) ? ownerName : listing.Owner.Email,
                    stats);
            }
            catch
            {
                // A broken navigation (e.g. an owner row that no longer exists)
                // must skip that row, not 500 the whole storefront.
                return null;
            }
        }).Where(response => response != null).Select(response => response!).ToList();

        return Ok(responses);
    }

    private async Task<Dictionary<int, string>> ResolveOwnerDisplayNamesAsync(IReadOnlyCollection<int> ownerIds)
    {
        var customers = await _context.Customers
            .Where(c => ownerIds.Contains(c.CustomerId))
            .ToListAsync();
        var customerNames = new Dictionary<int, string?>();
        foreach (var customer in customers)
        {
            customerNames[customer.CustomerId] =
                $"{customer.FirstName} {customer.LastName}".Trim();
        }

        var userById = await _context.Users
            .Where(u => ownerIds.Contains(u.UserId))
            .ToDictionaryAsync(u => u.UserId);

        var displayNames = new Dictionary<int, string>();
        foreach (var userId in ownerIds)
        {
            // Customer first/last name wins — that is what the owner typed at
            // registration; @handle and email are progressively weaker
            // fall-backs so a staff/admin owner never renders as an email.
            if (customerNames.TryGetValue(userId, out var customerName)
                && !string.IsNullOrWhiteSpace(customerName))
            {
                displayNames[userId] = customerName;
            }
            else if (userById.TryGetValue(userId, out var user)
                && !string.IsNullOrWhiteSpace(user.UserName))
            {
                displayNames[userId] = user.UserName;
            }
            else if (userById.TryGetValue(userId, out var fallbackUser))
            {
                displayNames[userId] = fallbackUser.Email;
            }
        }

        return displayNames;
    }

    private static ListingResponse BuildListingResponse(
        Listing listing,
        string ownerDisplayName,
        ReviewStatsGroup? stats)
    {
        var images = (listing.Images ?? new List<ListingImage>())
            .OrderBy(i => i.UploadedAt)
            .Select(i => i.ImageUrl)
            .Where(url => !string.IsNullOrWhiteSpace(url))
            .ToList();

        int count = stats?.Count ?? 0;
        double ratingSum = stats?.Sum ?? 0;
        var entries = new List<ListingReviewResponse>();
        if (stats != null)
        {
            foreach (var entry in stats.Entries)
            {
                var author = !string.IsNullOrWhiteSpace(entry.ReviewerName)
                    ? entry.ReviewerName
                    : entry.ReviewerEmail;
                entries.Add(new ListingReviewResponse
                {
                    Author = string.IsNullOrWhiteSpace(author) ? "Renter" : author,
                    Date = entry.CreatedAt,
                    Rating = entry.Rating,
                    Text = entry.Message,
                });
            }
        }

        return new ListingResponse
        {
            ListingId = listing.ListingId,
            Title = listing.Title,
            PropertyType = listing.PropertyType,
            DailyRate = listing.DailyRate,
            Type = listing.Type,
            Status = listing.Status,
            CreatedAt = listing.CreatedAt,
            Category = listing.Category == null ? null : new ListingCategoryResponse
            {
                CategoryId = listing.Category.CategoryId,
                CategoryName = listing.Category.CategoryName,
                Description = listing.Category.Description,
            },
            Owner = new ListingOwnerResponse
            {
                UserId = listing.OwnerUserId,
                Email = listing.Owner?.Email,
                UserName = listing.Owner?.UserName,
                DisplayName = ownerDisplayName,
            },
            Images = images,
            Rating = count > 0 ? Math.Round(ratingSum / count, 1) : null,
            ReviewCount = count,
            ReviewList = entries
                .OrderByDescending(e => e.Date)
                .ToList(),
        };
    }

    /// <summary>Per-listing published-review stats, one row per listing.</summary>
    private class ReviewStatsGroup
    {
        public int ListingId { get; set; }
        public int Count { get; set; }
        public int Sum { get; set; }
        public List<ReviewEntry> Entries { get; set; } = new();
    }

    private class ReviewEntry
    {
        public string? ReviewerName { get; set; }
        public string? ReviewerEmail { get; set; }
        public int Rating { get; set; }
        public DateTime CreatedAt { get; set; }
        public string? Message { get; set; }
    }

    /// <summary>Get a listing by ID (public storefront).</summary>
    [HttpGet("{id}")]
    public async Task<IActionResult> GetById(int id)
    {
        var listing = await _context.Listings
            .Include(l => l.Category)
            .Include(l => l.Owner)
            .Include(l => l.Images)
            .Include(l => l.Approvals)
            .FirstOrDefaultAsync(l => l.ListingId == id);
        return listing == null ? NotFound() : Ok(listing);
    }

    /// <summary>Create a listing.</summary>
    [Authorize]
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateListingRequest request)
    {
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var ownerUserId))
            return Unauthorized();

        var listing = new Listing
        {
            CategoryId = request.CategoryId,
            OwnerUserId = ownerUserId, // the caller — never client-supplied
            Title = request.Title,
            PropertyType = request.PropertyType,
            DailyRate = request.DailyRate,
            Type = request.Type,
            Status = "pending", // always starts pending; approvers move it on
            CreatedAt = DateTime.UtcNow
        };
        _context.Listings.Add(listing);
        await _context.SaveChangesAsync();
        return CreatedAtAction(nameof(GetById), new { id = listing.ListingId }, listing);
    }

    /// <summary>Update a listing (owner, staff, or admin).</summary>
    [Authorize]
    [HttpPut("{id}")]
    public async Task<IActionResult> Update(int id, [FromBody] UpdateListingRequest request)
    {
        var existing = await _context.Listings.FindAsync(id);
        if (existing == null) return NotFound();
        if (!User.IsInRole("Admin") && !User.IsInRole("Staff"))
        {
            if (!int.TryParse(User.FindFirst("sub")?.Value, out var callerId) || existing.OwnerUserId != callerId)
                return Forbid();
        }
        // Content fields only. Status, ApproveUserId, CreatedAt and the owner
        // are server-controlled (approvals go through POST {id}/approvals).
        existing.Title = request.Title;
        existing.PropertyType = request.PropertyType;
        existing.DailyRate = request.DailyRate;
        existing.Type = request.Type;
        existing.CategoryId = request.CategoryId;
        await _context.SaveChangesAsync();
        return NoContent();
    }

/// <summary>Approve or reject a listing.</summary>
    [Authorize("AdminOrStaff")]
    [HttpPost("{id}/approvals")]
    public async Task<IActionResult> AddApproval(int id, [FromBody] CreateApprovalRequest request)
    {
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var reviewerUserId))
            return Unauthorized();

        var listing = await _context.Listings.FindAsync(id);
        if (listing == null) return NotFound();
        var approval = new ListingApproval
        {
            ListingId = id,
            ReviewerUserId = reviewerUserId, // the reviewing caller — never client-supplied
            Decision = request.Decision,
            ReviewedAt = DateTime.UtcNow,
            Notes = request.Notes
        };
        _context.ListingApprovals.Add(approval);
        if (string.Equals(request.Decision, "approved", StringComparison.OrdinalIgnoreCase))
        {
            listing.Status = "active";
            listing.ApproveUserId = reviewerUserId;
        }
        else if (string.Equals(request.Decision, "rejected", StringComparison.OrdinalIgnoreCase))
        {
            listing.Status = "rejected";
            listing.ApproveUserId = reviewerUserId;
        }
        await _context.SaveChangesAsync();
        return Ok(approval);
    }

    /// <summary>Upload one or more images for a listing (owner, staff, or admin).</summary>
    [Authorize]
    [HttpPost("{id}/images")]
    [Consumes("multipart/form-data")]
    public async Task<IActionResult> UploadImages(int id, IFormFileCollection files)
    {
        var listing = await _context.Listings.FindAsync(id);
        if (listing == null) return NotFound();
        if (!User.IsInRole("Admin") && !User.IsInRole("Staff"))
        {
            if (!int.TryParse(User.FindFirst("sub")?.Value, out var callerId) || listing.OwnerUserId != callerId)
                return Forbid();
        }

        if (files == null || files.Count == 0)
            return BadRequest(new { error = "No files provided." });

        var allowed = new[] { "image/jpeg", "image/png", "image/webp", "image/gif" };
        var entities = new List<ListingImage>();

        foreach (var file in files)
        {
            if (!allowed.Contains(file.ContentType.ToLowerInvariant()))
                return BadRequest(new { error = $"File '{file.FileName}' has an unsupported type. Allowed: jpeg, png, webp, gif." });

            var ext = Path.GetExtension(file.FileName);
            var filename = $"{Guid.NewGuid()}{ext}";
            var webRoot = _env.WebRootPath ?? Path.Combine(_env.ContentRootPath, "wwwroot");
            var folder = Path.Combine(webRoot, "uploads", "listings");
            Directory.CreateDirectory(folder);
            var fullPath = Path.Combine(folder, filename);

            await using var stream = System.IO.File.Create(fullPath);
            await file.CopyToAsync(stream);

            var image = new ListingImage
            {
                ListingId = id,
                ImageUrl = $"/uploads/listings/{filename}",
                UploadedAt = DateTime.UtcNow
            };
            _context.ListingImages.Add(image);
            entities.Add(image);
        }

        await _context.SaveChangesAsync();

        var saved = entities
            .Select(i => new ListingImageResponse
            {
                ImageId = i.ImageId,
                ListingId = i.ListingId,
                ImageUrl = i.ImageUrl,
                UploadedAt = i.UploadedAt
            })
            .ToList();

        return CreatedAtAction(nameof(GetById), new { id }, saved);
    }
}
