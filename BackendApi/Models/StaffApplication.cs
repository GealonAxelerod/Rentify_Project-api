using System.Text.Json.Serialization;

namespace Rentify_Project_api.Models;

public class StaffApplication
{
    public int ApplicationId { get; set; }

    // Null until approved — staff registers independently, not tied to a customer
    public int? UserId { get; set; }

    public int? ListingId { get; set; }
    public string? Type { get; set; }
    public string? Status { get; set; } // "pending" | "approved" | "rejected"
    public int? ReviewedBy { get; set; }
    public DateTime? ReviewedAt { get; set; }
    public DateTime? CreatedAt { get; set; } // First validated on submission

    // Staff self-registration fields — stored until admin approves
    public string ApplicantFullName { get; set; } = string.Empty;
    public string ApplicantEmail { get; set; } = string.Empty;
    /// <summary>Secret — pre-approval password hash. Never serialized to the client;
    /// read by AdminService.ReviewApplicationAsync when creating the staff account.</summary>
    [JsonIgnore]
    public string ApplicantPasswordHash { get; set; } = string.Empty;

    // Navigation properties
    public User? Applicant { get; set; }
    public Listing? Listing { get; set; }
    public User? Reviewer { get; set; }
}
