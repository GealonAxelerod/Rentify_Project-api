using Microsoft.EntityFrameworkCore;
using Rentify_Project_api.Data;
using Rentify_Project_api.Models;

namespace Rentify_Project_api.Services;

/// <summary>
/// Shared state-transition helper used by both RentalsController and StaffController
/// so status updates, automatic Ready -> Active process history, and staff rejections
/// behave identically across admin and staff endpoints.
/// </summary>
public static class RentalStatusTransitionHelper
{
    public static readonly HashSet<string> AllowedInputStatuses = new(StringComparer.OrdinalIgnoreCase)
    {
        "submitted", "under_review", "approved", "ready", "active", "completed", "cancelled", "rejected"
    };

    public static async Task<(bool Ok, string? Error)> ApplyTransitionAsync(
        AppDbContext context,
        Rental rental,
        string requestedStatus,
        int? changedByUserId,
        string? reason = null)
    {
        var normalized = (requestedStatus ?? string.Empty).Trim().ToLowerInvariant();
        if (!AllowedInputStatuses.Contains(normalized))
        {
            return (false, $"Invalid status '{requestedStatus}'. Allowed: submitted, under_review, ready, active, completed, cancelled, rejected.");
        }

        var oldStatus = string.IsNullOrWhiteSpace(rental.Status) ? "submitted" : rental.Status;
        var now = DateTime.UtcNow;
        var isRejected = normalized == "rejected";
        var isApprovedOrReady = normalized == "approved" || normalized == "ready";
        var targetStatus = isRejected ? "cancelled" : (isApprovedOrReady ? "active" : normalized);

        rental.Status = targetStatus;

        if (targetStatus == "completed")
        {
            var pendingPayments = await context.Payments
                .Where(p => p.RentalId == rental.RentalId && p.Status == "pending")
                .ToListAsync();
            foreach (var payment in pendingPayments)
            {
                payment.Status = "completed";
                payment.ReviewedAt ??= now;
            }
        }

        if (isRejected)
        {
            var rejectionReason = string.IsNullOrWhiteSpace(reason)
                ? "Rejected by staff"
                : $"Rejected by staff: {reason.Trim()}";

            context.RentalCancellations.Add(new RentalCancellation
            {
                RentalId = rental.RentalId,
                CancelledByUserId = changedByUserId ?? rental.CustomerUserId,
                Reason = rejectionReason,
                CancelledAt = now
            });

            context.RentalStatusHistories.Add(new RentalStatusHistory
            {
                RentalId = rental.RentalId,
                OldStatus = oldStatus,
                NewStatus = "rejected",
                ChangedBy = changedByUserId,
                ChangedAt = now
            });
        }
        else if (targetStatus == "active" &&
                 (oldStatus.Equals("submitted", StringComparison.OrdinalIgnoreCase)
                  || oldStatus.Equals("Pending", StringComparison.OrdinalIgnoreCase)
                  || oldStatus.Equals("under_review", StringComparison.OrdinalIgnoreCase)))
        {
            // When staff accepts a pending/under-review request, automatically record
            // the Ready and Active process history steps.
            var cursor = oldStatus;
            var offsetMs = 0;

            if (cursor.Equals("submitted", StringComparison.OrdinalIgnoreCase)
                || cursor.Equals("Pending", StringComparison.OrdinalIgnoreCase))
            {
                context.RentalStatusHistories.Add(new RentalStatusHistory
                {
                    RentalId = rental.RentalId,
                    OldStatus = cursor,
                    NewStatus = "under_review",
                    ChangedBy = changedByUserId,
                    ChangedAt = now.AddMilliseconds(offsetMs++)
                });
                cursor = "under_review";
            }

            context.RentalStatusHistories.Add(new RentalStatusHistory
            {
                RentalId = rental.RentalId,
                OldStatus = cursor,
                NewStatus = "ready",
                ChangedBy = changedByUserId,
                ChangedAt = now.AddMilliseconds(offsetMs++)
            });

            context.RentalStatusHistories.Add(new RentalStatusHistory
            {
                RentalId = rental.RentalId,
                OldStatus = "ready",
                NewStatus = "active",
                ChangedBy = changedByUserId,
                ChangedAt = now.AddMilliseconds(offsetMs)
            });
        }
        else
        {
            if (targetStatus == "cancelled")
            {
                var hasCancellation = await context.RentalCancellations
                    .AnyAsync(c => c.RentalId == rental.RentalId);
                if (!hasCancellation)
                {
                    context.RentalCancellations.Add(new RentalCancellation
                    {
                        RentalId = rental.RentalId,
                        CancelledByUserId = changedByUserId ?? rental.CustomerUserId,
                        Reason = string.IsNullOrWhiteSpace(reason) ? "Cancelled by staff" : reason.Trim(),
                        CancelledAt = now
                    });
                }
            }

            context.RentalStatusHistories.Add(new RentalStatusHistory
            {
                RentalId = rental.RentalId,
                OldStatus = oldStatus,
                NewStatus = targetStatus,
                ChangedBy = changedByUserId,
                ChangedAt = now
            });
        }

        context.ActivityLogs.Add(new ActivityLog
        {
            UserId = changedByUserId,
            Action = isRejected ? "RentalRejected" : $"RentalStatusChanged:{targetStatus}",
            EntityType = "Rental",
            EntityId = rental.RentalId,
            OccurredAt = now
        });

        var notifTypeName = isRejected ? "BookingRejected" : "BookingStatus";
        var notifTypeDesc = isRejected ? "Rental request rejected" : "Rental status updated";
        var notifType = await context.NotificationTypes.FirstOrDefaultAsync(nt => nt.TypeName == notifTypeName);
        if (notifType == null)
        {
            notifType = new NotificationType { TypeName = notifTypeName, Description = notifTypeDesc };
            context.NotificationTypes.Add(notifType);
            await context.SaveChangesAsync();
        }

        var notifMessage = isRejected
            ? (string.IsNullOrWhiteSpace(reason)
                ? $"Your rental #{rental.RentalId} was rejected by staff. You may request a refund or leave a review in My Rentals."
                : $"Your rental #{rental.RentalId} was rejected by staff: {reason.Trim()}. You may request a refund or leave a review in My Rentals.")
            : $"Your rental #{rental.RentalId} status was updated from '{oldStatus}' to '{targetStatus}'.";

        context.Notifications.Add(new Notification
        {
            UserId = rental.CustomerUserId,
            NotificationTypeId = notifType.NotificationTypeId,
            Message = notifMessage,
            CreatedAt = now
        });

        return (true, null);
    }

    /// <summary>
    /// Automatically transitions any <c>active</c> rental whose <see cref="Rental.EndDate"/>
    /// has been reached (<c>EndDate &lt;= today</c>) to <c>completed</c>, recording status history
    /// and customer notification.
    /// </summary>
    public static async Task<int> CompleteExpiredRentalsAsync(
        AppDbContext context,
        DateOnly? asOfDate = null,
        CancellationToken cancellationToken = default)
    {
        var today = asOfDate ?? DateOnly.FromDateTime(DateTime.Now);

        var expiredRentals = await context.Rentals
            .Where(r => r.Status != null
                && r.Status.ToLower() == "active"
                && r.EndDate <= today)
            .ToListAsync(cancellationToken);

        if (expiredRentals.Count == 0)
            return 0;

        foreach (var rental in expiredRentals)
        {
            await ApplyTransitionAsync(context, rental, "completed", changedByUserId: null);
        }

        await context.SaveChangesAsync(cancellationToken);
        return expiredRentals.Count;
    }
}
