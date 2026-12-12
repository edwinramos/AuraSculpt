using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace AuraSculpt.Infrastructure.Persistence.Configurations;

public sealed class AuditEventConfiguration : IEntityTypeConfiguration<AuditEvent>
{
    public void Configure(EntityTypeBuilder<AuditEvent> builder)
    {
        builder.ToTable("audit_events");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).ValueGeneratedNever();
        builder.Property(x => x.OccurredAt).ValueGeneratedNever().HasColumnType("timestamptz");

        builder.Property(x => x.ActorId).HasMaxLength(200).IsRequired();
        builder.Property(x => x.ActorName).HasMaxLength(200);
        builder.Property(x => x.ActorRole).HasMaxLength(50);
        builder.Property(x => x.ClinicId).HasMaxLength(50);

        builder.Property(x => x.Action).HasMaxLength(150).IsRequired();
        builder.Property(x => x.EntityType).HasMaxLength(100).IsRequired();
        builder.Property(x => x.EntityId).HasColumnType("uuid");
        builder.Property(x => x.Outcome).HasMaxLength(20).IsRequired();
        builder.Property(x => x.Severity).HasMaxLength(20).IsRequired();

        builder.Property(x => x.SourceIp).HasMaxLength(64);
        builder.Property(x => x.UserAgent).HasMaxLength(500);
        builder.Property(x => x.RequestId).HasMaxLength(100);
        builder.Property(x => x.TraceId).HasMaxLength(100);
        builder.Property(x => x.MetadataJson).HasColumnType("jsonb");

        builder.HasIndex(x => x.OccurredAt);
        builder.HasIndex(x => x.ActorId);
        builder.HasIndex(x => new { x.Action, x.OccurredAt });
        builder.HasIndex(x => new { x.EntityType, x.EntityId });
    }
}