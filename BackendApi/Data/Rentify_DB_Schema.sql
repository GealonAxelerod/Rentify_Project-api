-- Rentify_DB Schema Script (matches AppDbContext & EF Core Migrations)
-- Target: SQL Server (LAPTOP-V52N5TQ0\SQLEXPRESS1 -> Rentify_DB)

USE [Rentify_DB];
GO

IF OBJECT_ID(N'[__EFMigrationsHistory]', N'U') IS NULL
BEGIN
    CREATE TABLE [__EFMigrationsHistory] (
        [MigrationId] nvarchar(150) NOT NULL,
        [ProductVersion] nvarchar(32) NOT NULL,
        CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY ([MigrationId])
    );
END;
GO

IF OBJECT_ID(N'[Users]', N'U') IS NULL
BEGIN
    CREATE TABLE [Users] (
        [UserId] int NOT NULL IDENTITY(1,1),
        [Email] nvarchar(255) NOT NULL,
        [UserName] nvarchar(255) NULL,
        [PasswordHash] nvarchar(255) NOT NULL,
        [LoginType] nvarchar(255) NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [IsActive] bit NOT NULL CONSTRAINT [DF_Users_IsActive] DEFAULT (1),
        CONSTRAINT [PK_Users] PRIMARY KEY ([UserId])
    );
    CREATE UNIQUE INDEX [IX_Users_Email] ON [Users] ([Email]);
END;
GO

IF OBJECT_ID(N'[Admins]', N'U') IS NULL
BEGIN
    CREATE TABLE [Admins] (
        [AdminId] int NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_Admins] PRIMARY KEY ([AdminId]),
        CONSTRAINT [FK_Admins_Users_AdminId] FOREIGN KEY ([AdminId]) REFERENCES [Users] ([UserId]) ON DELETE NO ACTION
    );
END;
GO

IF OBJECT_ID(N'[Customers]', N'U') IS NULL
BEGIN
    CREATE TABLE [Customers] (
        [CustomerId] int NOT NULL,
        [FirstName] nvarchar(255) NOT NULL,
        [LastName] nvarchar(255) NOT NULL,
        [Phone] nvarchar(255) NULL,
        [CreatedAt] datetime2 NOT NULL,
        [Status] bit NOT NULL CONSTRAINT [DF_Customers_Status] DEFAULT (0),
        CONSTRAINT [PK_Customers] PRIMARY KEY ([CustomerId]),
        CONSTRAINT [FK_Customers_Users_CustomerId] FOREIGN KEY ([CustomerId]) REFERENCES [Users] ([UserId]) ON DELETE NO ACTION
    );
END;
GO

IF OBJECT_ID(N'[Categories]', N'U') IS NULL
BEGIN
    CREATE TABLE [Categories] (
        [CategoryId] int NOT NULL IDENTITY(1,1),
        [UserId] int NULL,
        [CategoryName] nvarchar(255) NULL,
        [Description] nvarchar(255) NULL,
        CONSTRAINT [PK_Categories] PRIMARY KEY ([CategoryId]),
        CONSTRAINT [FK_Categories_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserId]) ON DELETE NO ACTION
    );
    CREATE INDEX [IX_Categories_UserId] ON [Categories] ([UserId]);
END;
GO

IF OBJECT_ID(N'[Listings]', N'U') IS NULL
BEGIN
    CREATE TABLE [Listings] (
        [ListingId] int NOT NULL IDENTITY(1,1),
        [CategoryId] int NULL,
        [OwnerUserId] int NOT NULL,
        [ApproveUserId] int NULL,
        [PropertyType] nvarchar(255) NULL,
        [DailyRate] decimal(11,2) NOT NULL,
        [Type] nvarchar(255) NULL,
        [Status] nvarchar(255) NULL,
        [CreatedAt] datetime2 NOT NULL,
        [Title] nvarchar(max) NULL,
        CONSTRAINT [PK_Listings] PRIMARY KEY ([ListingId]),
        CONSTRAINT [CK_Listing_DailyRateNonNegative] CHECK (DailyRate >= 0),
        CONSTRAINT [FK_Listings_Categories_CategoryId] FOREIGN KEY ([CategoryId]) REFERENCES [Categories] ([CategoryId]) ON DELETE SET NULL,
        CONSTRAINT [FK_Listings_Users_OwnerUserId] FOREIGN KEY ([OwnerUserId]) REFERENCES [Users] ([UserId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Listings_Users_ApproveUserId] FOREIGN KEY ([ApproveUserId]) REFERENCES [Users] ([UserId]) ON DELETE NO ACTION
    );
    CREATE INDEX [IX_Listings_CategoryId] ON [Listings] ([CategoryId]);
    CREATE INDEX [IX_Listings_OwnerUserId] ON [Listings] ([OwnerUserId]);
    CREATE INDEX [IX_Listings_ApproveUserId] ON [Listings] ([ApproveUserId]);
END;
GO

IF OBJECT_ID(N'[ListingImages]', N'U') IS NULL
BEGIN
    CREATE TABLE [ListingImages] (
        [ImageId] int NOT NULL IDENTITY(1,1),
        [ListingId] int NOT NULL,
        [ImageUrl] nvarchar(255) NOT NULL,
        [UploadedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_ListingImages] PRIMARY KEY ([ImageId]),
        CONSTRAINT [FK_ListingImages_Listings_ListingId] FOREIGN KEY ([ListingId]) REFERENCES [Listings] ([ListingId]) ON DELETE CASCADE
    );
    CREATE INDEX [IX_ListingImages_ListingId] ON [ListingImages] ([ListingId]);
END;
GO

IF OBJECT_ID(N'[ListingApprovals]', N'U') IS NULL
BEGIN
    CREATE TABLE [ListingApprovals] (
        [ApprovalId] int NOT NULL IDENTITY(1,1),
        [ListingId] int NOT NULL,
        [ReviewerUserId] int NOT NULL,
        [Decision] nvarchar(255) NOT NULL,
        [ReviewedAt] datetime2 NOT NULL,
        [Notes] nvarchar(255) NULL,
        CONSTRAINT [PK_ListingApprovals] PRIMARY KEY ([ApprovalId]),
        CONSTRAINT [FK_ListingApprovals_Listings_ListingId] FOREIGN KEY ([ListingId]) REFERENCES [Listings] ([ListingId]) ON DELETE CASCADE,
        CONSTRAINT [FK_ListingApprovals_Users_ReviewerUserId] FOREIGN KEY ([ReviewerUserId]) REFERENCES [Users] ([UserId]) ON DELETE NO ACTION
    );
    CREATE INDEX [IX_ListingApprovals_ListingId] ON [ListingApprovals] ([ListingId]);
    CREATE INDEX [IX_ListingApprovals_ReviewerUserId] ON [ListingApprovals] ([ReviewerUserId]);
END;
GO

IF OBJECT_ID(N'[Rentals]', N'U') IS NULL
BEGIN
    CREATE TABLE [Rentals] (
        [RentalId] int NOT NULL IDENTITY(1,1),
        [ListingId] int NOT NULL,
        [CustomerUserId] int NOT NULL,
        [Channel] nvarchar(255) NULL,
        [StartDate] date NOT NULL,
        [EndDate] date NOT NULL,
        [Status] nvarchar(255) NULL,
        [CreatedAt] datetime2 NOT NULL,
        [TrackingNumber] nvarchar(max) NULL,
        CONSTRAINT [PK_Rentals] PRIMARY KEY ([RentalId]),
        CONSTRAINT [CK_Rental_Dates] CHECK (EndDate > StartDate),
        CONSTRAINT [FK_Rentals_Listings_ListingId] FOREIGN KEY ([ListingId]) REFERENCES [Listings] ([ListingId]) ON DELETE CASCADE,
        CONSTRAINT [FK_Rentals_Customers_CustomerUserId] FOREIGN KEY ([CustomerUserId]) REFERENCES [Customers] ([CustomerId]) ON DELETE NO ACTION
    );
    CREATE INDEX [IX_Rentals_ListingId] ON [Rentals] ([ListingId]);
    CREATE INDEX [IX_Rentals_CustomerUserId] ON [Rentals] ([CustomerUserId]);
END;
GO

IF OBJECT_ID(N'[RentalStatusHistories]', N'U') IS NULL
BEGIN
    CREATE TABLE [RentalStatusHistories] (
        [HistoryId] int NOT NULL IDENTITY(1,1),
        [RentalId] int NOT NULL,
        [OldStatus] nvarchar(255) NULL,
        [NewStatus] nvarchar(255) NULL,
        [ChangedBy] int NULL,
        [ChangedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_RentalStatusHistories] PRIMARY KEY ([HistoryId]),
        CONSTRAINT [FK_RentalStatusHistories_Rentals_RentalId] FOREIGN KEY ([RentalId]) REFERENCES [Rentals] ([RentalId]) ON DELETE CASCADE,
        CONSTRAINT [FK_RentalStatusHistories_Users_ChangedBy] FOREIGN KEY ([ChangedBy]) REFERENCES [Users] ([UserId]) ON DELETE SET NULL
    );
    CREATE INDEX [IX_RentalStatusHistories_RentalId] ON [RentalStatusHistories] ([RentalId]);
    CREATE INDEX [IX_RentalStatusHistories_ChangedBy] ON [RentalStatusHistories] ([ChangedBy]);
END;
GO

IF OBJECT_ID(N'[RentalCancellations]', N'U') IS NULL
BEGIN
    CREATE TABLE [RentalCancellations] (
        [CancelId] int NOT NULL IDENTITY(1,1),
        [RentalId] int NOT NULL,
        [CancelledByUserId] int NOT NULL,
        [Reason] nvarchar(255) NULL,
        [CancelledAt] datetime2 NOT NULL,
        CONSTRAINT [PK_RentalCancellations] PRIMARY KEY ([CancelId]),
        CONSTRAINT [FK_RentalCancellations_Rentals_RentalId] FOREIGN KEY ([RentalId]) REFERENCES [Rentals] ([RentalId]) ON DELETE CASCADE,
        CONSTRAINT [FK_RentalCancellations_Users_CancelledByUserId] FOREIGN KEY ([CancelledByUserId]) REFERENCES [Users] ([UserId]) ON DELETE NO ACTION
    );
    CREATE INDEX [IX_RentalCancellations_RentalId] ON [RentalCancellations] ([RentalId]);
    CREATE INDEX [IX_RentalCancellations_CancelledByUserId] ON [RentalCancellations] ([CancelledByUserId]);
END;
GO

IF OBJECT_ID(N'[Payments]', N'U') IS NULL
BEGIN
    CREATE TABLE [Payments] (
        [PaymentId] int NOT NULL IDENTITY(1,1),
        [RentalId] int NOT NULL,
        [Amount] decimal(12,3) NOT NULL,
        [Status] nvarchar(255) NULL,
        [Provider] nvarchar(255) NULL,
        [ReviewedAt] datetime2 NULL,
        CONSTRAINT [PK_Payments] PRIMARY KEY ([PaymentId]),
        CONSTRAINT [CK_Payment_AmountPositive] CHECK (Amount > 0),
        CONSTRAINT [FK_Payments_Rentals_RentalId] FOREIGN KEY ([RentalId]) REFERENCES [Rentals] ([RentalId]) ON DELETE CASCADE
    );
    CREATE INDEX [IX_Payments_RentalId] ON [Payments] ([RentalId]);
END;
GO

IF OBJECT_ID(N'[PaymentMethods]', N'U') IS NULL
BEGIN
    CREATE TABLE [PaymentMethods] (
        [MethodId] int NOT NULL IDENTITY(1,1),
        [UserId] int NOT NULL,
        [Provider] nvarchar(255) NULL,
        [ExternalReference] nvarchar(255) NULL,
        [IsDefault] bit NOT NULL CONSTRAINT [DF_PaymentMethods_IsDefault] DEFAULT (0),
        CONSTRAINT [PK_PaymentMethods] PRIMARY KEY ([MethodId]),
        CONSTRAINT [FK_PaymentMethods_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserId]) ON DELETE NO ACTION
    );
    CREATE INDEX [IX_PaymentMethods_UserId] ON [PaymentMethods] ([UserId]);
END;
GO

IF OBJECT_ID(N'[Refunds]', N'U') IS NULL
BEGIN
    CREATE TABLE [Refunds] (
        [RefundId] int NOT NULL IDENTITY(1,1),
        [PaymentId] int NOT NULL,
        [Reason] nvarchar(255) NULL,
        [Status] nvarchar(255) NULL,
        [ProcessedAt] datetime2 NULL,
        [CreatedAt] datetime2 NOT NULL,
        [PhoneNumber] nvarchar(max) NULL,
        [Amount] decimal(12,3) NULL,
        CONSTRAINT [PK_Refunds] PRIMARY KEY ([RefundId]),
        CONSTRAINT [FK_Refunds_Payments_PaymentId] FOREIGN KEY ([PaymentId]) REFERENCES [Payments] ([PaymentId]) ON DELETE CASCADE
    );
    CREATE INDEX [IX_Refunds_PaymentId] ON [Refunds] ([PaymentId]);
END;
GO

IF OBJECT_ID(N'[Reviews]', N'U') IS NULL
BEGIN
    CREATE TABLE [Reviews] (
        [ReviewId] int NOT NULL IDENTITY(1,1),
        [Rating] int NOT NULL,
        [Status] nvarchar(255) NULL,
        [ReviewerId] int NULL,
        [RentalPaymentId] int NULL,
        [CreatedAt] datetime2 NOT NULL,
        [Message] nvarchar(500) NULL,
        [RentalId] int NULL,
        [DetailedRatingsJson] nvarchar(max) NULL,
        CONSTRAINT [PK_Reviews] PRIMARY KEY ([ReviewId]),
        CONSTRAINT [FK_Reviews_Users_ReviewerId] FOREIGN KEY ([ReviewerId]) REFERENCES [Users] ([UserId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Reviews_Payments_RentalPaymentId] FOREIGN KEY ([RentalPaymentId]) REFERENCES [Payments] ([PaymentId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Reviews_Rentals_RentalId] FOREIGN KEY ([RentalId]) REFERENCES [Rentals] ([RentalId]) ON DELETE NO ACTION
    );
    CREATE INDEX [IX_Reviews_ReviewerId] ON [Reviews] ([ReviewerId]);
    CREATE INDEX [IX_Reviews_RentalPaymentId] ON [Reviews] ([RentalPaymentId]);
    CREATE INDEX [IX_Reviews_RentalId_ReviewerId] ON [Reviews] ([RentalId], [ReviewerId]);
END;
GO

IF OBJECT_ID(N'[ReviewPhotos]', N'U') IS NULL
BEGIN
    CREATE TABLE [ReviewPhotos] (
        [PhotoId] int NOT NULL IDENTITY(1,1),
        [ReviewId] int NOT NULL,
        [Url] nvarchar(max) NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_ReviewPhotos] PRIMARY KEY ([PhotoId]),
        CONSTRAINT [FK_ReviewPhotos_Reviews_ReviewId] FOREIGN KEY ([ReviewId]) REFERENCES [Reviews] ([ReviewId]) ON DELETE CASCADE
    );
    CREATE INDEX [IX_ReviewPhotos_ReviewId] ON [ReviewPhotos] ([ReviewId]);
END;
GO

IF OBJECT_ID(N'[StaffApplications]', N'U') IS NULL
BEGIN
    CREATE TABLE [StaffApplications] (
        [ApplicationId] int NOT NULL IDENTITY(1,1),
        [UserId] int NULL,
        [ListingId] int NULL,
        [Type] nvarchar(255) NULL,
        [Status] nvarchar(255) NULL,
        [ReviewedBy] int NULL,
        [ReviewedAt] datetime2 NULL,
        [ApplicantEmail] nvarchar(255) NOT NULL,
        [ApplicantFullName] nvarchar(255) NOT NULL,
        [ApplicantPasswordHash] nvarchar(500) NOT NULL,
        [CreatedAt] datetime2 NULL,
        CONSTRAINT [PK_StaffApplications] PRIMARY KEY ([ApplicationId]),
        CONSTRAINT [FK_StaffApplications_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_StaffApplications_Listings_ListingId] FOREIGN KEY ([ListingId]) REFERENCES [Listings] ([ListingId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_StaffApplications_Users_ReviewedBy] FOREIGN KEY ([ReviewedBy]) REFERENCES [Users] ([UserId]) ON DELETE NO ACTION
    );
    CREATE INDEX [IX_StaffApplications_UserId] ON [StaffApplications] ([UserId]);
    CREATE INDEX [IX_StaffApplications_ListingId] ON [StaffApplications] ([ListingId]);
    CREATE INDEX [IX_StaffApplications_ReviewedBy] ON [StaffApplications] ([ReviewedBy]);
END;
GO

IF OBJECT_ID(N'[StaffMembers]', N'U') IS NULL
BEGIN
    CREATE TABLE [StaffMembers] (
        [StaffId] int NOT NULL,
        [ApplicationId] int NOT NULL,
        [OriginalCustomerUserId] int NOT NULL,
        [StaffCodeHash] nvarchar(max) NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_StaffMembers] PRIMARY KEY ([StaffId]),
        CONSTRAINT [FK_StaffMembers_Users_StaffId] FOREIGN KEY ([StaffId]) REFERENCES [Users] ([UserId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_StaffMembers_StaffApplications_ApplicationId] FOREIGN KEY ([ApplicationId]) REFERENCES [StaffApplications] ([ApplicationId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_StaffMembers_Users_OriginalCustomerUserId] FOREIGN KEY ([OriginalCustomerUserId]) REFERENCES [Users] ([UserId]) ON DELETE NO ACTION
    );
    CREATE INDEX [IX_StaffMembers_ApplicationId] ON [StaffMembers] ([ApplicationId]);
    CREATE INDEX [IX_StaffMembers_OriginalCustomerUserId] ON [StaffMembers] ([OriginalCustomerUserId]);
END;
GO

IF OBJECT_ID(N'[StaffAssignments]', N'U') IS NULL
BEGIN
    CREATE TABLE [StaffAssignments] (
        [AssignmentId] int NOT NULL IDENTITY(1,1),
        [UserId] int NOT NULL,
        [ListingId] int NOT NULL,
        [Active] bit NOT NULL,
        [ActiveAt] datetime2 NULL,
        CONSTRAINT [PK_StaffAssignments] PRIMARY KEY ([AssignmentId]),
        CONSTRAINT [FK_StaffAssignments_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserId]) ON DELETE NO ACTION,
        CONSTRAINT [FK_StaffAssignments_Listings_ListingId] FOREIGN KEY ([ListingId]) REFERENCES [Listings] ([ListingId]) ON DELETE NO ACTION
    );
    CREATE INDEX [IX_StaffAssignments_UserId] ON [StaffAssignments] ([UserId]);
    CREATE INDEX [IX_StaffAssignments_ListingId] ON [StaffAssignments] ([ListingId]);
END;
GO

IF OBJECT_ID(N'[Messages]', N'U') IS NULL
BEGIN
    CREATE TABLE [Messages] (
        [MessageId] int NOT NULL IDENTITY(1,1),
        [SenderId] int NOT NULL,
        [RecipientId] int NOT NULL,
        [MessageText] nvarchar(max) NOT NULL,
        [ReadAt] datetime2 NULL,
        [CreatedAt] datetime2 NOT NULL CONSTRAINT [DF_Messages_CreatedAt] DEFAULT ('0001-01-01T00:00:00.0000000'),
        CONSTRAINT [PK_Messages] PRIMARY KEY ([MessageId]),
        CONSTRAINT [FK_Messages_Users_SenderId] FOREIGN KEY ([SenderId]) REFERENCES [Users] ([UserId]) ON DELETE CASCADE,
        CONSTRAINT [FK_Messages_Users_RecipientId] FOREIGN KEY ([RecipientId]) REFERENCES [Users] ([UserId]) ON DELETE NO ACTION
    );
    CREATE INDEX [IX_Messages_SenderId] ON [Messages] ([SenderId]);
    CREATE INDEX [IX_Messages_RecipientId] ON [Messages] ([RecipientId]);
END;
GO

IF OBJECT_ID(N'[NotificationTypes]', N'U') IS NULL
BEGIN
    CREATE TABLE [NotificationTypes] (
        [NotificationTypeId] int NOT NULL IDENTITY(1,1),
        [TypeName] nvarchar(255) NOT NULL,
        [Description] nvarchar(255) NULL,
        CONSTRAINT [PK_NotificationTypes] PRIMARY KEY ([NotificationTypeId])
    );
    CREATE UNIQUE INDEX [IX_NotificationTypes_TypeName] ON [NotificationTypes] ([TypeName]);
END;
GO

IF OBJECT_ID(N'[Notifications]', N'U') IS NULL
BEGIN
    CREATE TABLE [Notifications] (
        [NotificationId] int NOT NULL IDENTITY(1,1),
        [UserId] int NOT NULL,
        [NotificationTypeId] int NOT NULL,
        [Message] nvarchar(max) NOT NULL,
        [ReadAt] datetime2 NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_Notifications] PRIMARY KEY ([NotificationId]),
        CONSTRAINT [FK_Notifications_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserId]) ON DELETE CASCADE,
        CONSTRAINT [FK_Notifications_NotificationTypes_NotificationTypeId] FOREIGN KEY ([NotificationTypeId]) REFERENCES [NotificationTypes] ([NotificationTypeId]) ON DELETE CASCADE
    );
    CREATE INDEX [IX_Notifications_UserId] ON [Notifications] ([UserId]);
    CREATE INDEX [IX_Notifications_NotificationTypeId] ON [Notifications] ([NotificationTypeId]);
END;
GO

IF OBJECT_ID(N'[ActivityLogs]', N'U') IS NULL
BEGIN
    CREATE TABLE [ActivityLogs] (
        [LogId] int NOT NULL IDENTITY(1,1),
        [UserId] int NULL,
        [Action] nvarchar(255) NOT NULL,
        [EntityType] nvarchar(255) NOT NULL,
        [EntityId] int NULL,
        [OccurredAt] datetime2 NOT NULL,
        CONSTRAINT [PK_ActivityLogs] PRIMARY KEY ([LogId]),
        CONSTRAINT [FK_ActivityLogs_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserId]) ON DELETE NO ACTION
    );
    CREATE INDEX [IX_ActivityLogs_UserId] ON [ActivityLogs] ([UserId]);
END;
GO

IF OBJECT_ID(N'[ChatHistories]', N'U') IS NULL
BEGIN
    CREATE TABLE [ChatHistories] (
        [LogId] int NOT NULL IDENTITY(1,1),
        [UserId] int NULL,
        [Action] nvarchar(255) NULL,
        [IpAddress] nvarchar(45) NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_ChatHistories] PRIMARY KEY ([LogId]),
        CONSTRAINT [FK_ChatHistories_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserId]) ON DELETE NO ACTION
    );
    CREATE INDEX [IX_ChatHistories_UserId] ON [ChatHistories] ([UserId]);
END;
GO

IF OBJECT_ID(N'[ChallengeLogs]', N'U') IS NULL
BEGIN
    CREATE TABLE [ChallengeLogs] (
        [LogId] int NOT NULL IDENTITY(1,1),
        [UserId] int NULL,
        [UserName] nvarchar(255) NULL,
        [IpAddress] nvarchar(45) NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_ChallengeLogs] PRIMARY KEY ([LogId]),
        CONSTRAINT [FK_ChallengeLogs_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserId]) ON DELETE NO ACTION
    );
    CREATE INDEX [IX_ChallengeLogs_UserId] ON [ChallengeLogs] ([UserId]);
END;
GO

IF OBJECT_ID(N'[PasswordResetOtps]', N'U') IS NULL
BEGIN
    CREATE TABLE [PasswordResetOtps] (
        [Id] int NOT NULL IDENTITY(1,1),
        [UserId] int NOT NULL,
        [OtpHash] nvarchar(max) NOT NULL,
        [ExpiresAt] datetime2 NOT NULL,
        [Used] bit NOT NULL,
        CONSTRAINT [PK_PasswordResetOtps] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_PasswordResetOtps_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserId]) ON DELETE CASCADE
    );
    CREATE INDEX [IX_PasswordResetOtps_UserId] ON [PasswordResetOtps] ([UserId]);
END;
GO

IF OBJECT_ID(N'[UserPreferences]', N'U') IS NULL
BEGIN
    CREATE TABLE [UserPreferences] (
        [UserId] int NOT NULL,
        [ActivityStatus] nvarchar(16) NULL,
        [ActivityStatusMessage] nvarchar(500) NULL,
        [ActivityStatusVisibility] nvarchar(16) NULL,
        [UsageAnalytics] bit NULL,
        [CrashReporting] bit NULL,
        [PersonalizedExperience] bit NULL,
        [MarketingEmails] bit NULL,
        [ThirdPartySharing] bit NULL,
        [LocationTracking] bit NULL,
        [ContactSync] bit NULL,
        [PushRentalUpdates] bit NULL,
        [PushMessages] bit NULL,
        [PushOffers] bit NULL,
        [PushReminders] bit NULL,
        [PushPromotions] bit NULL,
        [EmailRentalUpdates] bit NULL,
        [EmailMessages] bit NULL,
        [EmailOffers] bit NULL,
        [EmailReminders] bit NULL,
        [EmailPromotions] bit NULL,
        [EmailWeeklyDigest] bit NULL,
        [SmsRentalUpdates] bit NULL,
        [SmsUrgentOnly] bit NULL,
        [QuietHoursStart] nvarchar(5) NULL,
        [QuietHoursEnd] nvarchar(5) NULL,
        [ProfileVisibility] nvarchar(16) NULL,
        [ShowRentalHistory] bit NULL,
        [ShowReviews] bit NULL,
        [ShowFavorites] bit NULL,
        [ShowLocation] nvarchar(16) NULL,
        [AllowMessagesFrom] nvarchar(16) NULL,
        [PrivacyActivityStatus] bit NULL,
        [PrivacySearchIndexing] bit NULL,
        [PrivacyAnalyticsTracking] bit NULL,
        [PrivacyPersonalizedAds] bit NULL,
        [UpdatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_UserPreferences] PRIMARY KEY ([UserId]),
        CONSTRAINT [FK_UserPreferences_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserId]) ON DELETE CASCADE
    );
END;
GO

IF OBJECT_ID(N'[SupportRequests]', N'U') IS NULL
BEGIN
    CREATE TABLE [SupportRequests] (
        [RequestId] int NOT NULL IDENTITY(1,1),
        [UserId] int NULL,
        [Category] nvarchar(255) NOT NULL,
        [Subject] nvarchar(255) NOT NULL,
        [Message] nvarchar(max) NOT NULL,
        [Status] nvarchar(255) NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_SupportRequests] PRIMARY KEY ([RequestId]),
        CONSTRAINT [FK_SupportRequests_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserId]) ON DELETE NO ACTION
    );
    CREATE INDEX [IX_SupportRequests_UserId] ON [SupportRequests] ([UserId]);
END;
GO

-- Record all EF Core migrations so db.Database.MigrateAsync() stays in sync
INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
SELECT v.MigrationId, N'8.0.22'
FROM (VALUES
    (N'20261204132617_InitialCreate'),
    (N'20261204133235_AddCustomerStatus'),
    (N'20261204160236_AddAdminTable'),
    (N'20261205003947_AddStaffCodeAndPasswordResetOtp'),
    (N'20261205032106_StaffSelfRegistrationAndEmailSupport'),
    (N'20261206033138_AddRefundCreatedAt'),
    (N'20261206034509_AddRefundPhoneNumber'),
    (N'20261206045808_AddRefundAmount'),
    (N'20261206063027_AddReviewRentalIdAndMessage'),
    (N'20261207145626_AddRentalTrackingNumber'),
    (N'20261207234528_AddMessageCreatedAt'),
    (N'20261207235805_AddUserIsActive'),
    (N'20261208004536_AddUserPreferencesAndSupportRequests'),
    (N'20261208010927_DropRolesAndAddReviewPhotos'),
    (N'20261208122957_AddStaffApplicationCreatedAt')
) AS v(MigrationId)
WHERE NOT EXISTS (
    SELECT 1 FROM [__EFMigrationsHistory] h WHERE h.MigrationId = v.MigrationId
);
GO
