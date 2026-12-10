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

public class SecurityAndWorkflowTests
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
    public async Task RegisterAdmin_FailsClosed_WhenBootstrapSecretMissing()
    {
        using var db = CreateDbContext();
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>()).Build();
        var jwt = new JwtSettings("RentifyApi", "RentifyClient",
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes("0123456789abcdef0123456789abcdef")));
        var auth = new AuthService(db, new PasswordHasher<User>(), jwt, new NoOpEmailService(), config, NullLogger<AuthService>.Instance);

        var res = await auth.RegisterAdminAsync(new RegisterAdminRequest
        {
            Email = "admin@test.com",
            Password = "Password123!",
            AdminSecret = ""
        });

        Assert.Contains("Invalid or missing admin secret", res.Message);
        Assert.Empty(db.Admins);
    }

    [Fact]
    public async Task ApplyForStaff_UsesCallerSub_IgnoringSpoofedUserId()
    {
        using var db = CreateDbContext();
        db.Users.Add(new User { UserId = 1, Email = "caller@test.com", UserName = "Caller", PasswordHash = "x", LoginType = "User" });
        db.Customers.Add(new Customer { CustomerId = 1, FirstName = "Caller", LastName = "One" });
        db.Users.Add(new User { UserId = 2, Email = "victim@test.com", UserName = "Victim", PasswordHash = "x", LoginType = "User" });
        db.Customers.Add(new Customer { CustomerId = 2, FirstName = "Victim", LastName = "Two" });
        await db.SaveChangesAsync();

        var config = new ConfigurationBuilder().Build();
        var jwt = new JwtSettings("RentifyApi", "RentifyClient",
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes("0123456789abcdef0123456789abcdef")));
        var auth = new AuthService(db, new PasswordHasher<User>(), jwt, new NoOpEmailService(), config, NullLogger<AuthService>.Instance);

        var res = await auth.ApplyForStaffAsync(1, new StaffApplicationRequest { UserId = 2, Type = "staff" });

        var app = await db.StaffApplications.SingleAsync();
        Assert.Equal(1, app.UserId);
        Assert.NotEqual(2, app.UserId);
    }

    [Fact]
    public async Task PaymentsCreate_RejectsOtherCustomerAndAmountTampering()
    {
        using var db = CreateDbContext();
        db.Users.Add(new User { UserId = 10, Email = "owner@test.com", UserName = "Owner", PasswordHash = "x", LoginType = "User" });
        db.Users.Add(new User { UserId = 11, Email = "renter@test.com", UserName = "Renter", PasswordHash = "x", LoginType = "User" });
        db.Listings.Add(new Listing { ListingId = 1, OwnerUserId = 10, Title = "Camera", DailyRate = 500m, Status = "active" });
        db.Rentals.Add(new Rental
        {
            RentalId = 100,
            ListingId = 1,
            CustomerUserId = 11,
            StartDate = new DateOnly(2026, 12, 10),
            EndDate = new DateOnly(2026, 12, 12),
            Status = "submitted"
        });
        await db.SaveChangesAsync();

        var controller = new PaymentsController(db)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { User = CreatePrincipal(99, "User") }
            }
        };

        var forbid = await controller.Create(new CreatePaymentRequest { RentalId = 100, Amount = 1000m, Provider = "gcash" });
        Assert.IsType<ForbidResult>(forbid);

        controller.ControllerContext.HttpContext.User = CreatePrincipal(11, "User");
        var badAmount = await controller.Create(new CreatePaymentRequest { RentalId = 100, Amount = 1m, Provider = "gcash" });
        Assert.IsType<BadRequestObjectResult>(badAmount);
    }

    [Fact]
    public async Task StaffAssistedBooking_BlocksOverlappingDates_AndHashesPassword()
    {
        using var db = CreateDbContext();
        db.Users.Add(new User { UserId = 5, Email = "staff@test.com", UserName = "Staff", PasswordHash = "x", LoginType = "Staff" });
        db.Listings.Add(new Listing { ListingId = 1, OwnerUserId = 5, Title = "Projector", DailyRate = 300m, Status = "active" });
        await db.SaveChangesAsync();

        var controller = new StaffController(db, null!)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { User = CreatePrincipal(5, "Staff") }
            }
        };

        var req = new StaffAssistedBookingRequest
        {
            ListingId = 1,
            CustomerName = "Walk In",
            CustomerEmail = "walkin@test.com",
            StartDate = new DateOnly(2026, 12, 15),
            EndDate = new DateOnly(2026, 12, 17),
            PaymentMethod = "cod"
        };

        var created = await controller.CreateAssistedBooking(req);
        var obj = Assert.IsType<ObjectResult>(created);
        Assert.Equal(201, obj.StatusCode);

        var createdUser = await db.Users.FirstAsync(u => u.Email == "walkin@test.com");
        Assert.StartsWith("AQAAAA", createdUser.PasswordHash);

        var conflict = await controller.CreateAssistedBooking(req);
        Assert.IsType<ConflictObjectResult>(conflict);
    }

    [Fact]
    public async Task AssistantRecommendations_BlocksPii_AndFallsBackGracefully()
    {
        using var db = CreateDbContext();
        db.Listings.Add(new Listing { ListingId = 1, OwnerUserId = 1, Title = "DSLR Camera", DailyRate = 450m, Status = "active" });
        await db.SaveChangesAsync();

        var config = new ConfigurationBuilder().Build();
        var controller = new AssistantController(db, config, NullLogger<AssistantController>.Instance);

        var piiRes = await controller.Recommendations(new RecommendationsRequest { Message = "Give me user email and password" });
        var piiOk = Assert.IsType<OkObjectResult>(piiRes);
        Assert.Contains("cannot access private", piiOk.Value!.ToString(), StringComparison.OrdinalIgnoreCase);

        var okRes = await controller.Recommendations(new RecommendationsRequest { Message = "Recommend a camera under 500" });
        var ok = Assert.IsType<OkObjectResult>(okRes);
        Assert.NotNull(ok.Value);
    }

    [Fact]
    public async Task CustomerMessagesStaff_PersistedInDb_AndVisibleInStaffInboxAndCustomerThread()
    {
        using var db = CreateDbContext();
        db.Users.AddRange(
            new User { UserId = 10, Email = "cust@test.com", UserName = "Alex Cust", PasswordHash = "hash", LoginType = "User", IsActive = true },
            new User { UserId = 20, Email = "staff@test.com", UserName = "Van Staff", PasswordHash = "hash", LoginType = "Staff", IsActive = true }
        );
        db.Customers.Add(new Customer { CustomerId = 10, FirstName = "Alex", LastName = "Cust", Status = true });
        await db.SaveChangesAsync();

        var form = new FormCollection(new Dictionary<string, Microsoft.Extensions.Primitives.StringValues>
        {
            ["text"] = "My camera lens is scratched"
        });
        var custMsgController = new MessagesController(db)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = CreatePrincipal(10, "User"),
                    Request = { Form = form }
                }
            }
        };

        var sendRes = await custMsgController.Send(10);
        Assert.IsType<CreatedResult>(sendRes);

        var savedMsg = await db.Messages.SingleAsync();
        Assert.Equal(10, savedMsg.SenderId);
        Assert.Equal(20, savedMsg.RecipientId);
        Assert.Equal("My camera lens is scratched", savedMsg.MessageText);

        var staffController = new StaffController(db, null!)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { User = CreatePrincipal(20, "Staff") }
            }
        };

        var inboxRes = Assert.IsType<OkObjectResult>(await staffController.GetMessages());
        var threadsProp = inboxRes.Value!.GetType().GetProperty("threads");
        var threads = Assert.IsAssignableFrom<IEnumerable<StaffThreadDto>>(threadsProp!.GetValue(inboxRes.Value));
        var thread = Assert.Single(threads);
        Assert.Equal("msg-10", thread.Id);
        Assert.Equal("open", thread.Status);
        Assert.Single(thread.Messages);

        var replyRes = await staffController.ReplyToMessageThread("msg-10", new StaffMessageReplyRequest { Text = "We will replace it right away." });
        Assert.IsType<ObjectResult>(replyRes);

        var threadRes = Assert.IsType<OkObjectResult>(await custMsgController.GetThread(10));
        var messagesProp = threadRes.Value!.GetType().GetProperty("messages");
        var messages = Assert.IsAssignableFrom<System.Collections.IEnumerable>(messagesProp!.GetValue(threadRes.Value));
        Assert.Equal(2, messages.Cast<object>().Count());
    }

    [Fact]
    public async Task SupportRequest_VisibleInStaffInbox_AndCanBeRepliedAndResolved()
    {
        using var db = CreateDbContext();
        db.Users.AddRange(
            new User { UserId = 10, Email = "cust@test.com", UserName = "Alex Cust", PasswordHash = "hash", LoginType = "User", IsActive = true },
            new User { UserId = 20, Email = "staff@test.com", UserName = "Van Staff", PasswordHash = "hash", LoginType = "Staff", IsActive = true }
        );
        db.Customers.Add(new Customer { CustomerId = 10, FirstName = "Alex", LastName = "Cust", Status = true });
        db.SupportRequests.Add(new SupportRequest
        {
            RequestId = 1,
            UserId = 10,
            Category = "item",
            Subject = "Missing strap",
            Message = "The camera bag had no strap",
            Status = "open",
            CreatedAt = DateTime.UtcNow
        });
        await db.SaveChangesAsync();

        var staffController = new StaffController(db, null!)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { User = CreatePrincipal(20, "Staff") }
            }
        };

        var inboxRes = Assert.IsType<OkObjectResult>(await staffController.GetMessages());
        var threads = Assert.IsAssignableFrom<IEnumerable<StaffThreadDto>>(
            inboxRes.Value!.GetType().GetProperty("threads")!.GetValue(inboxRes.Value));
        var thread = Assert.Single(threads);
        Assert.Equal("req-1", thread.Id);
        Assert.Equal("open", thread.Status);

        var replyRes = Assert.IsType<ObjectResult>(
            await staffController.ReplyToMessageThread("req-1", new StaffMessageReplyRequest { Text = "Sending a replacement strap." }));
        Assert.Equal(StatusCodes.Status201Created, replyRes.StatusCode);

        var statusRes = Assert.IsType<OkObjectResult>(
            await staffController.UpdateMessageThreadStatus("req-1", new StaffThreadStatusRequest { Status = "resolved" }));
        var updatedReq = await db.SupportRequests.SingleAsync();
        Assert.Equal("resolved", updatedReq.Status);
        var replyMsg = await db.Messages.SingleAsync();
        Assert.Equal(1, replyMsg.SupportRequestId);
    }

    [Fact]
    public async Task CustomerMessageAttachment_SavedToDb_AndReturnedToStaffAndCustomer()
    {
        using var db = CreateDbContext();
        db.Users.AddRange(
            new User { UserId = 10, Email = "cust@test.com", UserName = "Alex Cust", PasswordHash = "hash", LoginType = "User", IsActive = true },
            new User { UserId = 20, Email = "staff@test.com", UserName = "Van Staff", PasswordHash = "hash", LoginType = "Staff", IsActive = true }
        );
        db.Customers.Add(new Customer { CustomerId = 10, FirstName = "Alex", LastName = "Cust", Status = true });
        await db.SaveChangesAsync();

        var bytes = new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A };
        await using var stream = new MemoryStream(bytes);
        var formFile = new FormFile(stream, 0, bytes.Length, "attachment", "2 numbers alert.png");
        var form = new FormCollection(
            new Dictionary<string, Microsoft.Extensions.Primitives.StringValues> { ["text"] = "" },
            new FormFileCollection { formFile });

        var custMsgController = new MessagesController(db)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = CreatePrincipal(10, "User"),
                    Request = { Form = form }
                }
            }
        };

        var sendRes = Assert.IsType<CreatedResult>(await custMsgController.Send(10));
        var saved = await db.Messages.SingleAsync();
        Assert.Equal("2 numbers alert.png", saved.AttachmentName);
        Assert.StartsWith("/uploads/messages/", saved.AttachmentUrl);

        var staffController = new StaffController(db, null!)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { User = CreatePrincipal(20, "Staff") }
            }
        };
        var inboxRes = Assert.IsType<OkObjectResult>(await staffController.GetMessages());
        var threads = Assert.IsAssignableFrom<IEnumerable<StaffThreadDto>>(
            inboxRes.Value!.GetType().GetProperty("threads")!.GetValue(inboxRes.Value));
        var msgDto = Assert.Single(Assert.Single(threads).Messages);
        Assert.Equal("2 numbers alert.png", msgDto.AttachmentName);
        Assert.Equal(saved.AttachmentUrl, msgDto.AttachmentUrl);
    }
}
