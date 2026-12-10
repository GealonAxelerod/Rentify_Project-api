namespace Rentify_Project_api.Models;

public class Message
{
    public int MessageId { get; set; }
    public int SenderId { get; set; }
    public int RecipientId { get; set; }
    public string MessageText { get; set; } = string.Empty;
    /// <summary>When the message was sent. Used to order the thread and drive the UI timestamp.</summary>
    public DateTime CreatedAt { get; set; }
    public DateTime? ReadAt { get; set; }
    public int? SupportRequestId { get; set; }
    public string? AttachmentUrl { get; set; }
    public string? AttachmentName { get; set; }

    // Navigation properties
    public User Sender { get; set; } = null!;
    public User Recipient { get; set; } = null!;
    public SupportRequest? SupportRequest { get; set; }
}
