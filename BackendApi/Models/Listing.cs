namespace Rentify_Project_api.Models;

public class Listing
{
    public int ListingId { get; set; }
    public int? CategoryId { get; set; }
    public int OwnerUserId { get; set; }
    public int? ApproveUserId { get; set; }
    public string? Title { get; set; }
    public string? PropertyType { get; set; }
    public decimal DailyRate { get; set; }
    public string? Type { get; set; }
    public string? Location { get; set; }
    public string? FeaturesJson { get; set; }
    public string? Status { get; set; }
    public DateTime CreatedAt { get; set; }

    // Navigation properties
    public Category? Category { get; set; }
    public User Owner { get; set; } = null!;
    public User? Approver { get; set; }
    public ICollection<ListingImage>? Images { get; set; }
    public ICollection<Rental>? Rentals { get; set; }
    public ICollection<StaffApplication>? StaffApplications { get; set; }
    public ICollection<ListingApproval>? Approvals { get; set; }
}
