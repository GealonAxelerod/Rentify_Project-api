using Microsoft.EntityFrameworkCore;
using Rentify_Project_api.Data;
using Rentify_Project_api.DTO.Outcoming;
using Rentify_Project_api.Models;

namespace Rentify_Project_api.Services;

public static class AdminNotificationHelper
{
    public static async Task NotifyAdminAsync(
        AppDbContext context,
        IAdminNotificationBroadcaster? broadcaster,
        string typeName,
        string message,
        string typeDescription)
    {
        var admin = await context.Users.FirstOrDefaultAsync(u => u.LoginType == "Admin");
        if (admin == null) return;

        var notifType = await context.NotificationTypes
            .FirstOrDefaultAsync(nt => nt.TypeName == typeName);
        if (notifType == null)
        {
            notifType = new NotificationType { TypeName = typeName, Description = typeDescription };
            context.NotificationTypes.Add(notifType);
            await context.SaveChangesAsync();
        }

        var notification = new Notification
        {
            UserId = admin.UserId,
            NotificationTypeId = notifType.NotificationTypeId,
            Message = message,
            CreatedAt = DateTime.UtcNow
        };
        context.Notifications.Add(notification);
        await context.SaveChangesAsync();

        broadcaster?.Publish(new AdminNotificationDto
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
