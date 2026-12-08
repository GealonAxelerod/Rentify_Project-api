using System.ComponentModel.DataAnnotations;

namespace Rentify_Project_api.DTO.Incoming;

/// <summary>
/// Body for PUT /api/user/activity-status — the customer Activity Status
/// page. <see cref="Status"/> is "on" or "off"; visibility is
/// everyone / connections / nobody.
/// </summary>
public class ActivityStatusRequest
{
    [Required]
    [StringLength(16)]
    public string Status { get; set; } = string.Empty;

    [StringLength(500)]
    public string? CustomMessage { get; set; }

    [StringLength(16)]
    public string? Visibility { get; set; }
}
