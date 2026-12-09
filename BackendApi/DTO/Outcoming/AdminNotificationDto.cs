namespace Rentify_Project_api.DTO.Outcoming;

public class AdminNotificationDto
{
    public int NotificationId { get; set; }
    public string TypeName { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string Message { get; set; } = string.Empty;
    public DateTime? ReadAt { get; set; }
    public DateTime CreatedAt { get; set; }
}
