using System.ComponentModel.DataAnnotations;

namespace Rentify_Project_api.DTO.Incoming;

/// <summary>
/// Body for DELETE /api/auth/delete-account. The reason is optional
/// (the frontend sends { reason } where reason may be absent).
/// </summary>
public class DeleteAccountRequest
{
    [StringLength(500)]
    public string? Reason { get; set; }
}
