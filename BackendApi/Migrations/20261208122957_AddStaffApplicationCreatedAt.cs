using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Rentify_Project_api.Migrations
{
    /// <inheritdoc />
    public partial class AddStaffApplicationCreatedAt : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "CreatedAt",
                table: "StaffApplications",
                type: "datetime2",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "CreatedAt",
                table: "StaffApplications");
        }
    }
}
