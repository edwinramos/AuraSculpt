using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AuraSculpt.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddClinicSettings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "clinic_settings",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    clinic_name = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    clinic_subtitle = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    director_name = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    specialty_label = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    city_country = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    address = table.Column<string>(type: "character varying(250)", maxLength: 250, nullable: true),
                    phone = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: true),
                    email = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: true),
                    rnc = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: true),
                    patient_portal_subtitle = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_clinic_settings", x => x.id);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "clinic_settings");
        }
    }
}
