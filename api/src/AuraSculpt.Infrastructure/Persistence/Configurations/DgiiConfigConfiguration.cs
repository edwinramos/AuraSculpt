using AuraSculpt.Domain.Invoicing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace AuraSculpt.Infrastructure.Persistence.Configurations;

internal sealed class DgiiConfigConfiguration : IEntityTypeConfiguration<DgiiConfig>
{
    public void Configure(EntityTypeBuilder<DgiiConfig> b)
    {
        b.ToTable("dgii_configs");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.Rnc).HasMaxLength(11).IsRequired();
        b.Property(x => x.RazonSocial).HasMaxLength(150).IsRequired();
        b.Property(x => x.NombreComercial).HasMaxLength(150).IsRequired();
        b.Property(x => x.ApiKeyEncrypted).HasMaxLength(500).IsRequired();
        b.Property(x => x.ApiSecretEncrypted).HasMaxLength(500).IsRequired();
        b.Property(x => x.CertificatePfxEncrypted).IsRequired();
        b.Property(x => x.CertificatePasswordEncrypted).HasMaxLength(500).IsRequired();
        b.Property(x => x.Environment).HasConversion<int>().HasSentinel((DgiiEnvironment)0).IsRequired();
        b.Property(x => x.WebhookUrl).HasMaxLength(500);
        b.Property(x => x.IsActive).HasDefaultValue(true).IsRequired();
        b.HasIndex(x => x.Rnc).IsUnique();
    }
}
