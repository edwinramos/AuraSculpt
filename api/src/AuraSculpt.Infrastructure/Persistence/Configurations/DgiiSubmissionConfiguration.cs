using AuraSculpt.Domain.Appointments;
using AuraSculpt.Domain.Invoicing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace AuraSculpt.Infrastructure.Persistence.Configurations;

internal sealed class DgiiSubmissionConfiguration : IEntityTypeConfiguration<DgiiSubmission>
{
    public void Configure(EntityTypeBuilder<DgiiSubmission> b)
    {
        b.ToTable("dgii_submissions");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.AppointmentId).IsRequired();
        b.Property(x => x.Type).HasConversion<int>().IsRequired();
        b.Property(x => x.Ncf).HasMaxLength(15).IsRequired();
        b.Property(x => x.XmlSigned).IsRequired();
        b.Property(x => x.XmlHash).HasMaxLength(64).IsRequired();
        b.Property(x => x.TrackId).HasMaxLength(100);
        b.Property(x => x.Status).HasConversion<int>().HasDefaultValue(DgiiStatus.Pending).HasSentinel((DgiiStatus)0).IsRequired();
        b.Property(x => x.ResponseXml);
        b.Property(x => x.ErrorMessage).HasMaxLength(1000);
        b.Property(x => x.RetryCount).HasDefaultValue(0).IsRequired();
        b.Property(x => x.SentAt).HasColumnType("timestamp with time zone").IsRequired();
        b.Property(x => x.AcknowledgedAt).HasColumnType("timestamp with time zone");
        b.HasOne<Appointment>()
            .WithMany()
            .HasForeignKey(x => x.AppointmentId)
            .OnDelete(DeleteBehavior.Cascade);
        b.HasIndex(x => x.AppointmentId).IsUnique();
        b.HasIndex(x => x.TrackId);
        b.HasIndex(x => x.Status);
    }
}
