using Rentify_Project_api.DTO.Incoming;
using Rentify_Project_api.DTO.Outcoming;
using Rentify_Project_api.Models;

namespace Rentify_Project_api.Services;

public interface IAdminService
{
    Task<IEnumerable<StaffApplication>> GetPendingApplicationsAsync();
    Task<IEnumerable<object>> GetAllApplicationsAsync();
    Task<RegisterResponse> ReviewApplicationAsync(int applicationId, ReviewStaffApplicationRequest request);
    Task<RegisterResponse> ReissueStaffCodeForApplicationAsync(int applicationId);
    Task<RegisterResponse> ResetStaffCodeAsync(int staffId);
    Task<RegisterResponse> CreateStaffAccountAsync(CreateStaffAccountRequest request);
    Task<IEnumerable<object>> GetAllStaffAsync();
    Task<(string? Error, object? Staff)> UpdateStaffStatusAsync(int staffId, UpdateStatusRequest request);
    Task<IEnumerable<AdminNotificationDto>> GetAdminNotificationsAsync();
    Task<bool> MarkAdminNotificationReadAsync(int notificationId);
    Task<int> MarkAllAdminNotificationsReadAsync();
    Task<IEnumerable<object>> GetAllUsersAsync();
    Task<IEnumerable<AdminBookingDto>> GetAdminBookingsAsync();
    Task<IEnumerable<RefundRequestDto>> GetRefundRequestsAsync();
    Task<RefundRequestUpdateResult> UpdateRefundRequestStatusAsync(int refundId, UpdateStatusRequest request);

    // ── Customers dashboard ─────────────────────────────────────────────
    Task<IEnumerable<AdminCustomerDto>> GetAdminCustomersAsync();
    Task<AdminCustomerStatusUpdateResult> UpdateCustomerStatusAsync(int customerId, UpdateStatusRequest request);

    // ── Items (listings) dashboard ──────────────────────────────────────
    Task<IEnumerable<AdminItemDto>> GetAdminItemsAsync();
    Task<AdminItemDto> CreateAdminItemAsync(AdminItemCreateRequest request, int? approverUserId = null);
    Task<AdminItemDto?> UpdateAdminItemAsync(int id, AdminItemCreateRequest request);

    // ── Reviews dashboard ──────────────────────────────────────────────
    Task<IEnumerable<AdminReviewDto>> GetAdminReviewsAsync();
    Task<AdminReviewDto?> UpdateReviewStatusAsync(int reviewId, string status);

    // ── Overview / Analytics ─────────────────────────────────────────────
    Task<AdminOverviewStatsDto> GetOverviewStatsAsync();
    Task<IEnumerable<RevenueByCategoryDto>> GetRevenueByCategoryAsync();
    Task<IEnumerable<AdminActivityDto>> GetRecentActivityAsync(int limit = 10);
    Task<IEnumerable<MonthlyEarningsDto>> GetMonthlyEarningsAsync(int months = 6);
    Task<AdminEarningsDto> GetEarningsDataAsync();
}
