namespace Rentify_Project_api.DTO.Outcoming;

/// <summary>
/// The authenticated user's profile read from the database (not from the JWT),
/// returned by GET /api/auth/me. The frontend uses this after a token-issuing
/// sign-in to rebuild its session user, so name/phone/handle are the stored
/// values. Null fields mean "not present for this account" (staff/admin have
/// no Customer row, so first/last/phone are null for them).
/// </summary>
public class UserProfileResponse
{
    public int UserId { get; set; }
    public string Email { get; set; } = string.Empty;
    public string? FirstName { get; set; }
    public string? LastName { get; set; }

    /// <summary>Display name: "First Last" for customers, the @handle for staff/admin.</summary>
    public string? Name { get; set; }

    public string? Phone { get; set; }

    /// <summary>The user's @handle (User.UserName). Pinned to the frontend's lowercase key.</summary>
    public string? Username { get; set; }

    /// <summary>One of "Email", "Staff", "Admin" (the User.LoginType column).</summary>
    public string LoginType { get; set; } = string.Empty;

    /// <summary>Mapped role claim: "User" for customers, "Staff" or "Admin" as-is — the same mapping the JWT carries.</summary>
    public string Role { get; set; } = string.Empty;
}
