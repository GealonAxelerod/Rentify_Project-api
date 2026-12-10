using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.AspNetCore.Hosting;
using Rentify_Project_api.Controllers;
using Rentify_Project_api.Data;
using Rentify_Project_api.DTO.Incoming;
using Rentify_Project_api.DTO.Outcoming;
using Rentify_Project_api.Models;
using Rentify_Project_api.Services;
using Xunit;

namespace BackendApi.Tests;

public class RentalLifecycleTests
{
    private sealed class NoOpEmailService : IEmailService
    {
        public Task SendStaffApprovalEmailAsync(string toEmail, string fullName, string staffCode) => Task.CompletedTask;
        public Task SendPasswordResetOtpAsync(string toEmail, string otp) => Task.CompletedTask;
    }

    private sealed class DummyWebHostEnvironment : IWebHostEnvironment
    {
        public string ApplicationName { get; set; } = "Rentify";
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public string WebRootPath { get; set; } = string.Empty;
        public string EnvironmentName { get; set; } = "Development";
        public string ContentRootPath { get; set; } = string.Empty;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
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
    public async Task ListingsGetAll_MarksOngoingRentalsAsIsRented()
    {
        using var db = CreateDbContext();
        db.Users.AddRange(
            new User { UserId = 1, Email = "owner@test.com", UserName = "Owner", PasswordHash = "x", LoginType = "User" },
            new User { UserId = 2, Email = "renter@test.com", UserName = "Renter", PasswordHash = "x", LoginType = "User" });
        db.Customers.Add(new Customer { CustomerId = 2, FirstName = "Renter", LastName = "One" });
        db.Listings.AddRange(
            new Listing { ListingId = 10, OwnerUserId = 1, Title = "Active Tent", DailyRate = 200m, Status = "active" },
            new Listing { ListingId = 11, OwnerUserId = 1, Title = "Returned Bike", DailyRate = 150m, Status = "active" });
        db.Rentals.AddRange(
            new Rental { RentalId = 100, ListingId = 10, CustomerUserId = 2, Status = "active", StartDate = new DateOnly(2026, 12, 10), EndDate = new DateOnly(2026, 12, 12) },
            new Rental { RentalId = 101, ListingId = 11, CustomerUserId = 2, Status = "completed", StartDate = new DateOnly(2026, 12, 1), EndDate = new DateOnly(2026, 12, 3) });
        await db.SaveChangesAsync();

        var controller = new ListingsController(db, new DummyWebHostEnvironment());
        var result = await controller.GetAll() as OkObjectResult;
        Assert.NotNull(result);

        var rows = Assert.IsAssignableFrom<IEnumerable<ListingResponse>>(result!.Value);
        var byId = rows.ToDictionary(r => r.ListingId);
        Assert.True(byId[10].IsRented);
        Assert.False(byId[11].IsRented);
    }

    [Fact]
    public async Task StaffAcceptingSubmittedRental_RecordsReadyAndActiveProcessHistory()
    {
        using var db = CreateDbContext();
        db.Users.AddRange(
            new User { UserId = 1, Email = "owner@test.com", UserName = "Owner", PasswordHash = "x", LoginType = "User" },
            new User { UserId = 2, Email = "customer@test.com", UserName = "Cust", PasswordHash = "x", LoginType = "User" },
            new User { UserId = 3, Email = "staff@test.com", UserName = "Staff", PasswordHash = "x", LoginType = "Staff" });
        db.Customers.Add(new Customer { CustomerId = 2, FirstName = "Cust", LastName = "User" });
        db.Listings.Add(new Listing { ListingId = 10, OwnerUserId = 1, Title = "Camera", DailyRate = 500m, Status = "active" });
        db.Rentals.Add(new Rental
        {
            RentalId = 200,
            ListingId = 10,
            CustomerUserId = 2,
            Status = "submitted",
            StartDate = new DateOnly(2026, 12, 10),
            EndDate = new DateOnly(2026, 12, 12)
        });
        db.RentalStatusHistories.Add(new RentalStatusHistory
        {
            RentalId = 200,
            OldStatus = null,
            NewStatus = "submitted",
            ChangedBy = 2,
            ChangedAt = DateTime.UtcNow.AddMinutes(-5)
        });
        await db.SaveChangesAsync();

        var adminService = new AdminService(db, new PasswordHasher<User>(), new NoOpEmailService(), NullLogger<AdminService>.Instance);
        var controller = new StaffController(db, adminService);
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = CreatePrincipal(3, "Staff") }
        };

        var result = await controller.UpdateBookingStatus(200, new UpdateStatusRequest { Status = "active" });
        Assert.IsType<OkObjectResult>(result);

        var rental = await db.Rentals.FindAsync(200);
        Assert.Equal("active", rental!.Status);

        var history = await db.RentalStatusHistories
            .Where(h => h.RentalId == 200)
            .OrderBy(h => h.ChangedAt)
            .Select(h => h.NewStatus)
            .ToListAsync();

        Assert.Equal(new[] { "submitted", "under_review", "ready", "active" }, history);
    }

    [Fact]
    public async Task StaffApprovingRental_AutomaticallyMovesToActiveWithCheckpoints()
    {
        using var db = CreateDbContext();
        db.Users.AddRange(
            new User { UserId = 1, Email = "owner@test.com", UserName = "Owner", PasswordHash = "x", LoginType = "User" },
            new User { UserId = 2, Email = "customer@test.com", UserName = "Cust", PasswordHash = "x", LoginType = "User" },
            new User { UserId = 3, Email = "staff@test.com", UserName = "Staff", PasswordHash = "x", LoginType = "Staff" });
        db.Customers.Add(new Customer { CustomerId = 2, FirstName = "Cust", LastName = "User" });
        db.Listings.Add(new Listing { ListingId = 10, OwnerUserId = 1, Title = "Camera", DailyRate = 500m, Status = "active" });
        db.Rentals.Add(new Rental
        {
            RentalId = 202,
            ListingId = 10,
            CustomerUserId = 2,
            Status = "under_review",
            StartDate = new DateOnly(2026, 12, 10),
            EndDate = new DateOnly(2026, 12, 12)
        });
        db.RentalStatusHistories.AddRange(
            new RentalStatusHistory { RentalId = 202, OldStatus = null, NewStatus = "submitted", ChangedBy = 2, ChangedAt = DateTime.UtcNow.AddMinutes(-6) },
            new RentalStatusHistory { RentalId = 202, OldStatus = "submitted", NewStatus = "under_review", ChangedBy = 2, ChangedAt = DateTime.UtcNow.AddMinutes(-5) });
        await db.SaveChangesAsync();

        var adminService = new AdminService(db, new PasswordHasher<User>(), new NoOpEmailService(), NullLogger<AdminService>.Instance);
        var controller = new StaffController(db, adminService);
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = CreatePrincipal(3, "Staff") }
        };

        var result = await controller.UpdateBookingStatus(202, new UpdateStatusRequest { Status = "approved" });
        Assert.IsType<OkObjectResult>(result);

        var rental = await db.Rentals.FindAsync(202);
        Assert.Equal("active", rental!.Status);

        var history = await db.RentalStatusHistories
            .Where(h => h.RentalId == 202)
            .OrderBy(h => h.ChangedAt)
            .Select(h => h.NewStatus)
            .ToListAsync();

        Assert.Equal(new[] { "submitted", "under_review", "ready", "active" }, history);
    }

    [Fact]
    public async Task StaffRejectingRental_MovesToCancelledWithReasonAndRejectedHistory()
    {
        using var db = CreateDbContext();
        db.Users.AddRange(
            new User { UserId = 1, Email = "owner@test.com", UserName = "Owner", PasswordHash = "x", LoginType = "User" },
            new User { UserId = 2, Email = "customer@test.com", UserName = "Cust", PasswordHash = "x", LoginType = "User" },
            new User { UserId = 3, Email = "staff@test.com", UserName = "Staff", PasswordHash = "x", LoginType = "Staff" });
        db.Customers.Add(new Customer { CustomerId = 2, FirstName = "Cust", LastName = "User" });
        db.Listings.Add(new Listing { ListingId = 10, OwnerUserId = 1, Title = "Camera", DailyRate = 500m, Status = "active" });
        db.Rentals.Add(new Rental
        {
            RentalId = 201,
            ListingId = 10,
            CustomerUserId = 2,
            Status = "under_review",
            StartDate = new DateOnly(2026, 12, 10),
            EndDate = new DateOnly(2026, 12, 12)
        });
        await db.SaveChangesAsync();

        var adminService = new AdminService(db, new PasswordHasher<User>(), new NoOpEmailService(), NullLogger<AdminService>.Instance);
        var controller = new StaffController(db, adminService);
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = CreatePrincipal(3, "Staff") }
        };

        var result = await controller.UpdateBookingStatus(201, new UpdateStatusRequest
        {
            Status = "rejected",
            Reason = "Item under maintenance"
        });
        Assert.IsType<OkObjectResult>(result);

        var rental = await db.Rentals.FindAsync(201);
        Assert.Equal("cancelled", rental!.Status);

        var cancellation = await db.RentalCancellations.SingleAsync(c => c.RentalId == 201);
        Assert.Equal("Rejected by staff: Item under maintenance", cancellation.Reason);

        var history = await db.RentalStatusHistories.SingleAsync(h => h.RentalId == 201);
        Assert.Equal("rejected", history.NewStatus);
    }
}
