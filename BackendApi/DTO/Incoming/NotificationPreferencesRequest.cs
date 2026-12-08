namespace Rentify_Project_api.DTO.Incoming;

/// <summary>
/// Body for PUT /api/user/notification-preferences — the customer
/// Notifications page. Thirteen channel flags plus the quiet-hours
/// window ("HH:mm" strings, e.g. "22:00" / "08:00").
/// </summary>
public class NotificationPreferencesRequest
{
    public bool PushRentalUpdates { get; set; }
    public bool PushMessages { get; set; }
    public bool PushOffers { get; set; }
    public bool PushReminders { get; set; }
    public bool PushPromotions { get; set; }
    public bool EmailRentalUpdates { get; set; }
    public bool EmailMessages { get; set; }
    public bool EmailOffers { get; set; }
    public bool EmailReminders { get; set; }
    public bool EmailPromotions { get; set; }
    public bool EmailWeeklyDigest { get; set; }
    public bool SmsRentalUpdates { get; set; }
    public bool SmsUrgentOnly { get; set; }

    public QuietHoursDto? QuietHours { get; set; }

    public class QuietHoursDto
    {
        /// <summary>"HH:mm" (24h), e.g. "22:00".</summary>
        public string? Start { get; set; }

        /// <summary>"HH:mm" (24h), e.g. "08:00".</summary>
        public string? End { get; set; }
    }
}
