namespace Rentify_Project_api.Models;

public class ReviewPhoto
{
    public int PhotoId { get; set; }
    public int ReviewId { get; set; }
    /// <summary>Data-URL or stored image URL submitted by the customer on the Return &amp; Review page.</summary>
    public string Url { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }

    public Review? Review { get; set; }
}
