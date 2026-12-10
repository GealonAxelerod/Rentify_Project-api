namespace Rentify_Project_api.DTO.Outcoming;

/// <summary>
/// Row shape for the admin listings table (GET /api/admin/items) and the
/// create response (POST /api/admin/items). Mirrors the frontend mock contract:
/// the frontend renders status as !isActive -> "Rejected",
/// isActive + isFeatured -> "Active", otherwise "Pending".
/// </summary>
public class AdminItemDto
{
    public int Id { get; set; }
    public string Title { get; set; } = string.Empty;

    /// <summary>Display name of the owner user.</summary>
    public string Owner { get; set; } = string.Empty;

    /// <summary>Daily rate as a plain number string.</summary>
    public string Price { get; set; } = "0";

    /// <summary>Formatted price shown in the table, e.g. "₱500/day".</summary>
    public string PricePeriod { get; set; } = "₱0/day";

    /// <summary>False only for rejected listings; drives the "Rejected" row state.</summary>
    public bool IsActive { get; set; }

    /// <summary>True when the latest approval decision is "approved"; drives the "Active" row state.</summary>
    public bool IsFeatured { get; set; }

    /// <summary>Explicit listing status ("pending", "active", or "rejected").</summary>
    public string Status { get; set; } = "pending";

    /// <summary>Display features; echoed back on create (persistence deferred — no features column yet).</summary>
    public List<string>? Features { get; set; }

    /// <summary>All uploaded images; <c>images[0].imageUrl</c> is what the table thumbnail reads.</summary>
    public List<AdminItemImage>? Images { get; set; }

    /// <summary>Convenience: first image url, or null when none uploaded.</summary>
    public string? ImageUrl { get; set; }

    /// <summary>Assigned or resolved category ID, if any.</summary>
    public int? CategoryId { get; set; }

    /// <summary>Assigned or resolved category name, if any.</summary>
    public string? CategoryName { get; set; }

    public string? Location { get; set; }
    public string? Type { get; set; }
}

public class AdminItemImage
{
    public string? ImageUrl { get; set; }
}
