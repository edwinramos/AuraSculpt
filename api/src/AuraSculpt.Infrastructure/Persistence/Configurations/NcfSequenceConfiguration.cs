using AuraSculpt.Domain.Invoicing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace AuraSculpt.Infrastructure.Persistence.Configurations;

internal sealed class NcfSequenceConfiguration : IEntityTypeConfiguration<NcfSequence>
{
    public void Configure(EntityTypeBuilder<NcfSequence> b)
    {
        b.ToTable("ncf_sequences");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.Type).HasConversion<int>().HasSentinel((NcfType)0).IsRequired();
        b.Property(x => x.Current).IsRequired();
        b.Property(x => x.Start).IsRequired();
        b.Property(x => x.End).IsRequired();
        b.Property(x => x.ExpirationDate).HasColumnType("date").IsRequired();
        b.Property(x => x.IsActive).HasDefaultValue(true).IsRequired();
        b.HasOne<DgiiConfig>()
            .WithMany()
            .HasForeignKey(x => x.DgiiConfigId)
            .OnDelete(DeleteBehavior.Cascade);
        b.HasIndex(x => new { x.DgiiConfigId, x.Type }).IsUnique();
    }
}
