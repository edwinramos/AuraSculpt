using AuraSculpt.Domain.Treatments;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace AuraSculpt.Infrastructure.Persistence.Configurations;

internal sealed class TreatmentConfiguration : IEntityTypeConfiguration<Treatment>
{
    public void Configure(EntityTypeBuilder<Treatment> b)
    {
        b.ToTable("treatments");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.Name).HasMaxLength(150).IsRequired();
        b.Property(x => x.Description).HasMaxLength(1000);
        b.Property(x => x.Category).HasMaxLength(80).IsRequired();
        b.Property(x => x.PriceDop).HasPrecision(12, 2);
        b.Property(x => x.DefaultPreOpLabs).HasMaxLength(1000);
        b.HasIndex(x => x.Name);
    }
}

internal sealed class ProcedureCategoryConfiguration : IEntityTypeConfiguration<ProcedureCategory>
{
    public void Configure(EntityTypeBuilder<ProcedureCategory> b)
    {
        b.ToTable("procedure_categories");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.Name).HasMaxLength(80).IsRequired();
        b.HasIndex(x => x.Name).IsUnique();
    }
}
