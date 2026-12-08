using System.Text.Json.Serialization;

namespace Rentify_Project_api.Models;

public class User
{
    public int UserId { get; set; }
    public string Email { get; set; } = string.Empty;
    public string? UserName { get; set; }
    /// <summary>Secret — never serialized to the client. Readable in-process by IPasswordHasher only.</summary>
    [JsonIgnore]
    public string PasswordHash { get; set; } = string.Empty;
    public string LoginType { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }

    /// <summary>
    /// Admin account status shown on the Customers dashboard ("active"/"inactive").
    /// Admins flip it via PATCH /api/admin/customers/{id}/status; a deactivated
    /// user cannot log in. Distinct from <see cref="Customer.Status"/>, which is
    /// the automatic online/offline flag toggled by login/logout.
    /// </summary>
    public bool IsActive { get; set; } = true;

    // Navigation properties
    public Customer? Customer { get; set; }
    public Admin? Admin { get; set; }
    public Staff? Staff { get; set; }
    public ICollection<Category>? Categories { get; set; }
    public ICollection<Listing>? OwnedListings { get; set; }
    public ICollection<Listing>? ApprovedListings { get; set; }
    public ICollection<PaymentMethod>? PaymentMethods { get; set; }
    public ICollection<Message>? SentMessages { get; set; }
    public ICollection<Message>? ReceivedMessages { get; set; }
    public ICollection<Review>? Reviews { get; set; }
    public ICollection<RentalStatusHistory>? StatusHistory { get; set; }
    public ICollection<RentalCancellation>? RentalCancellations { get; set; }
    public ICollection<StaffApplication>? StaffApplications { get; set; }
    public ICollection<StaffAssignment>? StaffAssignments { get; set; }
    public ICollection<ListingApproval>? ListingApprovals { get; set; }
    public ICollection<Notification>? Notifications { get; set; }
    public ICollection<ActivityLog>? ActivityLogs { get; set; }
    public ICollection<ChatHistory>? ChatHistory { get; set; }
    public ICollection<ChallengeLog>? ChallengeLogs { get; set; }
    public UserPreferences? Preferences { get; set; }
    public ICollection<SupportRequest>? SupportRequests { get; set; }
}
