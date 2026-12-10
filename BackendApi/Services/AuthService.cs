using Rentify_Project_api.DTO.Incoming;
using Rentify_Project_api.DTO.Outcoming;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Rentify_Project_api.Data;
using Rentify_Project_api.Models;
using Microsoft.AspNetCore.Identity;
using System.Text;

namespace Rentify_Project_api.Services;

public class AuthService : IAuthService
{
    private readonly AppDbContext _context;
    private readonly IPasswordHasher<User> _passwordHasher;
    private readonly JwtSettings _jwtSettings;
    private readonly IEmailService _emailService;
    private readonly IConfiguration _config;
    private readonly ILogger<AuthService> _logger;
    private readonly IAdminNotificationBroadcaster? _broadcaster;

    private const int StaffApplicationLimit = 3;
    private const int OtpExpiryMinutes = 15;

    public AuthService(AppDbContext context, IPasswordHasher<User> passwordHasher, JwtSettings jwtSettings, IEmailService emailService, IConfiguration config, ILogger<AuthService> logger, IAdminNotificationBroadcaster? broadcaster = null)
    {
        _context = context;
        _passwordHasher = passwordHasher;
        _jwtSettings = jwtSettings;
        _emailService = emailService;
        _config = config;
        _logger = logger;
        _broadcaster = broadcaster;
    }

    // ── Login ────────────────────────────────────────────────────────────

    public async Task<AuthResponse> LoginAsync(LoginRequest request, string? ipAddress = null)
    {
        var user = await _context.Users.FirstOrDefaultAsync(u => u.Email == request.Email);
        if (user == null)
        {
            await RecordChallengeAsync(null, request.Email, ipAddress);
            return Fail();
        }

        // Admin must use the admin login endpoint
        if (user.LoginType == "Admin")
        {
            await RecordChallengeAsync(user.UserId, request.Email, ipAddress);
            return Fail();
        }

        if (!VerifyPassword(user, request.Password))
        {
            await RecordChallengeAsync(user.UserId, request.Email, ipAddress);
            return Fail();
        }

        // Deactivated by an admin — only an admin can lift the deactivation
        if (!user.IsActive)
        {
            await RecordChallengeAsync(user.UserId, request.Email, ipAddress);
            return new AuthResponse { Message = "Your account has been deactivated. Only an administrator can reactivate it." };
        }

        // Mark customer online (staff have no Customer row, so this is a no-op for them)
        var customer = await _context.Customers.FirstOrDefaultAsync(c => c.CustomerId == user.UserId);
        if (customer != null) { customer.Status = true; }

        await _context.ChallengeLogs.AddAsync(new ChallengeLog
        {
            UserId = user.UserId,
            UserName = user.Email,
            IpAddress = ipAddress,
            CreatedAt = DateTime.UtcNow
        });
        await _context.ActivityLogs.AddAsync(new ActivityLog
        {
            UserId = user.UserId,
            Action = "Login",
            EntityType = "User",
            EntityId = user.UserId,
            OccurredAt = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();

        return BuildToken(user);
    }

    public async Task<AuthResponse> AdminLoginAsync(LoginRequest request, string? ipAddress = null)
    {
        var user = await _context.Users.FirstOrDefaultAsync(u => u.Email == request.Email);
        if (user == null || user.LoginType != "Admin")
        {
            await RecordChallengeAsync(user?.UserId, request.Email, ipAddress);
            return new AuthResponse { Message = "Invalid credentials or not an admin account." };
        }

        if (!VerifyPassword(user, request.Password))
        {
            await RecordChallengeAsync(user.UserId, request.Email, ipAddress);
            return new AuthResponse { Message = "Invalid credentials or not an admin account." };
        }

        await _context.ChallengeLogs.AddAsync(new ChallengeLog
        {
            UserId = user.UserId,
            UserName = user.Email,
            IpAddress = ipAddress,
            CreatedAt = DateTime.UtcNow
        });
        await _context.ActivityLogs.AddAsync(new ActivityLog
        {
            UserId = user.UserId,
            Action = "AdminLogin",
            EntityType = "User",
            EntityId = user.UserId,
            OccurredAt = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();

        return BuildToken(user, "Admin login successful.");
    }

    private async Task RecordChallengeAsync(int? userId, string? email, string? ipAddress)
    {
        await _context.ChallengeLogs.AddAsync(new ChallengeLog
        {
            UserId = userId,
            UserName = string.IsNullOrWhiteSpace(email) ? null : email.Trim(),
            IpAddress = ipAddress,
            CreatedAt = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();
    }

    public async Task LogoutAsync(int userId)
    {
        var customer = await _context.Customers.FirstOrDefaultAsync(c => c.CustomerId == userId);
        if (customer != null) { customer.Status = false; }

        await _context.ActivityLogs.AddAsync(new ActivityLog
        {
            UserId = userId,
            Action = "Logout",
            EntityType = "User",
            EntityId = userId,
            OccurredAt = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();
    }

    // ── Account management (customer settings pages) ────────────────────

    public async Task<RegisterResponse> ChangePasswordAsync(int userId, ChangePasswordRequest request)
    {
        var user = await _context.Users.FirstOrDefaultAsync(u => u.UserId == userId);
        if (user == null)
            return new RegisterResponse { Message = "User not found." };

        if (!VerifyPassword(user, request.CurrentPassword))
            return new RegisterResponse { Message = "Current password is incorrect." };

        user.PasswordHash = _passwordHasher.HashPassword(user, request.NewPassword);
        await _context.SaveChangesAsync();

        return new RegisterResponse { Message = "Password changed successfully." };
    }

    public async Task<RegisterResponse> DeleteAccountAsync(int userId, DeleteAccountRequest request)
    {
        var user = await _context.Users.FirstOrDefaultAsync(u => u.UserId == userId);
        if (user == null)
            return new RegisterResponse { Message = "User not found." };

        // Soft delete: nearly every user→child FK is Restrict, so a hard
        // row removal is impossible without destructive cleanup. Deactivate
        // the account (login is blocked by the IsActive check) and leave the
        // audit trail intact.
        user.IsActive = false;
        await _context.ActivityLogs.AddAsync(new ActivityLog
        {
            UserId = user.UserId,
            Action = string.IsNullOrWhiteSpace(request.Reason)
                ? "AccountDeletion"
                : $"AccountDeletion: {request.Reason.Trim()}",
            EntityType = "User",
            EntityId = user.UserId,
            OccurredAt = DateTime.UtcNow
        });

        var customer = await _context.Customers.FirstOrDefaultAsync(c => c.CustomerId == userId);
        if (customer != null) customer.Status = false;

        await _context.SaveChangesAsync();

        return new RegisterResponse { Message = "Your account has been deactivated." };
    }

    /// <summary>
    /// Partial profile update from the settings pages. A null/blank field in the
    /// request means "not provided" and the stored value is left untouched:
    ///   • customer  — name splits into Customer.FirstName/LastName, phone → Customer.Phone
    ///   • admin/staff (no Customer row) — name becomes the User display name (UserName)
    ///   • everyone  — email → User.Email (duplicate-guarded), username → User.UserName
    /// </summary>
    public async Task<ProfileResponse> UpdateProfileAsync(int userId, ProfileUpdateRequest request)
    {
        var user = await _context.Users.FirstOrDefaultAsync(u => u.UserId == userId);
        if (user == null)
            return new ProfileResponse { Message = "User not found." };

        // Email — only change when a non-blank value is provided, and never
        // take an address that belongs to another account.
        if (!string.IsNullOrWhiteSpace(request.Email))
        {
            var newEmail = request.Email.Trim();
            if (newEmail != user.Email &&
                await _context.Users.AnyAsync(u => u.Email == newEmail && u.UserId != userId))
                return new ProfileResponse { Message = "Email already in use." };
            user.Email = newEmail;
        }

        var customer = await _context.Customers.FirstOrDefaultAsync(c => c.CustomerId == userId);

        if (!string.IsNullOrWhiteSpace(request.Name))
        {
            var name = request.Name.Trim();
            if (customer != null)
            {
                // Split at the first space, same rule as the frontend register flow.
                var separatorIndex = name.IndexOf(' ');
                customer.FirstName = separatorIndex > 0 ? name.Substring(0, separatorIndex) : name;
                customer.LastName = separatorIndex > 0 ? name.Substring(separatorIndex + 1).Trim() : string.Empty;
            }
            else
            {
                // Admin/staff accounts have no Customer row — the display name
                // lives on the user itself.
                user.UserName = name;
            }
        }

        // A blank phone clears it; a missing phone leaves it alone.
        if (customer != null && request.Phone is not null)
            customer.Phone = request.Phone.Trim();

        // The @handle wins over the name-derived display name when both arrive.
        if (!string.IsNullOrWhiteSpace(request.UserName))
            user.UserName = request.UserName.Trim();

        await _context.ActivityLogs.AddAsync(new ActivityLog
        {
            UserId = userId,
            Action = "ProfileUpdate",
            EntityType = "User",
            EntityId = userId,
            OccurredAt = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();

        return new ProfileResponse { Message = "Profile updated successfully." };
    }

    /// <summary>
    /// Read the caller's profile straight from the database (User + Customer rows),
    /// so a token-issuing sign-in can rebuild its session user from stored data rather
    /// than from the JWT claims. The frontend uses this right after /api/auth/login
    /// to build { id, email, name, phone, username, role }.
    /// </summary>
    public async Task<UserProfileResponse> GetProfileAsync(int userId)
    {
        var user = await _context.Users.FirstOrDefaultAsync(u => u.UserId == userId);
        if (user == null)
        {
            throw new InvalidOperationException("User not found.");
        }

        var customer = await _context.Customers.FirstOrDefaultAsync(c => c.CustomerId == userId);

        // Customers carry a display name on the Customer row; staff/admin have no
        // Customer row and fall back to the User's @handle.
        var displayName = customer != null
            ? string.Join(' ', customer.FirstName, customer.LastName).Trim()
            : user.UserName;

        var role = user.LoginType switch
        {
            "Admin" => "Admin",
            "Staff" => "Staff",
            _ => "User"
        };

        return new UserProfileResponse
        {
            UserId = user.UserId,
            Email = user.Email,
            FirstName = customer?.FirstName,
            LastName = customer?.LastName,
            Name = displayName,
            Phone = customer?.Phone,
            Username = user.UserName,
            LoginType = user.LoginType,
            Role = role
        };
    }

    // ── Registration ─────────────────────────────────────────────────────

    public async Task<RegisterResponse> RegisterAsync(RegisterRequest request)
    {
        if (await _context.Users.AnyAsync(u => u.Email == request.Email))
            return new RegisterResponse { Message = "Email already exists" };

        var newUser = new User
        {
            Email = request.Email,
            UserName = request.UserName,
            LoginType = "Email",
            CreatedAt = DateTime.UtcNow
        };
        newUser.PasswordHash = _passwordHasher.HashPassword(newUser, request.Password);

        await _context.Users.AddAsync(newUser);
        await _context.SaveChangesAsync();

        var customer = new Customer
        {
            CustomerId = newUser.UserId,
            FirstName = request.FirstName,
            LastName = request.LastName,
            Phone = request.Phone,
            Status = false,
            CreatedAt = DateTime.UtcNow
        };
        await _context.Customers.AddAsync(customer);
        await _context.SaveChangesAsync();

        var admin = await _context.Users.FirstOrDefaultAsync(u => u.LoginType == "Admin");
        if (admin != null)
        {
            var fullName = $"{request.FirstName} {request.LastName}".Trim();
            await NotifyUserAsync(admin.UserId, "CustomerRegistered",
                $"New customer registered: {(string.IsNullOrEmpty(fullName) ? request.UserName : fullName)} ({request.Email}).",
                "New customer registration");
        }

        return new RegisterResponse { Message = "Registration successful" };
    }

    public async Task<RegisterResponse> RegisterAdminAsync(RegisterAdminRequest request)
    {
        var expectedSecret = _config["AdminBootstrap:Secret"];
        if (string.IsNullOrEmpty(expectedSecret))
        {
            _logger.LogWarning("Rejected admin bootstrap registration from {Email}: AdminBootstrap:Secret is not configured.", request.Email);
            return new RegisterResponse { Message = "Invalid or missing admin secret." };
        }

        // Timing-safe comparison to avoid leaking which position matched
        if (!FixedTimeEquals(request.AdminSecret, expectedSecret))
        {
            _logger.LogWarning("Rejected admin bootstrap registration from {Email}: bad AdminSecret.", request.Email);
            return new RegisterResponse { Message = "Invalid or missing admin secret." };
        }

        if (await _context.Admins.AnyAsync())
            return new RegisterResponse { Message = "An admin account already exists. Only one admin is allowed." };

        if (await _context.Users.AnyAsync(u => u.Email == request.Email))
            return new RegisterResponse { Message = "Email already exists" };

        var adminUser = new User
        {
            Email = request.Email,
            UserName = request.UserName ?? "Admin",
            LoginType = "Admin",
            CreatedAt = DateTime.UtcNow
        };
        adminUser.PasswordHash = _passwordHasher.HashPassword(adminUser, request.Password);

        await _context.Users.AddAsync(adminUser);
        await _context.SaveChangesAsync();

        await _context.Admins.AddAsync(new Admin { AdminId = adminUser.UserId, CreatedAt = DateTime.UtcNow });
        await _context.SaveChangesAsync();

        return new RegisterResponse { Message = "Admin account created successfully" };
    }

    // ── Staff application ────────────────────────────────────────────────

    public async Task<RegisterResponse> RegisterStaffAsync(RegisterStaffRequest request)
    {
        // Block duplicate emails
        if (await _context.Users.AnyAsync(u => u.Email == request.Email))
            return new RegisterResponse { Message = "Email already in use." };

        // Also block if already has a pending application with same email
        if (await _context.StaffApplications.AnyAsync(a => a.ApplicantEmail == request.Email && a.Status == "pending"))
            return new RegisterResponse { Message = "A pending application already exists for this email." };

        // Enforce the shared application limit on self-registration too. These rows
        // have no UserId until admin approval, so the limit is keyed on email — the
        // only per-person key this flow has. Same "pending + approved" filter as the
        // customer-applicant flow so both count active applications the same way.
        int activeCount = await _context.StaffApplications
            .CountAsync(a => a.ApplicantEmail == request.Email
                          && (a.Status == "pending" || a.Status == "approved"));
        if (activeCount >= StaffApplicationLimit)
            return new RegisterResponse
            {
                Message = $"Staff application limit reached. Maximum {StaffApplicationLimit} active applications allowed."
            };

        // Hash password now — store in application until admin approves
        var tempUser = new User { Email = request.Email };
        string passwordHash = _passwordHasher.HashPassword(tempUser, request.Password);

        var application = new StaffApplication
        {
            ApplicantFullName = request.FullName,
            ApplicantEmail = request.Email,
            ApplicantPasswordHash = passwordHash,
            Status = "pending"
        };

        await _context.StaffApplications.AddAsync(application);
        await _context.SaveChangesAsync();

        // Notify admin
        var admin = await _context.Users.FirstOrDefaultAsync(u => u.LoginType == "Admin");
        if (admin != null)
        {
            await NotifyUserAsync(admin.UserId, "StaffApplication",
                $"New staff application from {request.FullName} ({request.Email}).",
                "New staff application submitted");
        }

        return new RegisterResponse { Message = "Application submitted. Pending admin approval." };
    }

    public async Task<StaffApplicationResponse> ApplyForStaffAsync(int callerUserId, StaffApplicationRequest request)
    {
        var customer = await _context.Customers.FirstOrDefaultAsync(c => c.CustomerId == callerUserId);
        if (customer == null)
            return new StaffApplicationResponse { Message = "User is not a registered customer." };

        int activeCount = await _context.StaffApplications
            .CountAsync(a => a.UserId == callerUserId
                          && (a.Status == "pending" || a.Status == "approved"));

        if (activeCount >= StaffApplicationLimit)
            return new StaffApplicationResponse
            {
                Message = $"Staff application limit reached. Maximum {StaffApplicationLimit} active applications allowed."
            };

        var application = new StaffApplication
        {
            UserId = callerUserId,
            ListingId = request.ListingId,
            Type = request.Type,
            Status = "pending"
        };
        await _context.StaffApplications.AddAsync(application);
        await _context.SaveChangesAsync();

        // Notify admin
        var admin = await _context.Users.FirstOrDefaultAsync(u => u.LoginType == "Admin");
        if (admin != null)
        {
            await NotifyUserAsync(admin.UserId, "StaffApplication",
                $"New staff application from customer ID {request.UserId} for listing ID {request.ListingId} (Type: {request.Type}).",
                "New staff application submitted");
        }

        return new StaffApplicationResponse
        {
            Message = "Staff application submitted. The admin has been notified.",
            ApplicationId = application.ApplicationId
        };
    }

    // ── Password reset ───────────────────────────────────────────────────

    public async Task<RegisterResponse> ForgotPasswordAsync(ForgotPasswordRequest request)
    {
        var user = await _context.Users.FirstOrDefaultAsync(u => u.Email == request.Email);

        // Always return the same message — don't reveal whether email exists
        if (user == null)
            return new RegisterResponse { Message = "If that email exists, a reset code has been sent." };

        // Invalidate any existing unused OTPs for this user
        var oldOtps = await _context.PasswordResetOtps
            .Where(o => o.UserId == user.UserId && !o.Used)
            .ToListAsync();
        _context.PasswordResetOtps.RemoveRange(oldOtps);

        // Generate a 6-digit OTP
        string plainCode = GenerateOtp();

        var otp = new PasswordResetOtp
        {
            UserId = user.UserId,
            OtpHash = _passwordHasher.HashPassword(user, plainCode),
            ExpiresAt = DateTime.UtcNow.AddMinutes(OtpExpiryMinutes),
            Used = false
        };
        await _context.PasswordResetOtps.AddAsync(otp);
        await _context.SaveChangesAsync();

        // Send OTP via email
        await _emailService.SendPasswordResetOtpAsync(user.Email, plainCode);

        return new RegisterResponse { Message = "If that email exists, a reset code has been sent." };
    }

    public async Task<RegisterResponse> VerifyResetCodeAsync(VerifyResetCodeRequest request)
    {
        var user = await _context.Users.FirstOrDefaultAsync(u => u.Email == request.Email);
        if (user == null)
            return new RegisterResponse { Message = "Invalid or expired code." };

        var otp = await _context.PasswordResetOtps
            .Where(o => o.UserId == user.UserId && !o.Used && o.ExpiresAt > DateTime.UtcNow)
            .OrderByDescending(o => o.ExpiresAt)
            .FirstOrDefaultAsync();

        if (otp == null)
            return new RegisterResponse { Message = "Invalid or expired code." };

        var result = _passwordHasher.VerifyHashedPassword(user, otp.OtpHash, request.Code);
        if (result == PasswordVerificationResult.Failed)
            return new RegisterResponse { Message = "Invalid or expired code." };

        return new RegisterResponse { Message = "Code verified. Proceed to reset your password." };
    }

    public async Task<RegisterResponse> ResetPasswordAsync(ResetPasswordRequest request)
    {
        var user = await _context.Users.FirstOrDefaultAsync(u => u.Email == request.Email);
        if (user == null)
            return new RegisterResponse { Message = "Invalid or expired code." };

        var otp = await _context.PasswordResetOtps
            .Where(o => o.UserId == user.UserId && !o.Used && o.ExpiresAt > DateTime.UtcNow)
            .OrderByDescending(o => o.ExpiresAt)
            .FirstOrDefaultAsync();

        if (otp == null)
            return new RegisterResponse { Message = "Invalid or expired code." };

        var result = _passwordHasher.VerifyHashedPassword(user, otp.OtpHash, request.Code);
        if (result == PasswordVerificationResult.Failed)
            return new RegisterResponse { Message = "Invalid or expired code." };

        // Set the new password and mark OTP as used
        user.PasswordHash = _passwordHasher.HashPassword(user, request.NewPassword);
        otp.Used = true;
        await _context.SaveChangesAsync();

        return new RegisterResponse { Message = "Password reset successfully. You can now log in." };
    }

    // ── Private helpers ──────────────────────────────────────────────────

    private AuthResponse Fail() =>
        new AuthResponse { Message = "Invalid email or password" };

    private bool VerifyPassword(User user, string plainPassword) =>
        _passwordHasher.VerifyHashedPassword(user, user.PasswordHash, plainPassword)
            != PasswordVerificationResult.Failed;

    private AuthResponse BuildToken(User user, string message = "Login successful.")
    {
        // Map LoginType to a JWT role claim: customers (LoginType "Email") are role "User",
        // "Staff" and "Admin" keep their role. Program.cs reads RoleClaimType = "role".
        var role = user.LoginType switch
        {
            "Admin" => "Admin",
            "Staff" => "Staff",
            _ => "User"
        };

        var claims = new List<Claim>
        {
            new Claim(JwtRegisteredClaimNames.Sub, user.UserId.ToString()),
            new Claim(JwtRegisteredClaimNames.Email, user.Email),
            new Claim("login_type", user.LoginType),
            new Claim("role", role)
        };

        var expiresAt = DateTime.UtcNow.AddHours(8);
        var credentials = new SigningCredentials(_jwtSettings.SigningKey, SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(
            issuer: _jwtSettings.Issuer,
            audience: _jwtSettings.Audience,
            claims: claims,
            expires: expiresAt,
            signingCredentials: credentials);

        return new AuthResponse
        {
            Message = message,
            Token = new JwtSecurityTokenHandler().WriteToken(token),
            ExpiresAt = expiresAt
        };
    }

    private static string GenerateOtp()
    {
        // Cryptographically random 6-digit code
        using var rng = RandomNumberGenerator.Create();
        var bytes = new byte[4];
        rng.GetBytes(bytes);
        // Read as unsigned so there's no int.MinValue overflow edge,
        // then take the low 1M values as a zero-padded 6-digit code.
        uint value = BitConverter.ToUInt32(bytes, 0) % 1_000_000;
        return value.ToString("D6");
    }

    /// <summary>Timing-safe string comparison to avoid leaking prefix-length on secret mismatches.</summary>
    private static bool FixedTimeEquals(string? a, string? b)
    {
        if (a is null || b is null) return false;
        return CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(a), Encoding.UTF8.GetBytes(b));
    }

    private async Task NotifyUserAsync(int userId, string typeName, string message, string typeDescription)
    {
        var notifType = await _context.NotificationTypes
            .FirstOrDefaultAsync(nt => nt.TypeName == typeName);

        if (notifType == null)
        {
            notifType = new NotificationType { TypeName = typeName, Description = typeDescription };
            await _context.NotificationTypes.AddAsync(notifType);
            await _context.SaveChangesAsync();
        }

        var notification = new Notification
        {
            UserId = userId,
            NotificationTypeId = notifType.NotificationTypeId,
            Message = message,
            CreatedAt = DateTime.UtcNow
        };
        await _context.Notifications.AddAsync(notification);
        await _context.SaveChangesAsync();

        var isAdmin = await _context.Users.AnyAsync(u => u.UserId == userId && u.LoginType == "Admin");
        if (isAdmin)
        {
            _broadcaster?.Publish(new AdminNotificationDto
            {
                NotificationId = notification.NotificationId,
                TypeName = notifType.TypeName,
                Description = notifType.Description,
                Message = notification.Message,
                ReadAt = notification.ReadAt,
                CreatedAt = notification.CreatedAt
            });
        }
    }
}
