using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Rentify_Project_api.Data;
using Rentify_Project_api.DTO.Incoming;
using Rentify_Project_api.Models;

namespace Rentify_Project_api.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class PaymentsController : ControllerBase
{
    private readonly AppDbContext _context;

    public PaymentsController(AppDbContext context) => _context = context;

    /// <summary>Get all payments.</summary>
    [Authorize("AdminOnly")]
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var payments = await _context.Payments
            .Include(p => p.Rental)
            .ToListAsync();
        return Ok(payments);
    }

    /// <summary>Get a payment by ID.</summary>
    [Authorize("AdminOrStaff")]
    [HttpGet("{id}")]
    public async Task<IActionResult> GetById(int id)
    {
        var payment = await _context.Payments
            .Include(p => p.Rental)
            .Include(p => p.Refunds)
            .FirstOrDefaultAsync(p => p.PaymentId == id);
        return payment == null ? NotFound() : Ok(payment);
    }

    /// <summary>Get payments for a rental.</summary>
    [Authorize("AdminOrStaff")]
    [HttpGet("rental/{rentalId}")]
    public async Task<IActionResult> GetByRental(int rentalId)
    {
        var payments = await _context.Payments
            .Where(p => p.RentalId == rentalId)
            .Include(p => p.Refunds)
            .ToListAsync();
        return Ok(payments);
    }

    /// <summary>Create a payment for a rental.</summary>
    [Authorize("UserOrAdmin")]
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreatePaymentRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var callerId))
            return Unauthorized();

        var rental = await _context.Rentals
            .Include(r => r.Listing)
            .FirstOrDefaultAsync(r => r.RentalId == request.RentalId);
        if (rental == null)
            return NotFound(new { error = "Rental not found." });

        if (!User.IsInRole("Admin") && rental.CustomerUserId != callerId)
            return Forbid();

        if (request.Amount <= 0)
            return BadRequest(new { error = "Payment amount must be greater than zero." });

        if (rental.Listing != null)
        {
            var days = Math.Max(1, (rental.EndDate.ToDateTime(TimeOnly.MinValue) - rental.StartDate.ToDateTime(TimeOnly.MinValue)).Days);
            var expectedTotal = days * rental.Listing.DailyRate;
            if (request.Amount != expectedTotal)
                return BadRequest(new { error = $"Payment amount must match the rental total ({expectedTotal:F2})." });
        }

        var payment = new Payment
        {
            RentalId = request.RentalId,
            Amount = request.Amount,
            Provider = request.Provider,
            Status = "pending" // settled/reviewed by the system, not the caller
        };
        _context.Payments.Add(payment);
        await _context.SaveChangesAsync();
        return CreatedAtAction(nameof(GetById), new { id = payment.PaymentId }, payment);
    }

    /// <summary>Issue a refund on a payment.</summary>
    [Authorize("AdminOnly")]
    [HttpPost("{id}/refunds")]
    public async Task<IActionResult> AddRefund(int id, [FromBody] IssueRefundRequest request)
    {
        var payment = await _context.Payments.FindAsync(id);
        if (payment == null) return NotFound();
        var refund = new Refund
        {
            PaymentId = id,
            Amount = request.Amount,
            Reason = request.Reason,
            PhoneNumber = request.PhoneNumber,
            Status = request.Status ?? "pending",
            CreatedAt = DateTime.UtcNow
        };
        _context.Refunds.Add(refund);
        await _context.SaveChangesAsync();
        return Ok(refund);
    }
}
