using System.IdentityModel.Tokens.Jwt;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Rentify_Project_api.Data;
using Rentify_Project_api.DTO.Incoming;
using Rentify_Project_api.Models;

namespace Rentify_Project_api.Controllers;

/// <summary>
/// Customer self-service settings cluster (route api/user — distinct from the
/// admin-only UsersController at api/users). Every action is scoped to the
/// JWT sub claim; preferences live in the UserPreferences table (one row per
/// user, upserted by each PUT).
/// </summary>
[Route("api/user")]
[ApiController]
[Authorize]
public class UserController : ControllerBase
{
    private readonly AppDbContext _context;

    public UserController(AppDbContext context) => _context = context;

    /// <summary>GET /api/user/preferences — load all saved preference sections for the caller.</summary>
    [HttpGet("preferences")]
    public async Task<IActionResult> GetPreferences()
    {
        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId))
            return Unauthorized();

        var prefs = await _context.UserPreferences.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == userId);
        return Ok(new
        {
            activityStatus = prefs == null ? null : new
            {
                status = prefs.ActivityStatus,
                customMessage = prefs.ActivityStatusMessage,
                visibility = prefs.ActivityStatusVisibility
            },
            dataPermissions = prefs == null ? null : new
            {
                usageAnalytics = prefs.UsageAnalytics,
                crashReporting = prefs.CrashReporting,
                personalizedExperience = prefs.PersonalizedExperience,
                marketingEmails = prefs.MarketingEmails,
                thirdPartySharing = prefs.ThirdPartySharing,
                locationTracking = prefs.LocationTracking,
                contactSync = prefs.ContactSync
            },
            notificationPreferences = prefs == null ? null : new
            {
                pushRentalUpdates = prefs.PushRentalUpdates,
                pushMessages = prefs.PushMessages,
                pushOffers = prefs.PushOffers,
                pushReminders = prefs.PushReminders,
                pushPromotions = prefs.PushPromotions,
                emailRentalUpdates = prefs.EmailRentalUpdates,
                emailMessages = prefs.EmailMessages,
                emailOffers = prefs.EmailOffers,
                emailReminders = prefs.EmailReminders,
                emailPromotions = prefs.EmailPromotions,
                emailWeeklyDigest = prefs.EmailWeeklyDigest,
                smsRentalUpdates = prefs.SmsRentalUpdates,
                smsUrgentOnly = prefs.SmsUrgentOnly,
                quietHours = new { start = prefs.QuietHoursStart, end = prefs.QuietHoursEnd }
            },
            privacySettings = prefs == null ? null : new
            {
                profileVisibility = prefs.ProfileVisibility,
                showRentalHistory = prefs.ShowRentalHistory,
                showReviews = prefs.ShowReviews,
                showFavorites = prefs.ShowFavorites,
                showLocation = prefs.ShowLocation,
                allowMessagesFrom = prefs.AllowMessagesFrom,
                activityStatus = prefs.PrivacyActivityStatus,
                searchIndexing = prefs.PrivacySearchIndexing,
                analyticsTracking = prefs.PrivacyAnalyticsTracking,
                personalizedAds = prefs.PrivacyPersonalizedAds
            },
            twoFactor = prefs == null ? null : new
            {
                enabled = prefs.TwoFactorEnabled,
                method = prefs.TwoFactorMethod
            }
        });
    }

    /// <summary>PUT /api/user/two-factor — persist two-factor auth preferences.</summary>
    [HttpPut("two-factor")]
    public async Task<IActionResult> UpdateTwoFactor([FromBody] TwoFactorRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId))
            return Unauthorized();

        var method = string.IsNullOrWhiteSpace(request.Method) ? "app" : request.Method.Trim().ToLowerInvariant();
        if (method != "app" && method != "sms")
            return BadRequest(new { error = "Two-factor method must be 'app' or 'sms'." });

        var prefs = await GetOrCreatePreferencesAsync(userId);
        prefs.TwoFactorEnabled = request.Enabled;
        prefs.TwoFactorMethod = method;
        await _context.SaveChangesAsync();

        return Ok(new { message = "Two-factor settings updated.", enabled = prefs.TwoFactorEnabled, method = prefs.TwoFactorMethod });
    }

    /// <summary>GET /api/user/login-activity — returns recent sign-in challenges &amp; activity for the caller.</summary>
    [HttpGet("login-activity")]
    public async Task<IActionResult> GetLoginActivity()
    {
        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId))
            return Unauthorized();

        var challenges = await _context.ChallengeLogs
            .AsNoTracking()
            .Where(c => c.UserId == userId)
            .OrderByDescending(c => c.CreatedAt)
            .Take(20)
            .Select(c => new
            {
                c.LogId,
                c.UserName,
                c.IpAddress,
                c.CreatedAt
            })
            .ToListAsync();

        var authEvents = await _context.ActivityLogs
            .AsNoTracking()
            .Where(a => a.UserId == userId && (a.Action == "Login" || a.Action == "Logout" || a.Action == "AdminLogin"))
            .OrderByDescending(a => a.OccurredAt)
            .Take(20)
            .Select(a => new
            {
                a.LogId,
                a.Action,
                a.OccurredAt
            })
            .ToListAsync();

        return Ok(new { challenges, authEvents });
    }

    /// <summary>GET /api/user/payment-methods — list saved payment methods for the caller.</summary>
    [HttpGet("payment-methods")]
    public async Task<IActionResult> GetPaymentMethods()
    {
        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId))
            return Unauthorized();

        var methods = await _context.PaymentMethods
            .AsNoTracking()
            .Where(pm => pm.UserId == userId)
            .OrderByDescending(pm => pm.IsDefault)
            .ThenByDescending(pm => pm.MethodId)
            .Select(pm => new
            {
                pm.MethodId,
                pm.Provider,
                pm.ExternalReference,
                pm.IsDefault
            })
            .ToListAsync();

        return Ok(new { paymentMethods = methods });
    }

    /// <summary>POST /api/user/payment-methods — save a payment method for the caller.</summary>
    [HttpPost("payment-methods")]
    public async Task<IActionResult> AddPaymentMethod([FromBody] CreatePaymentMethodRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId))
            return Unauthorized();

        if (request.IsDefault)
        {
            var existing = await _context.PaymentMethods.Where(pm => pm.UserId == userId && pm.IsDefault).ToListAsync();
            foreach (var pm in existing) pm.IsDefault = false;
        }

        var method = new PaymentMethod
        {
            UserId = userId,
            Provider = request.Provider.Trim(),
            ExternalReference = request.ExternalReference?.Trim(),
            IsDefault = request.IsDefault
        };
        _context.PaymentMethods.Add(method);
        await _context.SaveChangesAsync();

        return Created($"/api/user/payment-methods/{method.MethodId}", new
        {
            method.MethodId,
            method.Provider,
            method.ExternalReference,
            method.IsDefault
        });
    }

    /// <summary>PUT /api/user/payment-methods/{id}/default — set a saved payment method as default.</summary>
    [HttpPut("payment-methods/{id:int}/default")]
    public async Task<IActionResult> SetDefaultPaymentMethod(int id)
    {
        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId))
            return Unauthorized();

        var target = await _context.PaymentMethods.FirstOrDefaultAsync(pm => pm.MethodId == id && pm.UserId == userId);
        if (target == null) return NotFound();

        var others = await _context.PaymentMethods.Where(pm => pm.UserId == userId && pm.MethodId != id && pm.IsDefault).ToListAsync();
        foreach (var pm in others) pm.IsDefault = false;
        target.IsDefault = true;
        await _context.SaveChangesAsync();

        return NoContent();
    }

    /// <summary>DELETE /api/user/payment-methods/{id} — remove a saved payment method.</summary>
    [HttpDelete("payment-methods/{id:int}")]
    public async Task<IActionResult> DeletePaymentMethod(int id)
    {
        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId))
            return Unauthorized();

        var target = await _context.PaymentMethods.FirstOrDefaultAsync(pm => pm.MethodId == id && pm.UserId == userId);
        if (target == null) return NotFound();

        _context.PaymentMethods.Remove(target);
        await _context.SaveChangesAsync();
        return NoContent();
    }

    /// <summary>PUT /api/user/activity-status — toggle the online/offline status.</summary>
    [HttpPut("activity-status")]
    public async Task<IActionResult> UpdateActivityStatus([FromBody] ActivityStatusRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId))
            return Unauthorized();

        var prefs = await GetOrCreatePreferencesAsync(userId);
        prefs.ActivityStatus = request.Status;
        prefs.ActivityStatusMessage = request.CustomMessage;
        prefs.ActivityStatusVisibility = request.Visibility;

        await _context.SaveChangesAsync();
        return Ok(new { message = "Activity status updated." });
    }

    /// <summary>PUT /api/user/data-permissions — the seven data &amp; permission flags.</summary>
    [HttpPut("data-permissions")]
    public async Task<IActionResult> UpdateDataPermissions([FromBody] DataPermissionsRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId))
            return Unauthorized();

        var prefs = await GetOrCreatePreferencesAsync(userId);
        prefs.UsageAnalytics = request.UsageAnalytics;
        prefs.CrashReporting = request.CrashReporting;
        prefs.PersonalizedExperience = request.PersonalizedExperience;
        prefs.MarketingEmails = request.MarketingEmails;
        prefs.ThirdPartySharing = request.ThirdPartySharing;
        prefs.LocationTracking = request.LocationTracking;
        prefs.ContactSync = request.ContactSync;

        await _context.SaveChangesAsync();
        return Ok(new { message = "Data permissions updated." });
    }

    /// <summary>PUT /api/user/notification-preferences — 13 channel flags + quiet hours.</summary>
    [HttpPut("notification-preferences")]
    public async Task<IActionResult> UpdateNotificationPreferences([FromBody] NotificationPreferencesRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId))
            return Unauthorized();

        var prefs = await GetOrCreatePreferencesAsync(userId);
        prefs.PushRentalUpdates = request.PushRentalUpdates;
        prefs.PushMessages = request.PushMessages;
        prefs.PushOffers = request.PushOffers;
        prefs.PushReminders = request.PushReminders;
        prefs.PushPromotions = request.PushPromotions;
        prefs.EmailRentalUpdates = request.EmailRentalUpdates;
        prefs.EmailMessages = request.EmailMessages;
        prefs.EmailOffers = request.EmailOffers;
        prefs.EmailReminders = request.EmailReminders;
        prefs.EmailPromotions = request.EmailPromotions;
        prefs.EmailWeeklyDigest = request.EmailWeeklyDigest;
        prefs.SmsRentalUpdates = request.SmsRentalUpdates;
        prefs.SmsUrgentOnly = request.SmsUrgentOnly;
        prefs.QuietHoursStart = request.QuietHours?.Start;
        prefs.QuietHoursEnd = request.QuietHours?.End;

        await _context.SaveChangesAsync();
        return Ok(new { message = "Notification preferences updated." });
    }

    /// <summary>PUT /api/user/privacy-settings — the privacy page's ten fields.</summary>
    [HttpPut("privacy-settings")]
    public async Task<IActionResult> UpdatePrivacySettings([FromBody] PrivacySettingsRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId))
            return Unauthorized();

        var prefs = await GetOrCreatePreferencesAsync(userId);
        prefs.ProfileVisibility = request.ProfileVisibility;
        prefs.ShowRentalHistory = request.ShowRentalHistory;
        prefs.ShowReviews = request.ShowReviews;
        prefs.ShowFavorites = request.ShowFavorites;
        prefs.ShowLocation = request.ShowLocation;
        prefs.AllowMessagesFrom = request.AllowMessagesFrom;
        prefs.PrivacyActivityStatus = request.ActivityStatus;
        prefs.PrivacySearchIndexing = request.SearchIndexing;
        prefs.PrivacyAnalyticsTracking = request.AnalyticsTracking;
        prefs.PrivacyPersonalizedAds = request.PersonalizedAds;

        await _context.SaveChangesAsync();
        return Ok(new { message = "Privacy settings updated." });
    }

    /// <summary>
    /// POST /api/user/export — Download Data page. Returns a JSON blob
    /// (application/octet-stream attachment) with the selected datasets:
    /// profile, rentals, reviews, messages, activity.
    /// </summary>
    [HttpPost("export")]
    public async Task<IActionResult> Export([FromBody] ExportRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        if (!int.TryParse(User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId))
            return Unauthorized();

        var datasets = new Dictionary<string, object?>();
        foreach (var name in request.Datasets.Distinct())
            datasets[name] = await BuildDatasetAsync(userId, name);

        _context.ActivityLogs.Add(new ActivityLog
        {
            UserId = userId,
            Action = "UserExportData",
            EntityType = "User",
            EntityId = userId,
            OccurredAt = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();

        var payload = new
        {
            exportedAt = DateTime.UtcNow,
            userId,
            datasets
        };

        var json = JsonSerializer.SerializeToUtf8Bytes(payload, new JsonSerializerOptions
        {
            WriteIndented = true,
            DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull
        });
        return File(json, "application/json", $"rentify-export-{DateTime.UtcNow:yyyy-MM-dd}.json");
    }

    // ── Private helpers ──────────────────────────────────────────────────

    private async Task<UserPreferences> GetOrCreatePreferencesAsync(int userId)
    {
        var prefs = await _context.UserPreferences.FirstOrDefaultAsync(p => p.UserId == userId);
        if (prefs == null)
        {
            prefs = new UserPreferences { UserId = userId };
            _context.UserPreferences.Add(prefs);
        }
        prefs.UpdatedAt = DateTime.UtcNow;
        return prefs;
    }

    private async Task<object?> BuildDatasetAsync(int userId, string name)
    {
        switch (name)
        {
            case "profile":
                var user = await _context.Users
                    .Include(u => u.Customer)
                    .FirstOrDefaultAsync(u => u.UserId == userId);
                var prefs = await _context.UserPreferences.FirstOrDefaultAsync(p => p.UserId == userId);
                if (user == null) return null;
                return new
                {
                    user.UserId,
                    user.Email,
                    user.UserName,
                    user.LoginType,
                    user.CreatedAt,
                    customer = user.Customer == null ? null : new
                    {
                        user.Customer!.FirstName,
                        user.Customer.LastName,
                        user.Customer.Phone
                    },
                    preferences = prefs
                };

            case "rentals":
                var rentals = await _context.Rentals
                    .Include(r => r.Listing)
                    .Where(r => r.CustomerUserId == userId)
                    .OrderByDescending(r => r.CreatedAt)
                    .ToListAsync();
                return rentals.Select(r => new
                {
                    r.RentalId,
                    listingTitle = r.Listing.Title,
                    r.Channel,
                    r.StartDate,
                    r.EndDate,
                    r.Status,
                    r.TrackingNumber,
                    r.CreatedAt
                });

            case "reviews":
                var reviews = await _context.Reviews
                    .Where(rv => rv.ReviewerId == userId)
                    .OrderByDescending(rv => rv.CreatedAt)
                    .ToListAsync();
                return reviews.Select(rv => new
                {
                    rv.ReviewId,
                    rv.Rating,
                    rv.Message,
                    rv.CreatedAt
                });

            case "messages":
                var messages = await _context.Messages
                    .Where(m => m.SenderId == userId || m.RecipientId == userId)
                    .OrderByDescending(m => m.CreatedAt)
                    .ToListAsync();
                return messages.Select(m => new
                {
                    m.MessageId,
                    m.SenderId,
                    m.RecipientId,
                    m.MessageText,
                    m.CreatedAt
                });

            case "activity":
                var activity = await _context.ActivityLogs
                    .Where(al => al.UserId == userId)
                    .OrderByDescending(al => al.OccurredAt)
                    .ToListAsync();
                return activity.Select(al => new
                {
                    al.Action,
                    al.EntityType,
                    al.EntityId,
                    al.OccurredAt
                });

            default:
                return null;
        }
    }
}
