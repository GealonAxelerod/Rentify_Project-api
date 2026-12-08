namespace Rentify_Project_api.DTO.Outcoming;

/// <summary>
/// A single uploaded listing image. Mirrors the scalar ListingImage fields
/// without the Listing back-navigation, so it serializes cleanly.
/// </summary>
public class ListingImageResponse
{
    public int ImageId { get; set; }
    public int ListingId { get; set; }
    public string ImageUrl { get; set; } = string.Empty;
    public DateTime UploadedAt { get; set; }
}
