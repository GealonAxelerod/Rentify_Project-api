using System.IdentityModel.Tokens.Jwt;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Rentify_Project_api.Data;
using Rentify_Project_api.DTO.Incoming;
using Rentify_Project_api.Models;
using Rentify_Project_api.Services;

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
    private readonly IAdminNotificationBroadcaster? _broadcaster;
    private readonly IWebHostEnvironment? _env;

    public SupportController(AppDbContext context, IAdminNotificationBroadcaster? broadcaster = null, IWebHostEnvironment? env = null)
    {
        _context = context;
        _broadcaster = broadcaster;
        _env = env;
    }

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

        await AdminNotificationHelper.NotifyAdminAsync(_context, _broadcaster, "Flagged",
            $"New support request ({request.Category}): {request.Subject}",
            "Support request submitted");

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

    /// <summary>POST /api/support/requests/with-attachments — create a support request with optional file attachments.</summary>
    [HttpPost("requests/with-attachments")]
    [Consumes("multipart/form-data")]
    public async Task<IActionResult> CreateRequestWithAttachments()
    {
        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId))
            return Unauthorized();

        var category = (Request.Form["category"].ToString() ?? string.Empty).Trim().ToLowerInvariant();
        var subject = (Request.Form["subject"].ToString() ?? string.Empty).Trim();
        var message = (Request.Form["message"].ToString() ?? string.Empty).Trim();

        if (string.IsNullOrWhiteSpace(category) || string.IsNullOrWhiteSpace(subject) || string.IsNullOrWhiteSpace(message))
            return BadRequest(new { error = "Category, subject, and message are required." });
        if (!ValidCategories.Contains(category))
            return BadRequest(new { error = "Unknown support category." });

        var supportRequest = new SupportRequest
        {
            UserId = userId,
            Category = category,
            Subject = subject,
            Message = message,
            Status = "open",
            CreatedAt = DateTime.UtcNow
        };
        _context.SupportRequests.Add(supportRequest);
        await _context.SaveChangesAsync();

        var files = Request.Form.Files;
        foreach (var file in files)
        {
            if (file.Length == 0) continue;
            string attachmentUrl;
            string attachmentName;
            try
            {
                (attachmentUrl, attachmentName) = await MessageAttachmentHelper.SaveAsync(file, _env);
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { error = ex.Message });
            }

            _context.Messages.Add(new Message
            {
                SenderId = userId,
                RecipientId = userId,
                SupportRequestId = supportRequest.RequestId,
                MessageText = $"Attached file: {attachmentName}",
                AttachmentUrl = attachmentUrl,
                AttachmentName = attachmentName,
                CreatedAt = DateTime.UtcNow
            });
        }
        if (files.Count > 0)
            await _context.SaveChangesAsync();

        await AdminNotificationHelper.NotifyAdminAsync(_context, _broadcaster, "Flagged",
            $"New support request ({category}): {subject}",
            "Support request submitted");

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
