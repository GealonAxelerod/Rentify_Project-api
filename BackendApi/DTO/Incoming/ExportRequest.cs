using System.ComponentModel.DataAnnotations;

namespace Rentify_Project_api.DTO.Incoming;

/// <summary>
/// Body for POST /api/user/export — the customer Download Data page.
/// <see cref="Datasets"/> carries the selected dataset ids
/// ("profile" | "rentals" | "reviews" | "messages" | "activity").
/// </summary>
public class ExportRequest
{
    [Required]
    public List<string> Datasets { get; set; } = new();
}
