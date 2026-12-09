using System.ComponentModel.DataAnnotations;

namespace Rentify_Project_api.DTO.Incoming;

/// <summary>
/// Body for POST /api/categories (admin-only). The CategoryId key and the
/// Listings/Owner navigations are never client-supplied.
/// </summary>
public class CreateCategoryRequest
{
    [Required]
    [StringLength(100)]
    public string CategoryName { get; set; } = string.Empty;

    [StringLength(255)]
    public string? Description { get; set; }

    public int? UserId { get; set; }
}
