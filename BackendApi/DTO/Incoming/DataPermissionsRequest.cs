namespace Rentify_Project_api.DTO.Incoming;

/// <summary>
/// Body for PUT /api/user/data-permissions — the customer Data &amp;
/// Permissions page. All seven flags are sent explicitly by the page.
/// </summary>
public class DataPermissionsRequest
{
    public bool UsageAnalytics { get; set; }
    public bool CrashReporting { get; set; }
    public bool PersonalizedExperience { get; set; }
    public bool MarketingEmails { get; set; }
    public bool ThirdPartySharing { get; set; }
    public bool LocationTracking { get; set; }
    public bool ContactSync { get; set; }
}
