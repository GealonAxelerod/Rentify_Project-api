using System.ComponentModel.DataAnnotations;

namespace Rentify_Project_api.DTO.Incoming;

/// <summary>
/// Body for POST /api/support/requests — the customer Submit a Request
/// page. Category is one of booking / payment / item / safety / other.
/// </summary>
public class CreateSupportRequest
{
    [Required]
    [StringLength(32)]
    public string Category { get; set; } = string.Empty;

    [Required]
    [StringLength(255)]
    public string Subject { get; set; } = string.Empty;

    [Required]
    public string Message { get; set; } = string.Empty;
}
