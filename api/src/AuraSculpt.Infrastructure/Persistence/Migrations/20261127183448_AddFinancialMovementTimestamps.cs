using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AuraSculpt.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddFinancialMovementTimestamps : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "paid_at",
                table: "supplier_purchases",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "balance_paid_at",
                table: "appointments",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "deposit_verified_at",
                table: "appointments",
                type: "timestamp with time zone",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "paid_at",
                table: "supplier_purchases");

            migrationBuilder.DropColumn(
                name: "balance_paid_at",
                table: "appointments");

            migrationBuilder.DropColumn(
                name: "deposit_verified_at",
                table: "appointments");
        }
    }
}
