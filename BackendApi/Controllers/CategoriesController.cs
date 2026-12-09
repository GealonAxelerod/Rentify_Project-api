using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Rentify_Project_api.Data;
using Rentify_Project_api.DTO.Incoming;
using Rentify_Project_api.Models;
using Rentify_Project_api.Services;

namespace Rentify_Project_api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class CategoriesController : ControllerBase
{
    private readonly AppDbContext _context;

    public CategoriesController(AppDbContext context) => _context = context;

    /// <summary>Get all categories.</summary>
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var categories = await _context.Categories
            .AsNoTracking()
            .ToListAsync();

        var activeListings = await _context.Listings
            .AsNoTracking()
            .Where(l => l.Status != "rejected")
            .ToListAsync();

        var countsByCategoryId = new Dictionary<int, int>();
        foreach (var listing in activeListings)
        {
            var resolvedId = CategoryMatcher.ResolveCategoryId(listing, categories);
            if (resolvedId != null)
            {
                countsByCategoryId[resolvedId.Value] = countsByCategoryId.GetValueOrDefault(resolvedId.Value) + 1;
            }
        }

        var result = categories.Select(c => new
        {
            c.CategoryId,
            c.CategoryName,
            c.Description,
            c.UserId,
            ItemCount = countsByCategoryId.GetValueOrDefault(c.CategoryId)
        }).ToList();

        return Ok(result);
    }

    /// <summary>Get a category by ID.</summary>
    [HttpGet("{id}")]
    public async Task<IActionResult> GetById(int id)
    {
        var category = await _context.Categories
            .AsNoTracking()
            .Where(c => c.CategoryId == id)
            .Select(c => new
            {
                c.CategoryId,
                c.CategoryName,
                c.Description,
                c.UserId
            })
            .FirstOrDefaultAsync();
        return category == null ? NotFound() : Ok(category);
    }

    /// <summary>Create a category.</summary>
    [Authorize("AdminOrStaff")]
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateCategoryRequest request)
    {
        var category = new Category
        {
            CategoryName = request.CategoryName,
            Description = request.Description,
            UserId = request.UserId
        };
        _context.Categories.Add(category);
        await _context.SaveChangesAsync();
        return CreatedAtAction(nameof(GetById), new { id = category.CategoryId }, category);
    }

    /// <summary>Update a category.</summary>
    [Authorize("AdminOrStaff")]
    [HttpPut("{id}")]
    public async Task<IActionResult> Update(int id, [FromBody] Category category)
    {
        var existing = await _context.Categories.FindAsync(id);
        if (existing == null) return NotFound();
        existing.CategoryName = category.CategoryName;
        existing.Description = category.Description;
        await _context.SaveChangesAsync();
        return NoContent();
    }

    /// <summary>Delete a category.</summary>
    [Authorize("AdminOrStaff")]
    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(int id)
    {
        var existing = await _context.Categories.FindAsync(id);
        if (existing == null) return NotFound();

        // Detach any listings referencing this category so FK constraints don't fail
        var linkedListings = await _context.Listings.Where(l => l.CategoryId == id).ToListAsync();
        foreach (var listing in linkedListings)
        {
            listing.CategoryId = null;
        }

        _context.Categories.Remove(existing);
        await _context.SaveChangesAsync();
        return NoContent();
    }

}
