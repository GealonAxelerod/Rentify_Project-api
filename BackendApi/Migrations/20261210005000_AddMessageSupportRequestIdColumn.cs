using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Rentify_Project_api.Migrations
{
    /// <inheritdoc />
    public partial class AddMessageSupportRequestIdColumn : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "SupportRequestId",
                table: "Messages",
                type: "int",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Messages_SupportRequestId",
                table: "Messages",
                column: "SupportRequestId");

            migrationBuilder.AddForeignKey(
                name: "FK_Messages_SupportRequests_SupportRequestId",
                table: "Messages",
                column: "SupportRequestId",
                principalTable: "SupportRequests",
                principalColumn: "RequestId",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Messages_SupportRequests_SupportRequestId",
                table: "Messages");

            migrationBuilder.DropIndex(
                name: "IX_Messages_SupportRequestId",
                table: "Messages");

            migrationBuilder.DropColumn(
                name: "SupportRequestId",
                table: "Messages");
        }
    }
}
