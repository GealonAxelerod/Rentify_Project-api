using Rentify_Project_api.DTO.Incoming;
using Rentify_Project_api.DTO.Outcoming;

namespace Rentify_Project_api.Services;

public interface IAuthService
{
    // ── Login ────────────────────────────────────────────────────────────
    Task<AuthResponse> LoginAsync(LoginRequest request, string? ipAddress = null);
    Task<AuthResponse> AdminLoginAsync(LoginRequest request, string? ipAddress = null);
    Task LogoutAsync(int userId);

    // ── Account management ──────────────────────────────────────────────
    Task<RegisterResponse> ChangePasswordAsync(int userId, ChangePasswordRequest request);
    Task<RegisterResponse> DeleteAccountAsync(int userId, DeleteAccountRequest request);
    Task<ProfileResponse> UpdateProfileAsync(int userId, ProfileUpdateRequest request);
    Task<UserProfileResponse> GetProfileAsync(int userId);

    // ── Registration ─────────────────────────────────────────────────────
    Task<RegisterResponse> RegisterAsync(RegisterRequest request);
    Task<RegisterResponse> RegisterAdminAsync(RegisterAdminRequest request);

    // ── Staff application ────────────────────────────────────────────────
    Task<StaffApplicationResponse> ApplyForStaffAsync(int callerUserId, StaffApplicationRequest request);
    Task<RegisterResponse> RegisterStaffAsync(RegisterStaffRequest request);

    // ── Password reset ───────────────────────────────────────────────────
    Task<RegisterResponse> ForgotPasswordAsync(ForgotPasswordRequest request);
    Task<RegisterResponse> VerifyResetCodeAsync(VerifyResetCodeRequest request);
    Task<RegisterResponse> ResetPasswordAsync(ResetPasswordRequest request);
}
