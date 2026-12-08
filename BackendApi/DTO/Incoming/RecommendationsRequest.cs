using System.ComponentModel.DataAnnotations;

namespace Rentify_Project_api.DTO.Incoming;

/// <summary>
/// Body for POST /api/assistant/recommendations — the rental assistant
/// chat box. Empty/whitespace message → 400 { error }.
/// </summary>
public class RecommendationsRequest
{
    [Required]
    public string Message { get; set; } = string.Empty;
}
