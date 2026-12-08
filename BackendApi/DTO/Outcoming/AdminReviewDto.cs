namespace Rentify_Project_api.DTO.Outcoming;

/// <summary>
/// Admin-facing review row for GET /api/admin/reviews.
/// PascalCase properties serialize to camelCase keys the admin UI reads.
/// </summary>
public class AdminReviewDto
{
    public int Id { get; set; }

    public string CustomerName { get; set; } = string.Empty;

    public string CustomerEmail { get; set; } = string.Empty;

    public string ItemTitle { get; set; } = string.Empty;

    public int Rating { get; set; }

    public string Status { get; set; } = "pending"; // published, flagged, hidden, removed, pending

    public DateTime CreatedAt { get; set; }

    public string? Message { get; set; }

    public string? DetailedRatingsJson { get; set; }
}