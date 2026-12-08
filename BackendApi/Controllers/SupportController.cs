using System.IdentityModel.Tokens.Jwt;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Rentify_Project_api.Data;
using Rentify_Project_api.DTO.Incoming;
using Rentify_Project_api.Models;

namespace Rentify_Project_api.Controllers;

/// <summary>
/// Customer support requests (Submit a Request page). POST creates an open
/// request; the admin flow reads/updates status later.
/// </summary>
[Route("api/support")]
[ApiController]
[Authorize]
public class SupportController : ControllerBase
{
    private static readonly string[] ValidCategories = { "booking", "payment", "item", "safety", "other" };

    private readonly AppDbContext _context;

    public SupportController(AppDbContext context) => _context = context;

    /// <summary>POST /api/support/requests — create a new support request.</summary>
    [HttpPost("requests")]
    public async Task<IActionResult> CreateRequest([FromBody] CreateSupportRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);

        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId))
            return Unauthorized();

        if (!ValidCategories.Contains(request.Category))
            return BadRequest(new { error = "Unknown support category." });

        var supportRequest = new SupportRequest
        {
            UserId = userId,
            Category = request.Category,
            Subject = request.Subject,
            Message = request.Message,
            Status = "open",
            CreatedAt = DateTime.UtcNow
        };
        _context.SupportRequests.Add(supportRequest);
        await _context.SaveChangesAsync();

        return Ok(new
        {
            supportRequest.RequestId,
            supportRequest.Category,
            supportRequest.Subject,
            supportRequest.Message,
            supportRequest.Status,
            supportRequest.CreatedAt
        });
    }
}
