using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Rentify_Project_api.Models;

/// <summary>
/// Per-customer preference stores (customer account pages). One row per user —
/// PK is the user id. All fields are nullable: null means "the customer has
/// never set this on the backend", so PUTs create-on-missing and merge known
/// keys, and GETs return null for anything unset (the frontend pages treat
/// nulls as "use defaults").
/// </summary>
[Table("UserPreferences")]
public class UserPreferences
{
    [Key]
    public int UserId { get; set; }

    // ── Activity status (PUT /api/user/activity-status) ──────────────────
    /// <summary>"on" or "off".</summary>
    [StringLength(16)]
    public string? ActivityStatus { get; set; }

    /// <summary>Custom status message, kept when status is "on".</summary>
    [StringLength(500)]
    public string? ActivityStatusMessage { get; set; }

    /// <summary>"everyone", "connections" or "nobody".</summary>
    [StringLength(16)]
    public string? ActivityStatusVisibility { get; set; }

    // ── Data permissions (PUT /api/user/data-permissions) ───────────────
    public bool? UsageAnalytics { get; set; }
    public bool? CrashReporting { get; set; }
    public bool? PersonalizedExperience { get; set; }
    public bool? MarketingEmails { get; set; }
    public bool? ThirdPartySharing { get; set; }
    public bool? LocationTracking { get; set; }
    public bool? ContactSync { get; set; }

    // ── Notification preferences (PUT /api/user/notification-preferences) ─
    public bool? PushRentalUpdates { get; set; }
    public bool? PushMessages { get; set; }
    public bool? PushOffers { get; set; }
    public bool? PushReminders { get; set; }
    public bool? PushPromotions { get; set; }
    public bool? EmailRentalUpdates { get; set; }
    public bool? EmailMessages { get; set; }
    public bool? EmailOffers { get; set; }
    public bool? EmailReminders { get; set; }
    public bool? EmailPromotions { get; set; }
    public bool? EmailWeeklyDigest { get; set; }
    public bool? SmsRentalUpdates { get; set; }
    public bool? SmsUrgentOnly { get; set; }

    /// <summary>Quiet hours — local time "HH:mm" as sent by the page.</summary>
    [StringLength(5)]
    public string? QuietHoursStart { get; set; }

    [StringLength(5)]
    public string? QuietHoursEnd { get; set; }

    // ── Privacy settings (PUT /api/user/privacy-settings) ────────────────
    /// <summary>"public", "friends" or "private".</summary>
    [StringLength(16)]
    public string? ProfileVisibility { get; set; }

    public bool? ShowRentalHistory { get; set; }
    public bool? ShowReviews { get; set; }
    public bool? ShowFavorites { get; set; }

    /// <summary>"city", "region" or "hidden".</summary>
    [StringLength(16)]
    public string? ShowLocation { get; set; }

    /// <summary>"everyone", "verified" or "none".</summary>
    [StringLength(16)]
    public string? AllowMessagesFrom { get; set; }

    public bool? PrivacyActivityStatus { get; set; }
    public bool? PrivacySearchIndexing { get; set; }
    public bool? PrivacyAnalyticsTracking { get; set; }
    public bool? PrivacyPersonalizedAds { get; set; }

    // ── Two-Factor Authentication (PUT /api/user/two-factor) ─────────────
    public bool? TwoFactorEnabled { get; set; }

    [StringLength(16)]
    public string? TwoFactorMethod { get; set; }

    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public User User { get; set; } = null!;
}
