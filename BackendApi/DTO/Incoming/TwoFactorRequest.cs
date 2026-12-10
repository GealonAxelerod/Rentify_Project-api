using System.ComponentModel.DataAnnotations;

namespace Rentify_Project_api.DTO.Incoming;

public class TwoFactorRequest
{
    public bool Enabled { get; set; }

    [StringLength(16)]
    public string? Method { get; set; }
}
