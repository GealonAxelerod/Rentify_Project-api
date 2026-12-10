using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.IdentityModel.Tokens;
using Rentify_Project_api.Controllers;
using Rentify_Project_api.Data;
using Rentify_Project_api.DTO.Incoming;
using Rentify_Project_api.Models;
using Rentify_Project_api.Services;
using Xunit;

namespace BackendApi.Tests;

public class SystemAuditFixesTests
{
    private sealed class NoOpEmailService : IEmailService
    {
        public Task SendStaffApprovalEmailAsync(string toEmail, string fullName, string staffCode) => Task.CompletedTask;
        public Task SendPasswordResetOtpAsync(string toEmail, string otp) => Task.CompletedTask;
    }

    private static AppDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString("N"))
            .Options;
        return new AppDbContext(options);
    }

    private static ClaimsPrincipal CreatePrincipal(int userId, string role)
    {
        var claims = new[]
        {
            new Claim("sub", userId.ToString()),
            new Claim("role", role)
        };
        return new ClaimsPrincipal(new ClaimsIdentity(claims, "TestAuth"));
    }

    [Fact]
    public async Task AssistantRecommendations_PersistsToChatHistories_AndHistoryReturnsIt()
    {
        await using var db = CreateDbContext();
        var user = new User { UserId = 1, Email = "cust@example.com", PasswordHash = "hash", LoginType = "User", IsActive = true };
        var cat = new Category { CategoryId = 1, CategoryName = "Cameras", UserId = 1 };
        var listing = new Listing { ListingId = 10, Title = "Sony A7 IV", DailyRate = 1200, Status = "active", CategoryId = 1, OwnerUserId = 1 };
        db.Users.Add(user);
        db.Categories.Add(cat);
        db.Listings.Add(listing);
        await db.SaveChangesAsync();

        var config = new ConfigurationBuilder().AddInMemoryCollection().Build();
        var controller = new AssistantController(db, config, NullLogger<AssistantController>.Instance)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { User = CreatePrincipal(1, "User") }
            }
        };

        var res = await controller.Recommendations(new RecommendationsRequest { Message = "Sony camera" });
        Assert.IsType<OkObjectResult>(res);

        var saved = await db.ChatHistories.ToListAsync();
        Assert.Single(saved);
        Assert.Equal(1, saved[0].UserId);
        Assert.Equal("Sony camera", saved[0].UserMessage);
        Assert.Equal("10", saved[0].RecommendedItemIds);

        var histRes = await controller.GetHistory();
        Assert.IsType<OkObjectResult>(histRes);
    }

    [Fact]
    public async Task AuthLogin_RecordsChallengeLogs_ForSuccessAndFailure()
    {
        await using var db = CreateDbContext();
        var hasher = new PasswordHasher<User>();
        var user = new User { UserId = 5, Email = "test@rentify.local", LoginType = "User", IsActive = true };
        user.PasswordHash = hasher.HashPassword(user, "Secret123!");
        db.Users.Add(user);
        await db.SaveChangesAsync();

        var jwt = new JwtSettings("iss", "aud", new SymmetricSecurityKey(Encoding.UTF8.GetBytes("super-secret-key-at-least-32-bytes-long")));
        var config = new ConfigurationBuilder().AddInMemoryCollection().Build();
        var auth = new AuthService(db, hasher, jwt, new NoOpEmailService(), config, NullLogger<AuthService>.Instance);

        await auth.LoginAsync(new LoginRequest { Email = "test@rentify.local", Password = "wrong" }, "127.0.0.1");
        await auth.LoginAsync(new LoginRequest { Email = "test@rentify.local", Password = "Secret123!" }, "127.0.0.2");

        var logs = await db.ChallengeLogs.OrderBy(c => c.CreatedAt).ToListAsync();
        Assert.Equal(2, logs.Count);
        Assert.Equal("127.0.0.1", logs[0].IpAddress);
        Assert.Equal("127.0.0.2", logs[1].IpAddress);
    }

    [Fact]
    public async Task UserPreferences_AndTwoFactor_AndPaymentMethods_PersistAndLoad()
    {
        await using var db = CreateDbContext();
        db.Users.Add(new User { UserId = 7, Email = "prefs@rentify.local", PasswordHash = "h", LoginType = "User", IsActive = true });
        await db.SaveChangesAsync();

        var controller = new UserController(db)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { User = CreatePrincipal(7, "User") }
            }
        };

        await controller.UpdateTwoFactor(new TwoFactorRequest { Enabled = true, Method = "sms" });
        await controller.AddPaymentMethod(new CreatePaymentMethodRequest { Provider = "GCash", ExternalReference = "0917***1234", IsDefault = true });

        var prefs = await db.UserPreferences.FirstOrDefaultAsync(p => p.UserId == 7);
        Assert.NotNull(prefs);
        Assert.True(prefs!.TwoFactorEnabled);
        Assert.Equal("sms", prefs.TwoFactorMethod);

        var methods = await db.PaymentMethods.Where(pm => pm.UserId == 7).ToListAsync();
        Assert.Single(methods);
        Assert.Equal("GCash", methods[0].Provider);
    }

    [Fact]
    public async Task NotificationsController_GetMine_MarkAllRead_AndClearAll_Work()
    {
        await using var db = CreateDbContext();
        db.Users.Add(new User { UserId = 3, Email = "n@rentify.local", PasswordHash = "h", LoginType = "User", IsActive = true });
        db.NotificationTypes.Add(new NotificationType { NotificationTypeId = 1, TypeName = "Message", Description = "Msg" });
        db.Notifications.Add(new Notification { NotificationId = 1, UserId = 3, NotificationTypeId = 1, Message = "Hello", CreatedAt = DateTime.UtcNow });
        await db.SaveChangesAsync();

        var controller = new NotificationsController(db)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { User = CreatePrincipal(3, "User") }
            }
        };

        var mine = await controller.GetMine();
        Assert.IsType<OkObjectResult>(mine);

        await controller.MarkAllRead();
        Assert.NotNull((await db.Notifications.FindAsync(1))!.ReadAt);

        await controller.ClearAll();
        Assert.Empty(await db.Notifications.ToListAsync());
    }
}
