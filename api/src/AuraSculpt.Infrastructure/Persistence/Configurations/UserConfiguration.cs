using AuraSculpt.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace AuraSculpt.Infrastructure.Persistence.Configurations;

public class UserConfiguration : IEntityTypeConfiguration<Domain.Users.User>
{
    public void Configure(EntityTypeBuilder<Domain.Users.User> builder)
    {
        builder.ToTable("Users");

        builder.HasKey(u => u.Id);

        builder.Property(u => u.DocumentId)
            .IsRequired()
            .HasMaxLength(50);

        builder.Property(u => u.FullName)
            .IsRequired()
            .HasMaxLength(150);

        builder.Property(u => u.Email)
            .HasMaxLength(254);

        builder.Property(u => u.PasswordHash)
            .IsRequired()
            .HasMaxLength(256);

        builder.Property(u => u.Role)
            .HasConversion<string>()
            .IsRequired();

        builder.Property(u => u.IsActive)
            .IsRequired();

        builder.HasIndex(u => u.DocumentId).IsUnique();
    }
}
