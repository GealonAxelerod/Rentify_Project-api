using System.IdentityModel.Tokens.Jwt;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Rentify_Project_api.DTO.Incoming;
using Rentify_Project_api.DTO.Outcoming;
using Rentify_Project_api.Services;

namespace Rentify_Project_api.Controllers;

[Route("api/[controller]")]
[ApiController]
public class AuthController : ControllerBase
{
    private readonly IAuthService _authService;
    public AuthController(IAuthService authService) => _authService = authService;

    // ── Login ────────────────────────────────────────────────────────────

    /// <summary>Customer login (email + password). Rejects admin and staff accounts.</summary>
    [HttpPost("login")]
    [EnableRateLimiting("auth")]
    public async Task<ActionResult<AuthResponse>> Login([FromBody] LoginRequest request)
    {
        var response = await _authService.LoginAsync(request);
        if (string.IsNullOrEmpty(response.Token)) return Unauthorized(response);
        return Ok(response);
    }

    /// <summary>
    /// Staff login (email + password + staff code).
    /// Staff code is sent to the applicant's customer notification when admin creates their account.
    /// Only accounts created by the admin can log in here.
    /// </summary>
    [HttpPost("staff-login")]
    [EnableRateLimiting("auth")]
    public async Task<ActionResult<AuthResponse>> StaffLogin([FromBody] StaffLoginRequest request)
    {
        var response = await _authService.StaffLoginAsync(request);
        if (string.IsNullOrEmpty(response.Token)) return Unauthorized(response);
        return Ok(response);
    }

    /// <summary>Admin-only login. Rejects all non-admin accounts.</summary>
    [HttpPost("admin-login")]
    [EnableRateLimiting("auth")]
    public async Task<ActionResult<AuthResponse>> AdminLogin([FromBody] LoginRequest request)
    {
        var response = await _authService.AdminLoginAsync(request);
        if (string.IsNullOrEmpty(response.Token)) return Unauthorized(response);
        return Ok(response);
    }

    // ── Registration ─────────────────────────────────────────────────────

    /// <summary>
    /// Staff self-registration. Creates a pending application reviewed by admin.
    /// On approval, staff code is emailed automatically — one tap from admin.
    /// </summary>
    [HttpPost("register-staff")]
    public async Task<ActionResult<RegisterResponse>> RegisterStaff([FromBody] RegisterStaffRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        var response = await _authService.RegisterStaffAsync(request);
        if (response.Message.Contains("already")) return Conflict(response);
        return Ok(response);
    }

    /// <summary>Register a new customer account. Automatically creates a Customer profile.</summary>
    [HttpPost("register")]
    public async Task<ActionResult<RegisterResponse>> Register([FromBody] RegisterRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        var response = await _authService.RegisterAsync(request);
        if (response.Message == "Email already exists") return Conflict(response);
        return Ok(response);
    }

    /// <summary>
    /// Register the admin account. Only one admin allowed — blocked after first registration.
    /// Requires the shared AdminBootstrap:Secret when configured (see appsettings).
    /// </summary>
    [HttpPost("register-admin")]
    public async Task<ActionResult<RegisterResponse>> RegisterAdmin([FromBody] RegisterAdminRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        var response = await _authService.RegisterAdminAsync(request);
        if (response.Message.Contains("admin secret", StringComparison.OrdinalIgnoreCase))
            return Unauthorized(response);
        if (response.Message.Contains("already exists")) return Conflict(response);
        return Ok(response);
    }

    // ── Staff application ────────────────────────────────────────────────

    /// <summary>
    /// Customer applies to become staff. Max 3 active applications.
    /// Admin is notified automatically. Admin then reviews and creates the staff account.
    /// </summary>
    [Authorize]
    [HttpPost("apply-staff")]
    public async Task<ActionResult<StaffApplicationResponse>> ApplyForStaff([FromBody] StaffApplicationRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        var response = await _authService.ApplyForStaffAsync(request);
        if (response.Message.Contains("not a registered customer") ||
            response.Message.Contains("limit reached"))
            return BadRequest(response);
        return Ok(response);
    }

    // ── Password reset (3 steps) ─────────────────────────────────────────

    /// <summary>
    /// Step 1 — Enter email. Generates a 6-digit OTP valid for 15 minutes.
    /// OTP is delivered via in-app notification (email sender can be wired in later).
    /// Always returns the same message regardless of whether email exists (security).
    /// </summary>
    [HttpPost("forgot-password")]
    [EnableRateLimiting("otp")]
    public async Task<ActionResult<RegisterResponse>> ForgotPassword([FromBody] ForgotPasswordRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        var response = await _authService.ForgotPasswordAsync(request);
        return Ok(response);
    }

    /// <summary>
    /// Step 2 — Verify the 6-digit OTP. Returns success if valid and not expired.
    /// </summary>
    [HttpPost("verify-reset-code")]
    [EnableRateLimiting("otp")]
    public async Task<ActionResult<RegisterResponse>> VerifyResetCode([FromBody] VerifyResetCodeRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        var response = await _authService.VerifyResetCodeAsync(request);
        if (response.Message.Contains("Invalid")) return BadRequest(response);
        return Ok(response);
    }

    /// <summary>
    /// Step 3 — Submit email + OTP + new password + confirm password.
    /// OTP is marked used after success and cannot be reused.
    /// </summary>
    [HttpPost("reset-password")]
    [EnableRateLimiting("otp")]
    public async Task<ActionResult<RegisterResponse>> ResetPassword([FromBody] ResetPasswordRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        var response = await _authService.ResetPasswordAsync(request);
        if (response.Message.Contains("Invalid")) return BadRequest(response);
        return Ok(response);
    }

    // ── Session ──────────────────────────────────────────────────────────

    /// <summary>Logout the current user.</summary>
    [HttpPost("logout")]
    [Authorize]
    public async Task<IActionResult> Logout()
    {
        var userIdStr = User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
        if (int.TryParse(userIdStr, out var userId))
            await _authService.LogoutAsync(userId);
        return Ok(new { message = "Logged out." });
    }

    /// <summary>
    /// The currently authenticated user's profile read from the database (User + Customer
    /// rows), not just the JWT claims. The frontend calls this right after a token-issuing
    /// sign-in (customer / staff / admin login all return only { message, token, expiresAt })
    /// to rebuild its session user: name, phone and handle are the stored values.
    /// </summary>
    [HttpGet("me")]
    [Authorize]
    public async Task<IActionResult> Me()
    {
        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId))
            return Unauthorized();
        var profile = await _authService.GetProfileAsync(userId);
        return Ok(profile);
    }

    // ── Account management (customer settings pages) ────────────────────

    /// <summary>
    /// Change the caller's password. Wrong current password → 400 with a
    /// message the settings page can display.
    /// </summary>
    [Authorize]
    [HttpPost("change-password")]
    public async Task<ActionResult<RegisterResponse>> ChangePassword([FromBody] ChangePasswordRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId))
            return Unauthorized();
        var response = await _authService.ChangePasswordAsync(userId, request);
        if (response.Message.Contains("incorrect", StringComparison.OrdinalIgnoreCase))
            return BadRequest(response);
        if (response.Message.Contains("not found", StringComparison.OrdinalIgnoreCase))
            return NotFound(response);
        return Ok(response);
    }

    /// <summary>
    /// Update the caller's profile (Personal Info / Settings pages). Partial
    /// update — only the fields present in the body are written. Customer
    /// name/phone land on the Customer row; email/handle land on the User row.
    /// </summary>
    [Authorize]
    [HttpPut("profile")]
    public async Task<ActionResult<ProfileResponse>> UpdateProfile([FromBody] ProfileUpdateRequest request)
    {
        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId))
            return Unauthorized();
        var response = await _authService.UpdateProfileAsync(userId, request);
        if (response.Message == "Email already in use.") return Conflict(response);
        if (response.Message == "User not found.") return NotFound(response);
        return Ok(response);
    }

    /// <summary>
    /// Deactivate the caller's account (soft delete — hard removal is blocked
    /// by Restrict FKs on the child tables). The reason is optional and is
    /// recorded in the audit trail.
    /// </summary>
    [Authorize]
    [HttpDelete("delete-account")]
    public async Task<ActionResult<RegisterResponse>> DeleteAccount([FromBody] DeleteAccountRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId))
            return Unauthorized();
        var response = await _authService.DeleteAccountAsync(userId, request);
        if (response.Message.Contains("not found", StringComparison.OrdinalIgnoreCase))
            return NotFound(response);
        return Ok(response);
    }

    // ── CSRF ────────────────────────────────────────────────────────────

    /// <summary>
    /// Issue a one-time CSRF token for state-changing admin/staff calls.
    /// The frontend fetches this before every status PATCH and echoes the value
    /// back in the "X-CSRF-TOKEN" header. (Server-side enforcement of that
    /// header is a follow-up; for now the token proves the caller is
    /// authenticated, mirroring the frontend mock's { token } contract.)
    /// </summary>
    [HttpGet("csrf")]
    [Authorize]
    public IActionResult Csrf()
    {
        return Ok(new { token = Guid.NewGuid().ToString() });
    }
}
