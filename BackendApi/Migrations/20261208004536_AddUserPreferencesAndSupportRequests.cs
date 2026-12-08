using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Rentify_Project_api.Migrations
{
    /// <inheritdoc />
    public partial class AddUserPreferencesAndSupportRequests : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "SupportRequests",
                columns: table => new
                {
                    RequestId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: "int", nullable: true),
                    Category = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    Subject = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    Message = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SupportRequests", x => x.RequestId);
                    table.ForeignKey(
                        name: "FK_SupportRequests_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "UserPreferences",
                columns: table => new
                {
                    UserId = table.Column<int>(type: "int", nullable: false),
                    ActivityStatus = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: true),
                    ActivityStatusMessage = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    ActivityStatusVisibility = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: true),
                    UsageAnalytics = table.Column<bool>(type: "bit", nullable: true),
                    CrashReporting = table.Column<bool>(type: "bit", nullable: true),
                    PersonalizedExperience = table.Column<bool>(type: "bit", nullable: true),
                    MarketingEmails = table.Column<bool>(type: "bit", nullable: true),
                    ThirdPartySharing = table.Column<bool>(type: "bit", nullable: true),
                    LocationTracking = table.Column<bool>(type: "bit", nullable: true),
                    ContactSync = table.Column<bool>(type: "bit", nullable: true),
                    PushRentalUpdates = table.Column<bool>(type: "bit", nullable: true),
                    PushMessages = table.Column<bool>(type: "bit", nullable: true),
                    PushOffers = table.Column<bool>(type: "bit", nullable: true),
                    PushReminders = table.Column<bool>(type: "bit", nullable: true),
                    PushPromotions = table.Column<bool>(type: "bit", nullable: true),
                    EmailRentalUpdates = table.Column<bool>(type: "bit", nullable: true),
                    EmailMessages = table.Column<bool>(type: "bit", nullable: true),
                    EmailOffers = table.Column<bool>(type: "bit", nullable: true),
                    EmailReminders = table.Column<bool>(type: "bit", nullable: true),
                    EmailPromotions = table.Column<bool>(type: "bit", nullable: true),
                    EmailWeeklyDigest = table.Column<bool>(type: "bit", nullable: true),
                    SmsRentalUpdates = table.Column<bool>(type: "bit", nullable: true),
                    SmsUrgentOnly = table.Column<bool>(type: "bit", nullable: true),
                    QuietHoursStart = table.Column<string>(type: "nvarchar(5)", maxLength: 5, nullable: true),
                    QuietHoursEnd = table.Column<string>(type: "nvarchar(5)", maxLength: 5, nullable: true),
                    ProfileVisibility = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: true),
                    ShowRentalHistory = table.Column<bool>(type: "bit", nullable: true),
                    ShowReviews = table.Column<bool>(type: "bit", nullable: true),
                    ShowFavorites = table.Column<bool>(type: "bit", nullable: true),
                    ShowLocation = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: true),
                    AllowMessagesFrom = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: true),
                    PrivacyActivityStatus = table.Column<bool>(type: "bit", nullable: true),
                    PrivacySearchIndexing = table.Column<bool>(type: "bit", nullable: true),
                    PrivacyAnalyticsTracking = table.Column<bool>(type: "bit", nullable: true),
                    PrivacyPersonalizedAds = table.Column<bool>(type: "bit", nullable: true),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_UserPreferences", x => x.UserId);
                    table.ForeignKey(
                        name: "FK_UserPreferences_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_SupportRequests_UserId",
                table: "SupportRequests",
                column: "UserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SupportRequests");

            migrationBuilder.DropTable(
                name: "UserPreferences");
        }
    }
}
