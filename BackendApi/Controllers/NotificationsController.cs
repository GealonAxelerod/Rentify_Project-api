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
public class NotificationsController : ControllerBase
{
    private readonly AppDbContext _context;

    public NotificationsController(AppDbContext context) => _context = context;

    /// <summary>Get all notifications for a user (self or Admin).</summary>
    [HttpGet("user/{userId}")]
    public async Task<IActionResult> GetByUser(int userId)
    {
        if (!User.IsInRole("Admin"))
        {
            if (!int.TryParse(User.FindFirst("sub")?.Value, out var callerId) || callerId != userId)
                return Forbid();
        }
        var notifications = await _context.Notifications
            .Where(n => n.UserId == userId)
            .Include(n => n.NotificationType)
            .OrderByDescending(n => n.CreatedAt)
            .ToListAsync();
        return Ok(notifications);
    }

    /// <summary>Get a notification by ID (owner or Admin).</summary>
    [HttpGet("{id}")]
    public async Task<IActionResult> GetById(int id)
    {
        var notification = await _context.Notifications
            .Include(n => n.NotificationType)
            .FirstOrDefaultAsync(n => n.NotificationId == id);
        if (notification == null) return NotFound();
        if (!User.IsInRole("Admin"))
        {
            if (!int.TryParse(User.FindFirst("sub")?.Value, out var callerId) || notification.UserId != callerId)
                return Forbid();
        }
        return Ok(notification);
    }

    /// <summary>Mark a notification as read (owner or Admin).</summary>
    [HttpPut("{id}/read")]
    public async Task<IActionResult> MarkRead(int id)
    {
        var notification = await _context.Notifications.FindAsync(id);
        if (notification == null) return NotFound();
        if (!User.IsInRole("Admin"))
        {
            if (!int.TryParse(User.FindFirst("sub")?.Value, out var callerId) || notification.UserId != callerId)
                return Forbid();
        }
        notification.ReadAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();
        return NoContent();
    }

    /// <summary>Create a notification (Admin or Staff).</summary>
    [Authorize("AdminOrStaff")]
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateNotificationRequest request)
    {
        var notification = new Notification
        {
            UserId = request.UserId,
            NotificationTypeId = request.NotificationTypeId,
            Message = request.Message,
            CreatedAt = DateTime.UtcNow,
            ReadAt = null // only MarkRead sets this
        };
        _context.Notifications.Add(notification);
        await _context.SaveChangesAsync();
        return CreatedAtAction(nameof(GetById), new { id = notification.NotificationId }, notification);
    }
}
