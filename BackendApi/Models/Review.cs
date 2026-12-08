namespace Rentify_Project_api.Models;

public class Review
{
    public int ReviewId { get; set; }
    public int Rating { get; set; }
    public string? Status { get; set; }
    public int? ReviewerId { get; set; }
    /// <summary>Legacy path: the payment the review is attached to (admin UI at /api/reviews).</summary>
    public int? RentalPaymentId { get; set; }
    /// <summary>Customer path: the rental being reviewed (GET/POST /api/rentals/reviews).</summary>
    public int? RentalId { get; set; }
    /// <summary>Optional written feedback, max 500 chars (frontend limit).</summary>
    public string? Message { get; set; }
    /// <summary>JSON blob of the category→stars map the Return &amp; Review page submits (e.g. {"Condition Accuracy":5}).</summary>
    public string? DetailedRatingsJson { get; set; }
    public DateTime CreatedAt { get; set; }

    // Navigation properties
    public User? Reviewer { get; set; }
    public Payment? RentalPayment { get; set; }
    public Rental? Rental { get; set; }
    public ICollection<ReviewPhoto> Photos { get; set; } = new List<ReviewPhoto>();
}
