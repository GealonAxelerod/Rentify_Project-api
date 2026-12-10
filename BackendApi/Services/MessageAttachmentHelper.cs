namespace Rentify_Project_api.Services;

public static class MessageAttachmentHelper
{
    private const long MaxFileSizeBytes = 10 * 1024 * 1024; // 10 MB

    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg", ".jpeg", ".png", ".gif", ".webp",
        ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".csv"
    };

    public static async Task<(string Url, string Name)> SaveAsync(IFormFile file, IWebHostEnvironment? env)
    {
        if (file.Length <= 0)
            throw new ArgumentException("The attached file is empty.");
        if (file.Length > MaxFileSizeBytes)
            throw new ArgumentException("Attachment must be 10 MB or smaller.");

        var originalName = Path.GetFileName(file.FileName);
        var ext = Path.GetExtension(originalName);
        if (string.IsNullOrWhiteSpace(ext) || !AllowedExtensions.Contains(ext))
            throw new ArgumentException("Unsupported file type. Allowed: images, PDF, Word, Excel, PowerPoint, TXT, and CSV.");

        var root = env?.WebRootPath ?? Path.Combine(env?.ContentRootPath ?? Directory.GetCurrentDirectory(), "wwwroot");
        var folder = Path.Combine(root, "uploads", "messages");
        Directory.CreateDirectory(folder);

        var storedName = $"{Guid.NewGuid()}{ext.ToLowerInvariant()}";
        var fullPath = Path.Combine(folder, storedName);

        await using var stream = File.Create(fullPath);
        await file.CopyToAsync(stream);

        return ($"/uploads/messages/{storedName}", originalName);
    }
}
