namespace Rentify_Project_api.DTO.Outcoming;

/// <summary>
/// A storefront listing projected with the presentation fields the frontend
/// cards read directly: owner display name, uploaded image URLs and
/// published-review stats. GET /api/listings returns rows in this shape so
/// the frontend needs no extra round-trips.
/// </summary>
public class ListingResponse
{
    public int ListingId { get; set; }
    public string? Title { get; set; }
    public string? PropertyType { get; set; }
    public decimal DailyRate { get; set; }
    public string? Type { get; set; }
    public string? Location { get; set; }
    public List<string> Features { get; set; } = new();
    public string? Status { get; set; }
    public bool IsRented { get; set; }
    public DateTime CreatedAt { get; set; }
    public ListingCategoryResponse? Category { get; set; }
    public ListingOwnerResponse Owner { get; set; } = new();

    /// <summary>Uploaded image paths ("/uploads/listings/{file}"), oldest first.</summary>
    public List<string> Images { get; set; } = new();

    /// <summary>Average rating across PUBLISHED reviews only; null when there are none.</summary>
    public double? Rating { get; set; }
    public int ReviewCount { get; set; }

    /// <summary>The published review entries the detail page lists, newest first.</summary>
    public List<ListingReviewResponse> ReviewList { get; set; } = new();
}

public class ListingCategoryResponse
{
    public int CategoryId { get; set; }
    public string? CategoryName { get; set; }
    public string? Description { get; set; }
}

public class ListingOwnerResponse
{
    public int UserId { get; set; }
    public string? Email { get; set; }
    public string? UserName { get; set; }

    /// <summary>
    /// Owner display name: the owner's Customer first+last where a Customer row
    /// exists, else the @handle, else the email — so staff/admin listings never
    /// render an email address as the owner name.
    /// </summary>
    public string? DisplayName { get; set; }
}

public class ListingReviewResponse
{
    public string Author { get; set; } = string.Empty;
    public DateTime Date { get; set; }
    public int Rating { get; set; }
    public string? Text { get; set; }
}
