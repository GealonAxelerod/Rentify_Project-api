namespace Rentify_Project_api.DTO.Incoming;

using System.ComponentModel.DataAnnotations;

/// <summary>
/// Body for POST /api/admin/items — admin adds a listing manually from the
/// dashboard. <see cref="Owner"/> is free-form text: it is matched against
/// existing users and materialized as a placeholder profile when no match
/// exists, so every listing always points at a real user row.
/// </summary>
public class AdminItemCreateRequest
{
    [Required]
    [StringLength(200)]
    public string Title { get; set; } = string.Empty;

    [Required]
    [StringLength(200)]
    public string Owner { get; set; } = string.Empty;

    /// <summary>Free-form price text ("₱500/day"); the digits are extracted into DailyRate.</summary>
    public string? Price { get; set; }

    /// <summary>Period label, e.g. "/day" — display only, not persisted (schema has a single DailyRate).</summary>
    public string? PricePeriod { get; set; }

    public bool? IsFeatured { get; set; }

    public bool? IsActive { get; set; }

    /// <summary>Up to 4 display features, echoed back on the create response.</summary>
    public List<string>? Features { get; set; }

    /// <summary>Optional category ID to assign to the listing.</summary>
    public int? CategoryId { get; set; }

    /// <summary>Optional listing location.</summary>
    [StringLength(200)]
    public string? Location { get; set; }

    /// <summary>Optional listing type (e.g. seasonal, daily).</summary>
    [StringLength(100)]
    public string? Type { get; set; }
}
