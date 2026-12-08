using System.ComponentModel.DataAnnotations;

namespace Rentify_Project_api.DTO.Incoming;

/// <summary>
/// Body for POST /api/rentals/{id}/review — the Return &amp; Review form.
/// The table only stores the overall rating + text; detailedRatings and
/// photos are accepted (so the client contract is satisfied) but not
/// persisted — photo storage has no table yet.
/// </summary>
public class RentalReviewSubmitRequest
{
    [Range(1, 5)]
    public int Rating { get; set; }

    [StringLength(500)]
    public string? ReviewText { get; set; }

    public Dictionary<string, int>? DetailedRatings { get; set; }

    public List<string>? Photos { get; set; }
}
