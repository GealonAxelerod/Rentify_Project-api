using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Rentify_Project_api.Migrations
{
    /// <inheritdoc />
    public partial class AddChatHistoryColumnsAndTwoFactorPrefs : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "AssistantReply",
                table: "ChatHistories",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "ExternalAiUsed",
                table: "ChatHistories",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "RecommendedItemIds",
                table: "ChatHistories",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "UserMessage",
                table: "ChatHistories",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "TwoFactorEnabled",
                table: "UserPreferences",
                type: "bit",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "TwoFactorMethod",
                table: "UserPreferences",
                type: "nvarchar(16)",
                maxLength: 16,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AssistantReply",
                table: "ChatHistories");

            migrationBuilder.DropColumn(
                name: "ExternalAiUsed",
                table: "ChatHistories");

            migrationBuilder.DropColumn(
                name: "RecommendedItemIds",
                table: "ChatHistories");

            migrationBuilder.DropColumn(
                name: "UserMessage",
                table: "ChatHistories");

            migrationBuilder.DropColumn(
                name: "TwoFactorEnabled",
                table: "UserPreferences");

            migrationBuilder.DropColumn(
                name: "TwoFactorMethod",
                table: "UserPreferences");
        }
    }
}
