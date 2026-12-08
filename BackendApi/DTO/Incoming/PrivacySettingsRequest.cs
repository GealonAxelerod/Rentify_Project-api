namespace Rentify_Project_api.DTO.Incoming;

/// <summary>
/// Body for PUT /api/user/privacy-settings — the customer Privacy page.
/// JSON field names mirror the page exactly (camelCase): profileVisibility,
/// showRentalHistory, showReviews, showFavorites, showLocation,
/// allowMessagesFrom, activityStatus, searchIndexing, analyticsTracking,
/// personalizedAds.
/// </summary>
public class PrivacySettingsRequest
{
    /// <summary>public | friends | private</summary>
    public string? ProfileVisibility { get; set; }

    public bool ShowRentalHistory { get; set; }
    public bool ShowReviews { get; set; }
    public bool ShowFavorites { get; set; }

    /// <summary>city | region | hidden</summary>
    public string? ShowLocation { get; set; }

    /// <summary>everyone | verified | none</summary>
    public string? AllowMessagesFrom { get; set; }

    public bool ActivityStatus { get; set; }
    public bool SearchIndexing { get; set; }
    public bool AnalyticsTracking { get; set; }
    public bool PersonalizedAds { get; set; }
}
