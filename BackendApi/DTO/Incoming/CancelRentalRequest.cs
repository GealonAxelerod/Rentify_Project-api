using System.ComponentModel.DataAnnotations;

namespace Rentify_Project_api.DTO.Incoming;

/// <summary>
/// Body for POST /api/rentals/{id}/cancel — the cancel button on the
/// My Rentals page. <see cref="Reason"/> may be null (the page sends
/// "reason or null").
/// </summary>
public class CancelRentalRequest
{
    [StringLength(255)]
    public string? Reason { get; set; }
}
