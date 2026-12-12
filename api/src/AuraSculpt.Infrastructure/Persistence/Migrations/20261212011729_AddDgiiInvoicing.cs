using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AuraSculpt.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddDgiiInvoicing : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "dgii_configs",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    rnc = table.Column<string>(type: "character varying(11)", maxLength: 11, nullable: false),
                    razon_social = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    nombre_comercial = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    api_key_encrypted = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    api_secret_encrypted = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    certificate_pfx_encrypted = table.Column<byte[]>(type: "bytea", nullable: false),
                    certificate_password_encrypted = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    environment = table.Column<int>(type: "integer", nullable: false),
                    webhook_url = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    is_active = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_dgii_configs", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "dgii_submissions",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    appointment_id = table.Column<Guid>(type: "uuid", nullable: false),
                    type = table.Column<int>(type: "integer", nullable: false),
                    ncf = table.Column<string>(type: "character varying(15)", maxLength: 15, nullable: false),
                    xml_signed = table.Column<string>(type: "text", nullable: false),
                    xml_hash = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    track_id = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    status = table.Column<int>(type: "integer", nullable: false, defaultValue: 1),
                    response_xml = table.Column<string>(type: "text", nullable: true),
                    error_message = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    retry_count = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    sent_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    acknowledged_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_dgii_submissions", x => x.id);
                    table.ForeignKey(
                        name: "fk_dgii_submissions_appointments_appointment_id",
                        column: x => x.appointment_id,
                        principalTable: "appointments",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ncf_sequences",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    dgii_config_id = table.Column<Guid>(type: "uuid", nullable: false),
                    type = table.Column<int>(type: "integer", nullable: false),
                    current = table.Column<long>(type: "bigint", nullable: false),
                    start = table.Column<long>(type: "bigint", nullable: false),
                    end = table.Column<long>(type: "bigint", nullable: false),
                    expiration_date = table.Column<DateTime>(type: "date", nullable: false),
                    is_active = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_ncf_sequences", x => x.id);
                    table.ForeignKey(
                        name: "fk_ncf_sequences_dgii_configs_dgii_config_id",
                        column: x => x.dgii_config_id,
                        principalTable: "dgii_configs",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_dgii_configs_rnc",
                table: "dgii_configs",
                column: "rnc",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_dgii_submissions_appointment_id",
                table: "dgii_submissions",
                column: "appointment_id",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_dgii_submissions_status",
                table: "dgii_submissions",
                column: "status");

            migrationBuilder.CreateIndex(
                name: "ix_dgii_submissions_track_id",
                table: "dgii_submissions",
                column: "track_id");

            migrationBuilder.CreateIndex(
                name: "ix_ncf_sequences_dgii_config_id_type",
                table: "ncf_sequences",
                columns: new[] { "dgii_config_id", "type" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "dgii_submissions");

            migrationBuilder.DropTable(
                name: "ncf_sequences");

            migrationBuilder.DropTable(
                name: "dgii_configs");
        }
    }
}
