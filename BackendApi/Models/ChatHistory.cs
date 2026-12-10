namespace Rentify_Project_api.Models;

public class ChatHistory
{
    public int LogId { get; set; }
    public int? UserId { get; set; }
    public string? Action { get; set; }
    public string? IpAddress { get; set; }
    public string? UserMessage { get; set; }
    public string? AssistantReply { get; set; }
    public string? RecommendedItemIds { get; set; }
    public bool ExternalAiUsed { get; set; }
    public DateTime CreatedAt { get; set; }

    // Navigation properties
    public User? User { get; set; }
}
