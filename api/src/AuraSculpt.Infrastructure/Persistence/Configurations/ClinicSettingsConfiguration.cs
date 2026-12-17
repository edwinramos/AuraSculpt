using AuraSculpt.Domain.Settings;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace AuraSculpt.Infrastructure.Persistence.Configurations;

internal sealed class ClinicSettingsConfiguration : IEntityTypeConfiguration<ClinicSettings>
{
    public void Configure(EntityTypeBuilder<ClinicSettings> b)
    {
        b.ToTable("clinic_settings");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.ClinicName).HasMaxLength(120).IsRequired();
        b.Property(x => x.ClinicSubtitle).HasMaxLength(160).IsRequired();
        b.Property(x => x.DirectorName).HasMaxLength(120).IsRequired();
        b.Property(x => x.SpecialtyLabel).HasMaxLength(120).IsRequired();
        b.Property(x => x.CityCountry).HasMaxLength(120).IsRequired();
        b.Property(x => x.Address).HasMaxLength(250);
        b.Property(x => x.Phone).HasMaxLength(40);
        b.Property(x => x.Email).HasMaxLength(150);
        b.Property(x => x.Rnc).HasMaxLength(20);
        b.Property(x => x.PatientPortalSubtitle).HasMaxLength(120).IsRequired();
    }
}
