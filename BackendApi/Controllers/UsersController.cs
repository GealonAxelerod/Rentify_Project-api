using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Rentify_Project_api.Data;
using Rentify_Project_api.Models;

namespace Rentify_Project_api.Controllers;

[ApiController]
[Authorize("AdminOnly")]
[Route("api/[controller]")]
public class UsersController : ControllerBase
{
    private readonly AppDbContext _context;

    public UsersController(AppDbContext context) => _context = context;

    /// <summary>Get all users (password excluded).</summary>
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var users = await _context.Users
            .Select(u => new { u.UserId, u.Email, u.UserName, u.LoginType, u.CreatedAt })
            .ToListAsync();
        return Ok(users);
    }

    /// <summary>Get a user by ID.</summary>
    [HttpGet("{id}")]
    public async Task<IActionResult> GetById(int id)
    {
        var user = await _context.Users
            .Where(u => u.UserId == id)
            .Select(u => new { u.UserId, u.Email, u.UserName, u.LoginType, u.CreatedAt })
            .FirstOrDefaultAsync();
        return user == null ? NotFound() : Ok(user);
    }

    /// <summary>Get listings owned by a user.</summary>
    [HttpGet("{id}/listings")]
    public async Task<IActionResult> GetListings(int id)
    {
        var listings = await _context.Listings
            .Where(l => l.OwnerUserId == id)
            .Include(l => l.Category)
            .ToListAsync();
        return Ok(listings);
    }

    /// <summary>Get activity log for a user.</summary>
    [HttpGet("{id}/activity")]
    public async Task<IActionResult> GetActivity(int id)
    {
        var logs = await _context.ActivityLogs
            .Where(a => a.UserId == id)
            .OrderByDescending(a => a.OccurredAt)
            .ToListAsync();
        return Ok(logs);
    }
}
