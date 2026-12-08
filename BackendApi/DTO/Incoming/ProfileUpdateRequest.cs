using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace Rentify_Project_api.DTO.Incoming;

/// <summary>
/// Partial profile update. Every field is optional: a <c>null</c> value means
/// "not provided in this request — leave the stored value alone". The Personal
/// Info page (customer) sends name/email/phone/username (+ ignored
/// location/bio/profileImage, which have no DB columns); the admin Settings
/// page sends only name/email.
/// </summary>
public class ProfileUpdateRequest
{
    /// <summary>Full display name. For a customer it is split into
    /// Customer.FirstName / Customer.LastName; for an admin/staff (no Customer
    /// row) it is stored as the User display name.</summary>
    public string? Name { get; set; }

    [EmailAddress]
    public string? Email { get; set; }

    /// <summary>Customer.Phone — nullable; sent by the customer page only.</summary>
    public string? Phone { get; set; }

    /// <summary>
    /// The @handle, bound to the frontend's lowercase <c>username</c> key.
    /// (Under the default camelCase policy the C# property <c>UserName</c> would
    /// otherwise expect <c>userName</c> and never bind the sent <c>username</c>.)
    /// Maps to User.UserName; the admin Settings page does not send it.
    /// </summary>
    [JsonPropertyName("username")]
    public string? UserName { get; set; }
}
