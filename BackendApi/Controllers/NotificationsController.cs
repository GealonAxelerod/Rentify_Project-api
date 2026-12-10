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

    /// <summary>Get all notifications for the currently authenticated user.</summary>
    [HttpGet]
    public async Task<IActionResult> GetMine()
    {
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var callerId))
            return Unauthorized();

        var notifications = await _context.Notifications
            .AsNoTracking()
            .Where(n => n.UserId == callerId)
            .Include(n => n.NotificationType)
            .OrderByDescending(n => n.CreatedAt)
            .ToListAsync();
        return Ok(notifications);
    }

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

    /// <summary>Mark all unread notifications for the caller as read.</summary>
    [HttpPut("read-all")]
    public async Task<IActionResult> MarkAllRead()
    {
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var callerId))
            return Unauthorized();

        var unread = await _context.Notifications
            .Where(n => n.UserId == callerId && n.ReadAt == null)
            .ToListAsync();
        var now = DateTime.UtcNow;
        foreach (var n in unread)
            n.ReadAt = now;
        if (unread.Count > 0)
            await _context.SaveChangesAsync();
        return NoContent();
    }

    /// <summary>Delete a single notification (owner or Admin).</summary>
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var notification = await _context.Notifications.FindAsync(id);
        if (notification == null) return NotFound();
        if (!User.IsInRole("Admin"))
        {
            if (!int.TryParse(User.FindFirst("sub")?.Value, out var callerId) || notification.UserId != callerId)
                return Forbid();
        }
        _context.Notifications.Remove(notification);
        await _context.SaveChangesAsync();
        return NoContent();
    }

    /// <summary>Clear all notifications for the caller.</summary>
    [HttpDelete]
    public async Task<IActionResult> ClearAll()
    {
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var callerId))
            return Unauthorized();

        var mine = await _context.Notifications.Where(n => n.UserId == callerId).ToListAsync();
        if (mine.Count > 0)
        {
            _context.Notifications.RemoveRange(mine);
            await _context.SaveChangesAsync();
        }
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
