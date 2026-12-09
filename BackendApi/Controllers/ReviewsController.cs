using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Rentify_Project_api.Data;
using Rentify_Project_api.DTO.Incoming;
using Rentify_Project_api.Models;

namespace Rentify_Project_api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class ReviewsController : ControllerBase
{
    private readonly AppDbContext _context;

    public ReviewsController(AppDbContext context) => _context = context;

    /// <summary>Get all reviews.</summary>
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var reviews = await _context.Reviews
            .AsNoTracking()
            .Include(r => r.Reviewer)
            .Select(r => new
            {
                r.ReviewId,
                r.RentalPaymentId,
                r.Rating,
                r.ReviewerId,
                ReviewerName = r.Reviewer != null ? r.Reviewer.UserName : "Renter",
                r.Status,
                r.CreatedAt
            })
            .ToListAsync();
        return Ok(reviews);
    }

    /// <summary>Get a review by ID.</summary>
    [HttpGet("{id}")]
    public async Task<IActionResult> GetById(int id)
    {
        var review = await _context.Reviews
            .AsNoTracking()
            .Include(r => r.Reviewer)
            .Where(r => r.ReviewId == id)
            .Select(r => new
            {
                r.ReviewId,
                r.RentalPaymentId,
                r.Rating,
                r.ReviewerId,
                ReviewerName = r.Reviewer != null ? r.Reviewer.UserName : "Renter",
                r.Status,
                r.CreatedAt
            })
            .FirstOrDefaultAsync();
        return review == null ? NotFound() : Ok(review);
    }

    /// <summary>Create a review.</summary>
    [Authorize]
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateReviewRequest request)
    {
        // The reviewer is the caller — a customer can't review as someone else.
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var reviewerId))
            return Unauthorized();

        var review = new Review
        {
            RentalPaymentId = request.RentalPaymentId,
            Rating = request.Rating,
            ReviewerId = reviewerId,
            Status = "pending", // staff approve/reject via PUT {id}/status
            CreatedAt = DateTime.UtcNow
        };
        _context.Reviews.Add(review);
        await _context.SaveChangesAsync();
        return CreatedAtAction(nameof(GetById), new { id = review.ReviewId }, review);
    }

    /// <summary>Update review status (approve/reject). Body: { "status": "..." }</summary>
    [Authorize("AdminOrStaff")]
    [HttpPut("{id}/status")]
    public async Task<IActionResult> UpdateStatus(int id, [FromBody] UpdateStatusRequest request)
    {
        var review = await _context.Reviews.FindAsync(id);
        if (review == null) return NotFound();
        review.Status = request.Status;
        await _context.SaveChangesAsync();
        return NoContent();
    }
}
