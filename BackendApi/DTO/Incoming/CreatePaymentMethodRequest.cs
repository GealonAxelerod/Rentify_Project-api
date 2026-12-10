using System.ComponentModel.DataAnnotations;

namespace Rentify_Project_api.DTO.Incoming;

public class CreatePaymentMethodRequest
{
    [Required]
    [StringLength(255)]
    public string Provider { get; set; } = string.Empty;

    [StringLength(255)]
    public string? ExternalReference { get; set; }

    public bool IsDefault { get; set; }
}
