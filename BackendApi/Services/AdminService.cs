using System.Security.Cryptography;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Rentify_Project_api.Data;
using Rentify_Project_api.DTO.Incoming;
using Rentify_Project_api.DTO.Outcoming;
using Rentify_Project_api.Models;
using System.Text.Json;

namespace Rentify_Project_api.Services;

public class AdminService : IAdminService
{
    private readonly AppDbContext _context;
    private readonly IPasswordHasher<User> _passwordHasher;
    private readonly IEmailService _emailService;
    private readonly ILogger<AdminService> _logger;
    private readonly IAdminNotificationBroadcaster? _broadcaster;

    public AdminService(AppDbContext context, IPasswordHasher<User> passwordHasher, IEmailService emailService, ILogger<AdminService> logger, IAdminNotificationBroadcaster? broadcaster = null)
    {
        _context = context;
        _passwordHasher = passwordHasher;
        _emailService = emailService;
        _logger = logger;
        _broadcaster = broadcaster;
    }

    // ── Applications ────────────────────────────────────────────────────

    public async Task<IEnumerable<StaffApplication>> GetPendingApplicationsAsync()
    {
        return await _context.StaffApplications
            .Where(a => a.Status == "pending")
            .OrderByDescending(a => a.ApplicationId)
            .ToListAsync();
    }

    public async Task<IEnumerable<object>> GetAllApplicationsAsync()
    {
        return await _context.StaffApplications
            .OrderByDescending(a => a.ApplicationId)
            .Select(a => new
            {
                a.ApplicationId,
                a.ApplicantFullName,
                a.ApplicantEmail,
                a.Status,
                a.CreatedAt,
                a.ReviewedAt,
                a.UserId,
            })
            .ToListAsync<object>();
    }

    public async Task<RegisterResponse> ReviewApplicationAsync(int applicationId, ReviewStaffApplicationRequest request)
    {
        var application = await _context.StaffApplications.FindAsync(applicationId);
        if (application == null)
            return new RegisterResponse { Message = "Application not found." };

        if (application.Status != "pending")
            return new RegisterResponse { Message = $"Application has already been processed (status: {application.Status})." };

        // The frontend sends a lowercase decision; accept either case for tolerance.
        var decision = (request.Decision ?? string.Empty).Trim();
        if (decision.Equals("rejected", StringComparison.OrdinalIgnoreCase))
        {
            application.Status = "rejected";
            application.ReviewedBy = request.AdminUserId;
            application.ReviewedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();
            return new RegisterResponse { Message = "Application rejected." };
        }

        if (!decision.Equals("approved", StringComparison.OrdinalIgnoreCase))
            return new RegisterResponse { Message = "Decision must be 'approved' or 'rejected'." };

        // ── APPROVED: create User + Staff account in one tap ──────────────

        // Prevent duplicate emails
        if (await _context.Users.AnyAsync(u => u.Email == application.ApplicantEmail))
            return new RegisterResponse { Message = "A user with that email already exists." };

        // Create User account using the hashed password from registration
        var staffUser = new User
        {
            Email = application.ApplicantEmail,
            UserName = application.ApplicantFullName,
            PasswordHash = application.ApplicantPasswordHash,
            LoginType = "Staff",
            CreatedAt = DateTime.UtcNow
        };
        await _context.Users.AddAsync(staffUser);
        await _context.SaveChangesAsync();

        var staffProfile = new Staff
        {
            StaffId = staffUser.UserId,
            ApplicationId = applicationId,
            OriginalCustomerUserId = staffUser.UserId,
            StaffCodeHash = string.Empty, // no staff code required
            CreatedAt = DateTime.UtcNow
        };
        await _context.StaffMembers.AddAsync(staffProfile);

        application.Status = "approved";
        application.UserId = staffUser.UserId;
        application.ReviewedBy = request.AdminUserId;
        application.ReviewedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();

        // Notify the applicant that their account is ready
        await NotifyUserAsync(staffUser.UserId, "StaffApproved",
            $"Your staff application has been approved. You can now sign in with your email and password.",
            "Staff application approved");

        return new RegisterResponse
        {
            Message = $"Application approved. {application.ApplicantEmail} can now sign in as staff."
        };
    }

    public async Task<RegisterResponse> ReissueStaffCodeForApplicationAsync(int applicationId)
    {
        var application = await _context.StaffApplications
            .FirstOrDefaultAsync(a => a.ApplicationId == applicationId);
        if (application == null || application.UserId == null)
            return new RegisterResponse { Message = "Application not found." };

        if (application.Status != "approved")
            return new RegisterResponse { Message = "Only approved applications can have their code reissued." };

        var staff = await _context.StaffMembers
            .FirstOrDefaultAsync(s => s.StaffId == application.UserId);
        if (staff == null)
            return new RegisterResponse { Message = "Staff account for this application was not found." };

        var staffUser = await _context.Users.FindAsync(application.UserId);
        if (staffUser == null)
            return new RegisterResponse { Message = "Staff user for this application was not found." };

        // Regenerate + re-hash so the old code stops working immediately.
        string plainStaffCode = GenerateStaffCode();
        staff.StaffCodeHash = _passwordHasher.HashPassword(staffUser, plainStaffCode);
        await _context.SaveChangesAsync();

        try
        {
            await _emailService.SendStaffApprovalEmailAsync(
                application.ApplicantEmail,
                application.ApplicantFullName,
                plainStaffCode);

            return new RegisterResponse
            {
                Message = $"A new staff code was generated and emailed to {application.ApplicantEmail}. The previous code no longer works."
            };
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex,
                "Failed to re-send staff approval email to {Email}. A new code was generated (recover only from this log) = {StaffCode}.",
                application.ApplicantEmail, plainStaffCode);

            return new RegisterResponse
            {
                Message = "A new staff code was generated, but the email could not be sent. " +
                          "The previous code no longer works — the new one is logged server-side. Check the Gmail SMTP settings and try again."
            };
        }
    }

    public async Task<RegisterResponse> ResetStaffCodeAsync(int staffId)
    {
        var staff = await _context.StaffMembers
            .Include(s => s.User)
            .FirstOrDefaultAsync(s => s.StaffId == staffId);

        if (staff == null || staff.User == null)
            return new RegisterResponse { Message = "Invalid staff ID or staff account not found." };

        if (staff.User.LoginType != "Staff")
            return new RegisterResponse { Message = "This account is not a staff account." };

        // Reload the application to get the applicant's email for the reset email.
        var application = await _context.StaffApplications
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.ApplicationId == staff.ApplicationId);

        if (application == null)
            return new RegisterResponse { Message = "Staff application not found for this staff account." };

        // Generate and re-hash.
        string plainStaffCode = GenerateStaffCode();
        staff.StaffCodeHash = _passwordHasher.HashPassword(staff.User, plainStaffCode);
        await _context.SaveChangesAsync();

        try
        {
            await _emailService.SendStaffApprovalEmailAsync(
                application.ApplicantEmail,
                application.ApplicantFullName,
                plainStaffCode);

            return new RegisterResponse
            {
                Message = $"A new staff code has been reset and emailed to {application.ApplicantEmail}. The previous code no longer works."
            };
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex,
                "Failed to reset staff code email to {Email}. A new code was generated (recover only from this log) = {StaffCode}.",
                application.ApplicantEmail, plainStaffCode);

            return new RegisterResponse
            {
                Message = "A new staff code was generated, but the email could not be sent. " +
                          "The previous code no longer works — the new one is logged server-side."
            };
        }
    }

    // ── Staff account creation ──────────────────────────────────────────

    public async Task<RegisterResponse> CreateStaffAccountAsync(CreateStaffAccountRequest request)
    {
        var application = await _context.StaffApplications.FindAsync(request.ApplicationId);
        if (application == null)
            return new RegisterResponse { Message = "Application not found." };

        if (application.Status != "approved")
            return new RegisterResponse { Message = "Application must be approved before creating a staff account." };

        if (application.UserId != request.ApprovedUserId)
            return new RegisterResponse { Message = "ApprovedUserId does not match the application's applicant." };

        if (await _context.Users.AnyAsync(u => u.Email == request.StaffEmail))
            return new RegisterResponse { Message = "A user with that staff email already exists." };

        var staffUser = new User
        {
            Email = request.StaffEmail,
            UserName = $"staff_{request.ApprovedUserId}",
            LoginType = "Staff",
            CreatedAt = DateTime.UtcNow
        };
        staffUser.PasswordHash = _passwordHasher.HashPassword(staffUser, request.TemporaryPassword);

        await _context.Users.AddAsync(staffUser);
        await _context.SaveChangesAsync();

        string plainStaffCode = GenerateStaffCode();

        var staffProfile = new Staff
        {
            StaffId = staffUser.UserId,
            ApplicationId = request.ApplicationId,
            OriginalCustomerUserId = request.ApprovedUserId,
            StaffCodeHash = _passwordHasher.HashPassword(staffUser, plainStaffCode),
            CreatedAt = DateTime.UtcNow
        };
        await _context.StaffMembers.AddAsync(staffProfile);

        application.Status = "completed";
        await _context.SaveChangesAsync();

        // Notify original customer with their staff login credentials
        await NotifyUserAsync(
            request.ApprovedUserId,
            "StaffAccountCreated",
            $"Your staff account has been created. " +
            $"Login email: {request.StaffEmail} | Staff Code: {plainStaffCode} — " +
            $"use this code on the Staff login tab.",
            "Staff account ready"
        );

        return new RegisterResponse { Message = $"Staff account created. Staff UserId: {staffUser.UserId}. Code sent to customer notification." };
    }

    // ── Staff members dashboard ─────────────────────────────────────────

    public async Task<IEnumerable<object>> GetAllStaffAsync()
    {
        return await _context.StaffMembers
            .Include(s => s.User)
            .Select(s => new
            {
                staffId = s.StaffId,
                staffEmail = s.User != null ? s.User.Email : string.Empty,
                staffUserName = s.User != null ? s.User.UserName : string.Empty,
                createdAt = s.CreatedAt,
                applicationId = (int?)s.ApplicationId,
                isActive = s.User != null && s.User.IsActive,
                status = (s.User != null && s.User.IsActive) ? "active" : "inactive",
            })
            .ToListAsync<object>();
    }

    public async Task<(string? Error, object? Staff)> UpdateStaffStatusAsync(int staffId, UpdateStatusRequest request)
    {
        var status = (request.Status ?? string.Empty).Trim().ToLowerInvariant();
        if (status is not ("active" or "inactive"))
            return ("invalid_status", null);

        var staff = await _context.StaffMembers
            .Include(s => s.User)
            .FirstOrDefaultAsync(s => s.StaffId == staffId);
        if (staff == null || staff.User == null)
            return ("not_found", null);

        staff.User.IsActive = status == "active";
        await _context.SaveChangesAsync();

        await NotifyAdminAsync(
            status == "active" ? "AccountActivated" : "AccountDeactivated",
            $"Staff account {staff.User.UserName} ({staff.User.Email}) was {(status == "active" ? "reactivated" : "deactivated")}.",
            "Account status updated");

        return (null, new
        {
            staffId = staff.StaffId,
            staffEmail = staff.User.Email,
            staffUserName = staff.User.UserName,
            createdAt = staff.CreatedAt,
            applicationId = (int?)staff.ApplicationId,
            isActive = staff.User.IsActive,
            status = staff.User.IsActive ? "active" : "inactive",
        });
    }

    // ── Admin notifications ─────────────────────────────────────────────

    public async Task<IEnumerable<AdminNotificationDto>> GetAdminNotificationsAsync()
    {
        var admin = await _context.Users.FirstOrDefaultAsync(u => u.LoginType == "Admin");
        if (admin == null) return Enumerable.Empty<AdminNotificationDto>();

        return await _context.Notifications
            .Where(n => n.UserId == admin.UserId)
            .Include(n => n.NotificationType)
            .OrderByDescending(n => n.CreatedAt)
            .Select(n => new AdminNotificationDto
            {
                NotificationId = n.NotificationId,
                TypeName = n.NotificationType != null ? n.NotificationType.TypeName : "Notification",
                Description = n.NotificationType != null ? n.NotificationType.Description : null,
                Message = n.Message,
                ReadAt = n.ReadAt,
                CreatedAt = n.CreatedAt
            })
            .ToListAsync();
    }

    public async Task<bool> MarkAdminNotificationReadAsync(int notificationId)
    {
        var admin = await _context.Users.FirstOrDefaultAsync(u => u.LoginType == "Admin");
        if (admin == null) return false;

        var notification = await _context.Notifications
            .FirstOrDefaultAsync(n => n.NotificationId == notificationId && n.UserId == admin.UserId);
        if (notification == null) return false;

        if (notification.ReadAt == null)
        {
            notification.ReadAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();
        }
        return true;
    }

    public async Task<int> MarkAllAdminNotificationsReadAsync()
    {
        var admin = await _context.Users.FirstOrDefaultAsync(u => u.LoginType == "Admin");
        if (admin == null) return 0;

        var unread = await _context.Notifications
            .Where(n => n.UserId == admin.UserId && n.ReadAt == null)
            .ToListAsync();
        if (unread.Count == 0) return 0;

        var now = DateTime.UtcNow;
        foreach (var n in unread) n.ReadAt = now;
        await _context.SaveChangesAsync();
        return unread.Count;
    }

    // ── Users overview ──────────────────────────────────────────────────

    public async Task<IEnumerable<object>> GetAllUsersAsync()
    {
        return await _context.Users
            .Select(u => new
            {
                u.UserId,
                u.Email,
                u.UserName,
                u.LoginType,
                u.CreatedAt
            })
            .ToListAsync<object>();
    }

    // ── Bookings (rentals) dashboard ─────────────────────────────────────

    public async Task<IEnumerable<AdminBookingDto>> GetAdminBookingsAsync()
    {
        var rentals = await _context.Rentals
            .Include(r => r.Customer).ThenInclude(c => c!.User)
            .Include(r => r.Listing).ThenInclude(l => l!.Category)
            .Include(r => r.Payments)
            .OrderByDescending(r => r.CreatedAt)
            .ToListAsync();

        return rentals.Select(BookingMapper.Map).ToList();
    }

    // ── Refund requests ───────────────────────────────────────────────────

    public async Task<IEnumerable<RefundRequestDto>> GetRefundRequestsAsync()
    {
        var refunds = await _context.Refunds
            .Include(r => r.Payment)
            .ThenInclude(p => p.Rental)
            .ThenInclude(r => r.Customer)
            .ThenInclude(c => c.User)
            .Include(r => r.Payment)
            .ThenInclude(p => p.Rental)
            .ThenInclude(r => r.Listing)
            .ThenInclude(l => l.Category)
            .OrderByDescending(r => r.CreatedAt)
            .ToListAsync();

        return refunds.Select(RefundRequestMapper.Map).ToList();
    }

    public async Task<RefundRequestUpdateResult> UpdateRefundRequestStatusAsync(int refundId, UpdateStatusRequest request)
    {
        var newStatus = request.Status.Trim().ToLowerInvariant();

        // Mock semantics: only "approved" / "rejected" are accepted (400 otherwise).
        if (newStatus is not ("approved" or "rejected"))
            return new RefundRequestUpdateResult { Error = "invalid_status" };

        var refund = await _context.Refunds.FindAsync(refundId);
        if (refund == null)
            return new RefundRequestUpdateResult { Error = "not_found" };

        // Unset status counts as "pending" (legacy rows created before this field was normalized).
        if (!string.IsNullOrEmpty(refund.Status) && !refund.Status.Equals("pending", StringComparison.OrdinalIgnoreCase))
            return new RefundRequestUpdateResult { Error = "already_reviewed" };

        refund.Status = newStatus;
        refund.ProcessedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();

        return new RefundRequestUpdateResult { Refund = RefundRequestMapper.Map(refund) };
    }

    // ── Customers dashboard ─────────────────────────────────────────────

    /// <summary>
    /// Admin customer list for the Customers dashboard: every user that has a
    /// Customer row, projected to the frontend shape. "active"/"inactive" maps
    /// to User.IsActive (the admin toggle), NOT Customer.Status (the online flag).
    /// </summary>
    public async Task<IEnumerable<AdminCustomerDto>> GetAdminCustomersAsync()
    {
        var customers = await _context.Customers
            .Include(c => c.User)
            .OrderBy(c => c.CreatedAt)
            .ToListAsync();

        return customers
            .Where(c => c.User != null)
            .Select(c => MapAdminCustomer(c.CustomerId, c, c.User!))
            .ToList();
    }

    /// <summary>
    /// Flip a customer's account status. Accepts "active"/"inactive"
    /// (case-insensitive); updates User.IsActive and returns the updated row.
    /// </summary>
    public async Task<AdminCustomerStatusUpdateResult> UpdateCustomerStatusAsync(int customerId, UpdateStatusRequest request)
    {
        var status = (request.Status ?? string.Empty).Trim().ToLowerInvariant();
        if (status is not ("active" or "inactive"))
            return new AdminCustomerStatusUpdateResult { Error = "invalid_status" };

        var customer = await _context.Customers
            .Include(c => c.User)
            .FirstOrDefaultAsync(c => c.CustomerId == customerId);
        if (customer == null || customer.User == null)
            return new AdminCustomerStatusUpdateResult { Error = "not_found" };

        customer.User.IsActive = status == "active";
        await _context.SaveChangesAsync();

        await NotifyAdminAsync(
            status == "active" ? "AccountActivated" : "AccountDeactivated",
            $"Customer account {customer.User.Email} was {(status == "active" ? "reactivated" : "deactivated")}.",
            "Account status updated");

        return new AdminCustomerStatusUpdateResult { Customer = MapAdminCustomer(customerId, customer, customer.User) };
    }

    private static AdminCustomerDto MapAdminCustomer(int customerId, Customer customer, User user)
    {
        var name = $"{customer.FirstName} {customer.LastName}".Trim();
        return new AdminCustomerDto
        {
            Id = customerId,
            Name = string.IsNullOrEmpty(name) ? user.UserName ?? user.Email : name,
            Email = user.Email,
            Phone = customer.Phone,
            JoinedDate = customer.CreatedAt,
            Status = user.IsActive ? "active" : "inactive"
        };
    }

    // ── Items (listings) dashboard ──────────────────────────────────────

    /// <summary>
    /// Admin listings list for the Rentals page. Rows are mapped to the frontend
    /// contract: status derives from IsActive (rejected) + the latest approval
    /// decision (active), owner is the owner user's display name.
    /// </summary>
    public async Task<IEnumerable<AdminItemDto>> GetAdminItemsAsync()
    {
        var listings = await _context.Listings
            .Include(l => l.Category)
            .Include(l => l.Owner)
            .Include(l => l.Images)
            .Include(l => l.Approvals)
            .OrderByDescending(l => l.CreatedAt)
            .ToListAsync();

        var categories = await _context.Categories
            .AsNoTracking()
            .ToListAsync();

        // Latest approval decision per listing, in memory — cheap at dashboard scale.
        var latestApproval = new Dictionary<int, string>();
        foreach (var l in listings)
        {
            if (l.Approvals == null) continue;
            var newest = l.Approvals
                .Where(a => !string.IsNullOrEmpty(a.Decision))
                .OrderByDescending(a => a.ReviewedAt)
                .FirstOrDefault();
            if (newest != null)
                latestApproval[l.ListingId] = newest.Decision.ToLowerInvariant();
        }

        return listings.Select(l =>
        {
            var resolvedCat = CategoryMatcher.ResolveCategory(l, categories);
            return MapAdminItem(l, latestApproval.GetValueOrDefault(l.ListingId), resolvedCat);
        }).ToList();
    }

    /// <summary>
    /// Create a listing from the admin dashboard. The free-form owner name is
    /// matched against existing users; when no user matches, a placeholder user
    /// is created so the listing's FK always points at a real account. The new
    /// listing starts "pending" unless the admin explicitly set IsFeatured (which
    /// marks it approved-active).
    /// </summary>
    public async Task<AdminItemDto> CreateAdminItemAsync(AdminItemCreateRequest request, int? approverUserId = null)
    {
        var owner = await ResolveOwnerAsync(request.Owner);

        // The items page has no per-item status route (its Review button is
        // client-side only), so a new listing simply starts "pending". The
        // latest-approval mapping in GetAdminItemsAsync will therefore render
        // it as Pending until an approval row is added elsewhere.
        var status = request.IsFeatured == true ? "approved" : "pending";

        var categories = await _context.Categories
            .AsNoTracking()
            .ToListAsync();
        var matchedCategory = request.CategoryId.HasValue
            ? categories.FirstOrDefault(c => c.CategoryId == request.CategoryId.Value)
            : CategoryMatcher.MatchByText(request.Title, categories);

        var features = request.Features?.Where(f => !string.IsNullOrWhiteSpace(f))
            .Select(f => f.Trim()).Take(4).ToList();

        var listing = new Listing
        {
            Title = request.Title,
            OwnerUserId = owner.UserId,
            ApproveUserId = request.IsFeatured == true ? approverUserId : null,
            CategoryId = request.CategoryId ?? matchedCategory?.CategoryId,
            DailyRate = ParseDailyRate(request.Price),
            Location = string.IsNullOrWhiteSpace(request.Location) ? null : request.Location.Trim(),
            Type = string.IsNullOrWhiteSpace(request.Type) ? null : request.Type.Trim(),
            FeaturesJson = features is { Count: > 0 } ? System.Text.Json.JsonSerializer.Serialize(features) : null,
            Status = status,
            CreatedAt = DateTime.UtcNow
        };

        _context.Listings.Add(listing);
        await _context.SaveChangesAsync();

        var dto = MapAdminItem(listing, status, matchedCategory);
        return dto;
    }

    /// <summary>
    /// Update an existing listing's editable details from the staff/admin dashboard.
    /// </summary>
    public async Task<AdminItemDto?> UpdateAdminItemAsync(int id, AdminItemCreateRequest request)
    {
        var listing = await _context.Listings
            .Include(l => l.Category)
            .Include(l => l.Owner)
            .Include(l => l.Images)
            .Include(l => l.Approvals)
            .FirstOrDefaultAsync(l => l.ListingId == id);
        if (listing == null) return null;

        if (!string.IsNullOrWhiteSpace(request.Owner))
        {
            var owner = await ResolveOwnerAsync(request.Owner.Trim());
            listing.OwnerUserId = owner.UserId;
            listing.Owner = owner;
        }

        listing.Title = request.Title.Trim();

        if (!string.IsNullOrWhiteSpace(request.Price))
        {
            listing.DailyRate = ParseDailyRate(request.Price);
        }

        var categories = await _context.Categories
            .AsNoTracking()
            .ToListAsync();
        var matchedCategory = request.CategoryId.HasValue
            ? categories.FirstOrDefault(c => c.CategoryId == request.CategoryId.Value)
            : CategoryMatcher.MatchByText(listing.Title, categories);
        listing.CategoryId = request.CategoryId ?? matchedCategory?.CategoryId;
        listing.Location = string.IsNullOrWhiteSpace(request.Location) ? null : request.Location.Trim();
        listing.Type = string.IsNullOrWhiteSpace(request.Type) ? null : request.Type.Trim();
        if (request.Features != null)
        {
            var features = request.Features.Where(f => !string.IsNullOrWhiteSpace(f))
                .Select(f => f.Trim()).Take(4).ToList();
            listing.FeaturesJson = features.Count > 0 ? System.Text.Json.JsonSerializer.Serialize(features) : null;
        }

        await _context.SaveChangesAsync();

        var latestDecision = listing.Approvals?
            .Where(a => !string.IsNullOrEmpty(a.Decision))
            .OrderByDescending(a => a.ReviewedAt)
            .FirstOrDefault()?.Decision?.ToLowerInvariant();

        var dto = MapAdminItem(listing, latestDecision, matchedCategory);
        return dto;
    }

    /// <summary>
    /// Match the free-form owner name against users (display name first, then
    /// email). When nothing matches, create a placeholder user row (a random
    /// unusable password hash) so the FK is always valid.
    /// </summary>
    private async Task<User> ResolveOwnerAsync(string ownerName)
    {
        var name = ownerName.Trim();
        if (name.Length == 0) name = "Unassigned";

        var user = await _context.Users
            .FirstOrDefaultAsync(u => u.UserName == name || u.Email == name);
        if (user != null) return user;

        // Placeholder: unique email derived from the owner name + a short random suffix.
        var slug = string.Concat(name
            .Select(ch => char.IsLetterOrDigit(ch) ? ch : '_')
            .Where(ch => ch != '_'))
            .ToLowerInvariant();
        if (slug.Length == 0) slug = "owner";
        var suffix = Guid.NewGuid().ToString("N")[..6];
        var email = $"owner-{slug}-{suffix}@rentify.local";

        user = new User
        {
            Email = email,
            UserName = name,
            LoginType = "Placeholder",
            PasswordHash = "!!unusable!!",
            CreatedAt = DateTime.UtcNow
        };
        await _context.Users.AddAsync(user);
        await _context.SaveChangesAsync();
        return user;
    }

    /// <summary>Extract the numeric rate from free-form price text; 0 when unparseable.</summary>
    private static decimal ParseDailyRate(string? price)
    {
        if (string.IsNullOrWhiteSpace(price)) return 0;
        var digits = new string(price.Where(char.IsDigit).ToArray());
        return decimal.TryParse(digits, out var rate) ? rate : 0;
    }

    private static AdminItemDto MapAdminItem(Listing l, string? decision, Category? resolvedCategory = null)
    {
        // Frontend row-state contract:
        //   !isActive            -> "Rejected"
        //   isActive + isFeatured -> "Active"
        //   isActive (no feature) -> "Pending"
        // Rejected when the latest decision or the row status says so; active
        // when an approval exists; otherwise pending.
        var rejected = decision == "rejected"
            || l.Status?.Equals("rejected", StringComparison.OrdinalIgnoreCase) == true;
        var active = !rejected
            && (decision == "approved"
                || l.Status?.Equals("approved", StringComparison.OrdinalIgnoreCase) == true
                || l.Status?.Equals("active", StringComparison.OrdinalIgnoreCase) == true);

        var isActive = !rejected;
        var isFeatured = active;
        var status = rejected ? "rejected" : active ? "active" : "pending";

        var images = l.Images?
            .OrderBy(i => i.UploadedAt)
            .Select(i => new AdminItemImage { ImageUrl = i.ImageUrl })
            .ToList();

        var cat = resolvedCategory ?? l.Category;

        return new AdminItemDto
        {
            Id = l.ListingId,
            Title = l.Title ?? string.Empty,
            Owner = l.Owner?.UserName ?? l.Owner?.Email ?? "(unknown owner)",
            Price = l.DailyRate.ToString("0.##"),
            PricePeriod = $"₱{l.DailyRate.ToString("0.##")}/day",
            IsActive = isActive,
            IsFeatured = isFeatured,
            Status = status,
            Features = string.IsNullOrWhiteSpace(l.FeaturesJson)
                ? null
                : System.Text.Json.JsonSerializer.Deserialize<List<string>>(l.FeaturesJson),
            Images = images,
            ImageUrl = images?.FirstOrDefault()?.ImageUrl,
            CategoryId = cat?.CategoryId ?? l.CategoryId,
            CategoryName = cat?.CategoryName,
            Location = l.Location,
            Type = l.Type,
        };
    }

    // ── Reviews dashboard ────────────────────────────────────────────────

    /// <summary>
    /// Get all reviews for admin moderation. Includes reviewer, rental, listing details.
    /// </summary>
    public async Task<IEnumerable<AdminReviewDto>> GetAdminReviewsAsync()
    {
        var reviews = await _context.Reviews
            .Include(r => r.Reviewer)
            .Include(r => r.Rental)
                .ThenInclude(ren => ren!.Listing)
                    .ThenInclude(l => l!.Owner)
            .Include(r => r.Rental)
                .ThenInclude(ren => ren!.Customer)
                    .ThenInclude(c => c!.User)
            .Include(r => r.Photos)
            .OrderByDescending(r => r.CreatedAt)
            .ToListAsync();

        return reviews.Select(MapAdminReview).ToList();
    }

    /// <summary>
    /// Update review visibility status (published, hidden, flagged, removed).
    /// </summary>
    public async Task<AdminReviewDto?> UpdateReviewStatusAsync(int reviewId, string status)
    {
        var review = await _context.Reviews
            .Include(r => r.Reviewer)
            .Include(r => r.Rental)
                .ThenInclude(ren => ren!.Listing)
            .Include(r => r.Rental)
                .ThenInclude(ren => ren!.Customer)
                    .ThenInclude(c => c!.User)
            .FirstOrDefaultAsync(r => r.ReviewId == reviewId);

        if (review == null) return null;

        review.Status = status.ToLowerInvariant();
        await _context.SaveChangesAsync();

        return MapAdminReview(review);
    }

    private static AdminReviewDto MapAdminReview(Review r)
    {
        var reviewer = r.Reviewer;
        var reviewerName = reviewer != null
            ? $"{reviewer.UserName ?? reviewer.Email}".Trim()
            : "Unknown";

        var listing = r.Rental?.Listing;
        var itemTitle = listing?.Title
                        ?? listing?.PropertyType
                        ?? listing?.Type
                        ?? "Unknown item";

        var customer = r.Rental?.Customer;
        var customerName = customer != null
            ? $"{customer.FirstName} {customer.LastName}".Trim()
            : reviewer?.UserName ?? reviewer?.Email ?? "Unknown";

        var customerEmail = reviewer?.Email ?? string.Empty;

        // Normalize status for UI tabs: published, flagged, hidden, removed, pending
        var normalizedStatus = (r.Status ?? "pending").ToLowerInvariant();

        return new AdminReviewDto
        {
            Id = r.ReviewId,
            CustomerName = customerName,
            CustomerEmail = customerEmail,
            ItemTitle = itemTitle,
            Rating = r.Rating,
            Status = normalizedStatus,
            CreatedAt = r.CreatedAt,
            Message = r.Message,
            DetailedRatingsJson = r.DetailedRatingsJson
        };
    }

    // ── Overview / Analytics ─────────────────────────────────────────────

    /// <summary>
    /// Get dashboard overview stats for the admin overview page.
    /// </summary>
    public async Task<AdminOverviewStatsDto> GetOverviewStatsAsync()
    {
        // Total earnings from completed payments (or payments belonging to completed rentals)
        var totalEarnings = await _context.Payments
            .Where(p => p.Status == "completed"
                || (p.Status != "refunded" && p.Status != "cancelled" && p.Status != "failed"
                    && p.Rental != null && p.Rental.Status != null && p.Rental.Status.ToLower() == "completed"))
            .SumAsync(p => (decimal?)p.Amount) ?? 0m;

        // Active rentals (status = active or under_review or ready)
        var activeStatuses = new[] { "active", "under_review", "ready" };
        var activeRentals = await _context.Rentals
            .CountAsync(r => r.Status != null && activeStatuses.Contains(r.Status.ToLower()));

        // Listed items (active listings)
        var listedItems = await _context.Listings
            .CountAsync(l => l.Status != "rejected");

        // Pending requests (rentals with submitted/under_review status)
        var pendingStatuses = new[] { "submitted", "under_review", "pending" };
        var pendingRequests = await _context.Rentals
            .CountAsync(r => r.Status != null && pendingStatuses.Contains(r.Status.ToLower()));

        // Requests per week (last 4 weeks)
        var fourWeeksAgo = DateTime.UtcNow.AddDays(-28);
        var recentRentals = await _context.Rentals
            .Where(r => r.CreatedAt >= fourWeeksAgo)
            .ToListAsync();
        var requestsPerWeek = recentRentals.Count / 4;
        if (requestsPerWeek < 1 && recentRentals.Count > 0) requestsPerWeek = 1;

        // Average processing time (hours from submitted to active/completed for completed rentals)
        var completedRentals = await _context.Rentals
            .Where(r => r.Status != null && (r.Status.ToLower() == "completed" || r.Status.ToLower() == "active"))
            .Include(r => r.StatusHistory)
            .ToListAsync();

        int avgProcessTimeHours = 0;
        if (completedRentals.Count > 0)
        {
            var totalHours = 0;
            var count = 0;
            foreach (var rental in completedRentals)
            {
                var history = rental.StatusHistory?.OrderBy(h => h.ChangedAt).ToList();
                if (history != null && history.Count > 0)
                {
                    var first = history.First();
                    var last = history.Last();
                    var hours = (int)(last.ChangedAt - first.ChangedAt).TotalHours;
                    totalHours += hours;
                    count++;
                }
            }
            avgProcessTimeHours = count > 0 ? totalHours / count : 0;
        }

        return new AdminOverviewStatsDto
        {
            TotalEarnings = totalEarnings,
            ActiveRentals = activeRentals,
            ListedItems = listedItems,
            PendingRequests = pendingRequests,
            RequestsPerWeek = requestsPerWeek,
            AvgProcessTimeHours = avgProcessTimeHours
        };
    }

    /// <summary>
    /// Get revenue grouped by category for earnings chart.
    /// </summary>
    public async Task<IEnumerable<RevenueByCategoryDto>> GetRevenueByCategoryAsync()
    {
        var completedPayments = await _context.Payments
            .Where(p => p.Status == "completed"
                || (p.Status != "refunded" && p.Status != "cancelled" && p.Status != "failed"
                    && p.Rental != null && p.Rental.Status != null && p.Rental.Status.ToLower() == "completed"))
            .Include(p => p.Rental)
                .ThenInclude(r => r.Listing)
                    .ThenInclude(l => l.Category)
            .ToListAsync();

        return completedPayments
            .GroupBy(p => p.Rental?.Listing?.Category?.CategoryName ?? "Uncategorized")
            .Select(g => new RevenueByCategoryDto
            {
                Category = g.Key,
                Revenue = g.Sum(p => p.Amount)
            })
            .OrderByDescending(x => x.Revenue)
            .ToList();
    }

    /// <summary>
    /// Get recent activity for the dashboard.
    /// </summary>
    public async Task<IEnumerable<AdminActivityDto>> GetRecentActivityAsync(int limit = 10)
    {
        var activities = new List<AdminActivityDto>();

        // Recent bookings
        var recentBookings = await _context.Rentals
            .Include(r => r.Customer).ThenInclude(c => c.User)
            .Include(r => r.Listing)
            .OrderByDescending(r => r.CreatedAt)
            .Take(5)
            .ToListAsync();

        foreach (var r in recentBookings)
        {
            var customerName = r.Customer != null
                ? $"{r.Customer.FirstName} {r.Customer.LastName}".Trim()
                : "Unknown";
            activities.Add(new AdminActivityDto
            {
                Id = r.RentalId,
                Type = "booking",
                Description = $"New rental request: {r.Listing?.Title ?? "Item"} by {customerName}",
                Timestamp = r.CreatedAt
            });
        }

        // Recent payments
        var recentPayments = await _context.Payments
            .Where(p => p.Status == "completed"
                || (p.Status != "refunded" && p.Status != "cancelled" && p.Status != "failed"
                    && p.Rental != null && p.Rental.Status != null && p.Rental.Status.ToLower() == "completed"))
            .Include(p => p.Rental)
                .ThenInclude(r => r.Listing)
            .Include(p => p.Rental)
                .ThenInclude(r => r.Customer).ThenInclude(c => c.User)
            .OrderByDescending(p => p.ReviewedAt ?? p.Rental.CreatedAt)
            .Take(5)
            .ToListAsync();

        foreach (var p in recentPayments)
        {
            var rental = p.Rental;
            var customer = rental?.Customer;
            var customerName = customer != null
                ? $"{customer.FirstName} {customer.LastName}".Trim()
                : "Unknown";
            var itemTitle = rental?.Listing?.Title ?? "Item";
            activities.Add(new AdminActivityDto
            {
                Id = p.PaymentId + 10000, // offset to avoid collision
                Type = "payment",
                Description = $"Payment received: ₱{p.Amount} for {itemTitle} from {customerName}",
                Timestamp = p.ReviewedAt ?? rental?.CreatedAt ?? DateTime.UtcNow
            });
        }

        // Recent reviews
        var recentReviews = await _context.Reviews
            .Include(r => r.Rental).ThenInclude(r => r!.Listing)
            .Include(r => r.Reviewer)
            .OrderByDescending(r => r.CreatedAt)
            .Take(3)
            .ToListAsync();

        foreach (var r in recentReviews)
        {
            var reviewer = r.Reviewer;
            var itemTitle = r.Rental?.Listing?.Title ?? "Item";
            activities.Add(new AdminActivityDto
            {
                Id = r.ReviewId + 20000,
                Type = "review",
                Description = $"New review: {r.Rating}/5 stars for {itemTitle} by {reviewer?.UserName ?? "Unknown"}",
                Timestamp = r.CreatedAt
            });
        }

        return activities
            .OrderByDescending(a => a.Timestamp)
            .Take(limit)
            .ToList();
    }

    /// <summary>
    /// Get monthly earnings for the earnings page chart.
    /// </summary>
    public async Task<IEnumerable<MonthlyEarningsDto>> GetMonthlyEarningsAsync(int months = 6)
    {
        var startDate = DateTime.UtcNow.AddMonths(-months);
        var payments = await _context.Payments
            .Where(p => (p.Status == "completed"
                || (p.Status != "refunded" && p.Status != "cancelled" && p.Status != "failed"
                    && p.Rental != null && p.Rental.Status != null && p.Rental.Status.ToLower() == "completed"))
                && (p.ReviewedAt ?? p.Rental.CreatedAt) >= startDate)
            .ToListAsync();

        var result = new List<MonthlyEarningsDto>();
        for (int i = months - 1; i >= 0; i--)
        {
            var monthStart = DateTime.UtcNow.AddMonths(-i);
            var monthEnd = monthStart.AddMonths(1);
            var monthName = monthStart.ToString("MMM yyyy");
            var monthRevenue = payments
                .Where(p => {
                    var dt = p.ReviewedAt ?? p.Rental.CreatedAt;
                    return dt >= monthStart && dt < monthEnd;
                })
                .Sum(p => (int)p.Amount);
            result.Add(new MonthlyEarningsDto { Month = monthName, Revenue = monthRevenue });
        }

        return result;
    }

    /// <summary>
    /// Get full earnings data for the Earnings page.
    /// </summary>
    public async Task<AdminEarningsDto> GetEarningsDataAsync()
    {
        var stats = await GetOverviewStatsAsync();
        var revenueByCategory = await GetRevenueByCategoryAsync();
        var monthlyEarnings = await GetMonthlyEarningsAsync(6);

        var completedRentals = await _context.Rentals
            .CountAsync(r => r.Status != null && r.Status.ToLower() == "completed");
        var cancelledRentals = await _context.Rentals
            .CountAsync(r => r.Status != null && r.Status.ToLower() == "cancelled");

        return new AdminEarningsDto
        {
            TotalEarnings = stats.TotalEarnings,
            ActiveRentals = stats.ActiveRentals,
            CompletedRentals = completedRentals,
            CancelledRentals = cancelledRentals,
            RevenueByCategory = revenueByCategory.ToList(),
            MonthlyEarnings = monthlyEarnings.ToList()
        };
    }

    // ── Private helpers ─────────────────────────────────────────────────

    private static string GenerateStaffCode()
    {
        const string chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        using var rng = RandomNumberGenerator.Create();
        var bytes = new byte[8];
        rng.GetBytes(bytes);
        return new string(bytes.Select(b => chars[b % chars.Length]).ToArray());
    }

    private async Task NotifyUserAsync(int userId, string typeName, string message, string typeDescription)
    {
        var notifType = await _context.NotificationTypes
            .FirstOrDefaultAsync(nt => nt.TypeName == typeName);

        if (notifType == null)
        {
            notifType = new NotificationType { TypeName = typeName, Description = typeDescription };
            await _context.NotificationTypes.AddAsync(notifType);
            await _context.SaveChangesAsync();
        }

        var notification = new Notification
        {
            UserId = userId,
            NotificationTypeId = notifType.NotificationTypeId,
            Message = message,
            CreatedAt = DateTime.UtcNow
        };
        await _context.Notifications.AddAsync(notification);
        await _context.SaveChangesAsync();

        var isAdmin = await _context.Users.AnyAsync(u => u.UserId == userId && u.LoginType == "Admin");
        if (isAdmin)
        {
            _broadcaster?.Publish(new AdminNotificationDto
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

    private async Task NotifyAdminAsync(string typeName, string message, string typeDescription)
    {
        var admin = await _context.Users.FirstOrDefaultAsync(u => u.LoginType == "Admin");
        if (admin == null) return;
        await NotifyUserAsync(admin.UserId, typeName, message, typeDescription);
    }
}
