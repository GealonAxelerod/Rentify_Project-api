using Microsoft.EntityFrameworkCore;
using Rentify_Project_api.Models;

namespace Rentify_Project_api.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    // ─── Identity & roles ─────────────────────────────────────────────────
    public DbSet<User> Users => Set<User>();
    public DbSet<Admin> Admins => Set<Admin>();
    public DbSet<Staff> StaffMembers => Set<Staff>();

    // ─── Catalog & listings ──────────────────────────────────────────────
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Listing> Listings => Set<Listing>();
    public DbSet<ListingImage> ListingImages => Set<ListingImage>();

    // ─── Customers & rentals ─────────────────────────────────────────────
    public DbSet<Customer> Customers => Set<Customer>();
    public DbSet<Rental> Rentals => Set<Rental>();
    public DbSet<RentalStatusHistory> RentalStatusHistories => Set<RentalStatusHistory>();
    public DbSet<RentalCancellation> RentalCancellations => Set<RentalCancellation>();
    public DbSet<Review> Reviews => Set<Review>();
    public DbSet<ReviewPhoto> ReviewPhotos => Set<ReviewPhoto>();

    // ─── Money ───────────────────────────────────────────────────────────
    public DbSet<Payment> Payments => Set<Payment>();
    public DbSet<PaymentMethod> PaymentMethods => Set<PaymentMethod>();
    public DbSet<Refund> Refunds => Set<Refund>();

    // ─── Staff ───────────────────────────────────────────────────────────
    public DbSet<StaffApplication> StaffApplications => Set<StaffApplication>();
    public DbSet<StaffAssignment> StaffAssignments => Set<StaffAssignment>();
    public DbSet<ListingApproval> ListingApprovals => Set<ListingApproval>();

    // ─── Communication ───────────────────────────────────────────────────
    public DbSet<Message> Messages => Set<Message>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<NotificationType> NotificationTypes => Set<NotificationType>();
    public DbSet<SupportRequest> SupportRequests => Set<SupportRequest>();

    // ─── Logs & security ─────────────────────────────────────────────────
    public DbSet<ActivityLog> ActivityLogs => Set<ActivityLog>();
    public DbSet<ChatHistory> ChatHistories => Set<ChatHistory>();
    public DbSet<ChallengeLog> ChallengeLogs => Set<ChallengeLog>();
    public DbSet<PasswordResetOtp> PasswordResetOtps => Set<PasswordResetOtp>();
    public DbSet<UserPreferences> UserPreferences => Set<UserPreferences>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        #region User
        modelBuilder.Entity<User>(entity =>
        {
            entity.HasKey(u => u.UserId);
            entity.Property(u => u.Email).IsRequired().HasMaxLength(255);
            entity.Property(u => u.UserName).HasMaxLength(255);
            entity.Property(u => u.PasswordHash).IsRequired().HasMaxLength(255);
            entity.Property(u => u.LoginType).IsRequired().HasMaxLength(255);
            entity.HasIndex(u => u.Email).IsUnique();
        });
        #endregion

        #region Admin
        modelBuilder.Entity<Admin>(entity =>
        {
            // AdminId is both PK and FK to Users — one-to-one identity pattern (mirrors Customer)
            entity.HasKey(a => a.AdminId);
            entity.HasOne(a => a.User)
                  .WithOne(u => u.Admin)
                  .HasForeignKey<Admin>(a => a.AdminId)
                  .OnDelete(DeleteBehavior.Restrict);
        });
        #endregion

        #region Staff
        modelBuilder.Entity<Staff>(entity =>
        {
            entity.HasKey(s => s.StaffId);
            entity.HasOne(s => s.User)
                  .WithOne(u => u.Staff)
                  .HasForeignKey<Staff>(s => s.StaffId)
                  .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(s => s.Application)
                  .WithMany()
                  .HasForeignKey(s => s.ApplicationId)
                  .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(s => s.OriginalCustomer)
                  .WithMany()
                  .HasForeignKey(s => s.OriginalCustomerUserId)
                  .OnDelete(DeleteBehavior.Restrict);
        });
        #endregion

        #region Category
        modelBuilder.Entity<Category>(entity =>
        {
            entity.HasKey(c => c.CategoryId);
            entity.Property(c => c.CategoryName).HasMaxLength(255);
            entity.Property(c => c.Description).HasMaxLength(255);
            entity.HasOne(c => c.User)
                  .WithMany(u => u.Categories)
                  .HasForeignKey(c => c.UserId)
                  .OnDelete(DeleteBehavior.Restrict); // Keep categories when user is removed
        });
        #endregion

        #region Customer
        modelBuilder.Entity<Customer>(entity =>
        {
            // customer_id is both PK and FK to user — one-to-one identity pattern
            entity.HasKey(c => c.CustomerId);
            entity.Property(c => c.FirstName).IsRequired().HasMaxLength(255);
            entity.Property(c => c.LastName).IsRequired().HasMaxLength(255);
            entity.Property(c => c.Phone).HasMaxLength(255);
            entity.Property(c => c.Status).HasDefaultValue(false);
            entity.HasOne(c => c.User)
                  .WithOne(u => u.Customer)
                  .HasForeignKey<Customer>(c => c.CustomerId)
                  .OnDelete(DeleteBehavior.Restrict);
        });
        #endregion

        #region Listing
        modelBuilder.Entity<Listing>(entity =>
        {
            entity.HasKey(l => l.ListingId);
            entity.Property(l => l.PropertyType).HasMaxLength(255);
            entity.Property(l => l.DailyRate).HasColumnType("decimal(11,2)");
            entity.Property(l => l.Type).HasMaxLength(255);
            entity.Property(l => l.Status).HasMaxLength(255);
            entity.ToTable(t => t.HasCheckConstraint("CK_Listing_DailyRateNonNegative", "DailyRate >= 0")); // daily_rate must be non-negative
            entity.HasOne(l => l.Category)
                  .WithMany(c => c.Listings)
                  .HasForeignKey(l => l.CategoryId);
            entity.HasOne(l => l.Owner)
                  .WithMany(u => u.OwnedListings)
                  .HasForeignKey(l => l.OwnerUserId)
                  .OnDelete(DeleteBehavior.Restrict); // Keep listing reference when user is removed
            entity.HasOne(l => l.Approver)
                  .WithMany(u => u.ApprovedListings)
                  .HasForeignKey(l => l.ApproveUserId)
                  .OnDelete(DeleteBehavior.Restrict);
        });
        #endregion

        #region ListingImage
        modelBuilder.Entity<ListingImage>(entity =>
        {
            entity.HasKey(li => li.ImageId);
            entity.Property(li => li.ImageUrl).IsRequired().HasMaxLength(255);
            entity.HasOne(li => li.Listing)
                  .WithMany(l => l.Images)
                  .HasForeignKey(li => li.ListingId);
        });
        #endregion

        #region Message
        modelBuilder.Entity<Message>(entity =>
        {
            entity.HasKey(m => m.MessageId);
            entity.Property(m => m.MessageText).IsRequired();
            entity.Property(m => m.AttachmentUrl).HasMaxLength(500);
            entity.Property(m => m.AttachmentName).HasMaxLength(255);
            entity.HasOne(m => m.Sender)
                  .WithMany(u => u.SentMessages)
                  .HasForeignKey(m => m.SenderId);
            entity.HasOne(m => m.Recipient)
                  .WithMany(u => u.ReceivedMessages)
                  .HasForeignKey(m => m.RecipientId)
                  .OnDelete(DeleteBehavior.Restrict); // Sender→Message already cascades; recipient path must be Restrict
            entity.HasOne(m => m.SupportRequest)
                  .WithMany()
                  .HasForeignKey(m => m.SupportRequestId)
                  .OnDelete(DeleteBehavior.Restrict)
                  .IsRequired(false);
        });
        #endregion

        #region Rental
        modelBuilder.Entity<Rental>(entity =>
        {
            entity.HasKey(r => r.RentalId);
            entity.Property(r => r.Channel).HasMaxLength(255);
            entity.Property(r => r.Status).HasMaxLength(255);
            entity.HasOne(r => r.Listing)
                  .WithMany(l => l.Rentals)
                  .HasForeignKey(r => r.ListingId);
            entity.HasOne(r => r.Customer)
                  .WithMany(c => c.Rentals)
                  .HasForeignKey(r => r.CustomerUserId)
                  .OnDelete(DeleteBehavior.Restrict); // Listing already cascades to Rental; second path must be Restrict
            entity.ToTable(t => t.HasCheckConstraint("CK_Rental_Dates", "EndDate > StartDate")); // end_date must be after start_date
        });
        #endregion

        #region RentalStatusHistory
        modelBuilder.Entity<RentalStatusHistory>(entity =>
        {
            entity.HasKey(h => h.HistoryId);
            entity.Property(h => h.OldStatus).HasMaxLength(255);
            entity.Property(h => h.NewStatus).HasMaxLength(255);
            entity.HasOne(h => h.Rental)
                  .WithMany(r => r.StatusHistory)
                  .HasForeignKey(h => h.RentalId);
            entity.HasOne(h => h.ChangedByUser)
                  .WithMany(u => u.StatusHistory)
                  .HasForeignKey(h => h.ChangedBy);
        });
        #endregion

        #region RentalCancellation
        modelBuilder.Entity<RentalCancellation>(entity =>
        {
            entity.HasKey(rc => rc.CancelId);
            entity.Property(rc => rc.Reason).HasMaxLength(255);
            entity.HasOne(rc => rc.Rental)
                  .WithMany(r => r.Cancellations)
                  .HasForeignKey(rc => rc.RentalId);
            entity.HasOne(rc => rc.CancelledByUser)
                  .WithMany(u => u.RentalCancellations)
                  .HasForeignKey(rc => rc.CancelledByUserId)
                  .OnDelete(DeleteBehavior.Restrict); // Rental already cascades to cancellation; second path must be Restrict
        });
        #endregion

        #region Payment
        modelBuilder.Entity<Payment>(entity =>
        {
            entity.HasKey(p => p.PaymentId);
            entity.Property(p => p.Amount).HasColumnType("decimal(12,3)");
            entity.Property(p => p.Status).HasMaxLength(255);
            entity.Property(p => p.Provider).HasMaxLength(255);
            entity.HasOne(p => p.Rental)
                  .WithMany(r => r.Payments)
                  .HasForeignKey(p => p.RentalId);
            entity.ToTable(t => t.HasCheckConstraint("CK_Payment_AmountPositive", "Amount > 0")); // amount must be positive
        });
        #endregion

        #region Refund
        modelBuilder.Entity<Refund>(entity =>
        {
            entity.HasKey(rf => rf.RefundId);
            entity.Property(rf => rf.Amount).HasColumnType("decimal(12,3)"); // match Payment.Amount
            entity.Property(rf => rf.Reason).HasMaxLength(255);
            entity.Property(rf => rf.Status).HasMaxLength(255);
            entity.HasOne(rf => rf.Payment)
                  .WithMany(p => p.Refunds)
                  .HasForeignKey(rf => rf.PaymentId);
        });
        #endregion

        #region Review
        modelBuilder.Entity<Review>(entity =>
        {
            entity.HasKey(rv => rv.ReviewId);
            entity.Property(rv => rv.Status).HasMaxLength(255);
            entity.HasOne(rv => rv.Reviewer)
                  .WithMany(u => u.Reviews)
                  .HasForeignKey(rv => rv.ReviewerId)
                  .OnDelete(DeleteBehavior.Restrict); // Keep review history when user is removed
            entity.HasOne(rv => rv.RentalPayment)
                  .WithMany()
                  .HasForeignKey(rv => rv.RentalPaymentId)
                  .OnDelete(DeleteBehavior.Restrict); // Review history must survive payment removal
            // Customer path (GET/POST /api/rentals/reviews): one review per rental,
            // optional message capped at the frontend's 500-char limit.
            entity.Property(rv => rv.Message).HasMaxLength(500);
            entity.HasOne(rv => rv.Rental)
                  .WithMany()
                  .HasForeignKey(rv => rv.RentalId)
                  .OnDelete(DeleteBehavior.Restrict);
            entity.HasIndex(rv => new { rv.RentalId, rv.ReviewerId });
        });
        #endregion

        #region ReviewPhoto
        modelBuilder.Entity<ReviewPhoto>(entity =>
        {
            entity.HasKey(rp => rp.PhotoId);
            entity.Property(rp => rp.Url).IsRequired(); // Unbounded: the client submits data-URLs
            entity.HasOne(rp => rp.Review)
                  .WithMany(rv => rv.Photos)
                  .HasForeignKey(rp => rp.ReviewId)
                  .OnDelete(DeleteBehavior.Cascade); // Photos die with their review
        });
        #endregion

        #region PaymentMethod
        modelBuilder.Entity<PaymentMethod>(entity =>
        {
            entity.HasKey(pm => pm.MethodId);
            entity.Property(pm => pm.Provider).HasMaxLength(255);
            entity.Property(pm => pm.ExternalReference).HasMaxLength(255);
            entity.Property(pm => pm.IsDefault).HasDefaultValue(false);
            entity.HasOne(pm => pm.User)
                  .WithMany(u => u.PaymentMethods)
                  .HasForeignKey(pm => pm.UserId)
                  .OnDelete(DeleteBehavior.Restrict); // Keep stored payment tokens on user removal
        });
        #endregion

        #region StaffApplication
        modelBuilder.Entity<StaffApplication>(entity =>
        {
            entity.HasKey(sa => sa.ApplicationId);
            entity.Property(sa => sa.Type).HasMaxLength(255);
            entity.Property(sa => sa.Status).HasMaxLength(255);
            entity.Property(sa => sa.ApplicantFullName).HasMaxLength(255);
            entity.Property(sa => sa.ApplicantEmail).HasMaxLength(255);
            entity.Property(sa => sa.ApplicantPasswordHash).HasMaxLength(500);
            entity.HasOne(sa => sa.Applicant)
                  .WithMany(u => u.StaffApplications)
                  .HasForeignKey(sa => sa.UserId)
                  .OnDelete(DeleteBehavior.Restrict)
                  .IsRequired(false);
            entity.HasOne(sa => sa.Listing)
                  .WithMany(l => l.StaffApplications)
                  .HasForeignKey(sa => sa.ListingId)
                  .OnDelete(DeleteBehavior.Restrict)
                  .IsRequired(false);
            entity.HasOne(sa => sa.Reviewer)
                  .WithMany()
                  .HasForeignKey(sa => sa.ReviewedBy)
                  .OnDelete(DeleteBehavior.Restrict)
                  .IsRequired(false);
        });
        #endregion

        #region StaffAssignment
        modelBuilder.Entity<StaffAssignment>(entity =>
        {
            entity.HasKey(sas => sas.AssignmentId);
            entity.HasOne(sas => sas.StaffUser)
                  .WithMany(u => u.StaffAssignments)
                  .HasForeignKey(sas => sas.UserId)
                  .OnDelete(DeleteBehavior.Restrict); // Assignment history must survive user removal
            entity.HasOne(sas => sas.Listing)
                  .WithMany(l => l.StaffAssignments)
                  .HasForeignKey(sas => sas.ListingId)
                  .OnDelete(DeleteBehavior.Restrict);
        });
        #endregion

        #region ListingApproval
        modelBuilder.Entity<ListingApproval>(entity =>
        {
            entity.HasKey(la => la.ApprovalId);
            entity.Property(la => la.Decision).IsRequired().HasMaxLength(255);
            entity.Property(la => la.Notes).HasMaxLength(255);
            entity.HasOne(la => la.Listing)
                  .WithMany(l => l.Approvals)
                  .HasForeignKey(la => la.ListingId);
            entity.HasOne(la => la.Reviewer)
                  .WithMany(u => u.ListingApprovals)
                  .HasForeignKey(la => la.ReviewerUserId)
                  .OnDelete(DeleteBehavior.Restrict); // Listing→Approval already cascades; second User path must be Restrict
        });
        #endregion

        #region NotificationType
        modelBuilder.Entity<NotificationType>(entity =>
        {
            entity.HasKey(nt => nt.NotificationTypeId);
            entity.Property(nt => nt.TypeName).IsRequired().HasMaxLength(255);
            entity.Property(nt => nt.Description).HasMaxLength(255);
            entity.HasIndex(nt => nt.TypeName).IsUnique();
        });
        #endregion

        #region Notification
        modelBuilder.Entity<Notification>(entity =>
        {
            entity.HasKey(n => n.NotificationId);
            entity.Property(n => n.Message).IsRequired();
            entity.HasOne(n => n.User)
                  .WithMany(u => u.Notifications)
                  .HasForeignKey(n => n.UserId);
            entity.HasOne(n => n.NotificationType)
                  .WithMany(nt => nt.Notifications)
                  .HasForeignKey(n => n.NotificationTypeId);
        });
        #endregion

        #region ActivityLog
        modelBuilder.Entity<ActivityLog>(entity =>
        {
            entity.HasKey(al => al.LogId);
            entity.Property(al => al.Action).IsRequired().HasMaxLength(255);
            entity.Property(al => al.EntityType).IsRequired().HasMaxLength(255);
            entity.HasOne(al => al.User)
                  .WithMany(u => u.ActivityLogs)
                  .HasForeignKey(al => al.UserId)
                  .OnDelete(DeleteBehavior.Restrict); // Audit history must survive user removal
        });
        #endregion

        #region ChatHistory
        modelBuilder.Entity<ChatHistory>(entity =>
        {
            entity.HasKey(ch => ch.LogId);
            entity.Property(ch => ch.Action).HasMaxLength(255);
            entity.Property(ch => ch.IpAddress).HasMaxLength(45); // IPv6-compatible width
            entity.Property(ch => ch.RecommendedItemIds).HasMaxLength(500);
            entity.HasOne(ch => ch.User)
                  .WithMany(u => u.ChatHistory)
                  .HasForeignKey(ch => ch.UserId)
                  .OnDelete(DeleteBehavior.Restrict);
        });
        #endregion

        #region ChallengeLog
        modelBuilder.Entity<ChallengeLog>(entity =>
        {
            entity.HasKey(cl => cl.LogId);
            entity.Property(cl => cl.UserName).HasMaxLength(255);
            entity.Property(cl => cl.IpAddress).HasMaxLength(45); // IPv6-compatible width
            entity.HasOne(cl => cl.User)
                  .WithMany(u => u.ChallengeLogs)
                  .HasForeignKey(cl => cl.UserId)
                  .OnDelete(DeleteBehavior.Restrict);
        });
        #endregion

        #region PasswordResetOtp
        modelBuilder.Entity<PasswordResetOtp>(entity =>
        {
            entity.HasKey(o => o.Id);
            entity.HasOne(o => o.User)
                  .WithMany()
                  .HasForeignKey(o => o.UserId)
                  .OnDelete(DeleteBehavior.Cascade); // OTPs die with the user
        });
        #endregion

        #region UserPreferences
        modelBuilder.Entity<UserPreferences>(entity =>
        {
            entity.HasKey(p => p.UserId);
            entity.HasOne(p => p.User)
                  .WithOne(u => u.Preferences)
                  .HasForeignKey<UserPreferences>(p => p.UserId)
                  .OnDelete(DeleteBehavior.Cascade); // Preferences die with the user
        });
        #endregion

        #region SupportRequest
        modelBuilder.Entity<SupportRequest>(entity =>
        {
            entity.HasKey(sr => sr.RequestId);
            entity.Property(sr => sr.Category).IsRequired().HasMaxLength(255);
            entity.Property(sr => sr.Subject).IsRequired().HasMaxLength(255);
            entity.Property(sr => sr.Message).IsRequired();
            entity.Property(sr => sr.Status).HasMaxLength(255);
            entity.HasOne(sr => sr.User)
                  .WithMany(u => u.SupportRequests)
                  .HasForeignKey(sr => sr.UserId)
                  .OnDelete(DeleteBehavior.Restrict)
                  .IsRequired(false); // Audit history survives user soft-deletion
        });
        #endregion
    }
}
