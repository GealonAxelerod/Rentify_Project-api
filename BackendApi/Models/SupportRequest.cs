namespace Rentify_Project_api.Models;

/// <summary>
/// A support request submitted from the customer "Submit a request" page
/// (POST /api/support/requests). Category is one of booking / payment / item
/// / safety / other. Audit history must survive user removal → nullable
/// Restrict FK.
/// </summary>
public class SupportRequest
{
    public int RequestId { get; set; }
    public int? UserId { get; set; }

    /// <summary>booking | payment | item | safety | other</summary>
    public string Category { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;

    /// <summary>"open" when created; admin flow updates it later.</summary>
    public string? Status { get; set; }
    public DateTime CreatedAt { get; set; }

    // Navigation properties
    public User? User { get; set; }
}
