namespace Rentify_Project_api.DTO.Outcoming;

/// <summary>
/// Dashboard overview stats for GET /api/admin/overview/stats
/// </summary>
public class AdminOverviewStatsDto
{
    public decimal TotalEarnings { get; set; } // in pesos
    public int ActiveRentals { get; set; }
    public int ListedItems { get; set; }
    public int PendingRequests { get; set; }
    public int RequestsPerWeek { get; set; }
    public int AvgProcessTimeHours { get; set; }
}

/// <summary>
/// Revenue by category for earnings chart
/// </summary>
public class RevenueByCategoryDto
{
    public string Category { get; set; } = string.Empty;
    public decimal Revenue { get; set; }
}

/// <summary>
/// Recent activity for dashboard
/// </summary>
public class AdminActivityDto
{
    public int Id { get; set; }
    public string Type { get; set; } = string.Empty; // booking, payment, review, listing, etc.
    public string Description { get; set; } = string.Empty;
    public DateTime Timestamp { get; set; }
}

/// <summary>
/// Earnings data for the Earnings page
/// </summary>
public class AdminEarningsDto
{
    public decimal TotalEarnings { get; set; }
    public int ActiveRentals { get; set; }
    public int CompletedRentals { get; set; }
    public int CancelledRentals { get; set; }
    public List<RevenueByCategoryDto> RevenueByCategory { get; set; } = new();
    public List<MonthlyEarningsDto> MonthlyEarnings { get; set; } = new();
}

public class MonthlyEarningsDto
{
    public string Month { get; set; } = string.Empty;
    public decimal Revenue { get; set; }
}