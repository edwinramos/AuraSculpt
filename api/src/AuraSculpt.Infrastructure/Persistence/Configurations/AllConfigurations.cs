using AuraSculpt.Domain.Appointments;
using AuraSculpt.Domain.BankAccounts;
using AuraSculpt.Domain.Cabins;
using AuraSculpt.Domain.Invoicing;
using AuraSculpt.Domain.Inventory;
using AuraSculpt.Domain.Patients;
using AuraSculpt.Domain.Purchases;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace AuraSculpt.Infrastructure.Persistence.Configurations;

internal sealed class BankAccountConfiguration : IEntityTypeConfiguration<BankAccount>
{
    public void Configure(EntityTypeBuilder<BankAccount> b)
    {
        b.ToTable("bank_accounts");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.BankName).HasMaxLength(100).IsRequired();
        b.Property(x => x.AccountNumber).HasMaxLength(50).IsRequired();
        b.Property(x => x.AccountType).HasMaxLength(40).IsRequired();
        b.Property(x => x.HolderName).HasMaxLength(120).IsRequired();
        b.Property(x => x.HolderDocument).HasMaxLength(30).IsRequired();
        b.Property(x => x.Currency).HasConversion<string>().HasMaxLength(10);
    }
}

internal sealed class PatientConfiguration : IEntityTypeConfiguration<Patient>
{
    public void Configure(EntityTypeBuilder<Patient> b)
    {
        b.ToTable("patients");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.DocumentId).HasMaxLength(30).IsRequired();
        b.Property(x => x.FullName).HasMaxLength(150).IsRequired();
        b.Property(x => x.WhatsAppPhone).HasMaxLength(30).IsRequired();
        b.Property(x => x.Email).HasMaxLength(150);
        b.HasIndex(x => x.DocumentId).IsUnique();
    }
}

internal sealed class EmailOtpConfiguration : IEntityTypeConfiguration<EmailOtp>
{
    public void Configure(EntityTypeBuilder<EmailOtp> b)
    {
        b.ToTable("email_otps");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.Purpose).HasConversion<string>().HasMaxLength(20).HasDefaultValue(OtpPurpose.Login).HasSentinel((OtpPurpose)0).IsRequired();
        b.Property(x => x.Phone).HasMaxLength(30).IsRequired();
        b.Property(x => x.Email).HasMaxLength(150).IsRequired();
        b.Property(x => x.CodeHash).HasMaxLength(64).IsRequired();
        b.Property(x => x.ExpiresAt).HasColumnType("timestamp with time zone").IsRequired();
        b.Property(x => x.ConsumedAt).HasColumnType("timestamp with time zone");
        b.Property(x => x.FailedAttempts).HasDefaultValue(0).IsRequired();
        b.HasOne<Patient>()
            .WithMany()
            .HasForeignKey(x => x.PatientId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Cascade);
        b.HasIndex(x => new { x.Phone, x.Email, x.CreatedAt });
    }
}

internal sealed class MedicalSupplyConfiguration : IEntityTypeConfiguration<MedicalSupply>
{
    public void Configure(EntityTypeBuilder<MedicalSupply> b)
    {
        b.ToTable("medical_supplies");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.Code).HasMaxLength(10).IsRequired();
        b.Property(x => x.Name).HasMaxLength(150).IsRequired();
        b.Property(x => x.Category).HasConversion<string>().HasMaxLength(40);
        b.Property(x => x.UnitName).HasMaxLength(30);
        b.Property(x => x.StorageLocation).HasMaxLength(60);
        b.Property(x => x.PreferredSupplier).HasMaxLength(120);
        b.Property(x => x.CurrentLotNumber).HasMaxLength(50);
        b.Property(x => x.StockQuantity).HasPrecision(10, 2);
        b.Property(x => x.MinStockThreshold).HasPrecision(10, 2);
        b.Property(x => x.UnitCostUsd).HasPrecision(12, 2);
        b.Property(x => x.PatientPriceUsd).HasPrecision(12, 2);
        b.HasIndex(x => x.Code);
    }
}

internal sealed class SupplierPurchaseConfiguration : IEntityTypeConfiguration<SupplierPurchase>
{
    public void Configure(EntityTypeBuilder<SupplierPurchase> b)
    {
        b.ToTable("supplier_purchases");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.SupplierName).HasMaxLength(150).IsRequired();
        b.Property(x => x.InvoiceNumber).HasMaxLength(50).IsRequired();
        b.Property(x => x.PaymentTerm).HasConversion<string>().HasMaxLength(30);
        b.Property(x => x.PaymentStatus).HasConversion<string>().HasMaxLength(30);
        b.Property(x => x.Currency).HasMaxLength(10);
        b.Property(x => x.Subtotal).HasPrecision(12, 2);
        b.Property(x => x.TaxItbis).HasPrecision(12, 2);
        b.Property(x => x.Total).HasPrecision(12, 2);
        b.Property(x => x.InvoicePhotoUrl).HasMaxLength(500);

        b.HasMany(x => x.Items)
            .WithOne()
            .HasForeignKey(i => i.SupplierPurchaseId)
            .OnDelete(DeleteBehavior.Cascade);
        b.Navigation(x => x.Items).UsePropertyAccessMode(PropertyAccessMode.Field);
    }
}

internal sealed class SupplierPurchaseItemConfiguration : IEntityTypeConfiguration<SupplierPurchaseItem>
{
    public void Configure(EntityTypeBuilder<SupplierPurchaseItem> b)
    {
        b.ToTable("supplier_purchase_items");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.SupplyName).HasMaxLength(150).IsRequired();
        b.Property(x => x.LotNumber).HasMaxLength(50).IsRequired();
        b.Property(x => x.Quantity).HasPrecision(10, 2);
        b.Property(x => x.UnitCost).HasPrecision(12, 2);
        b.Property(x => x.Subtotal).HasPrecision(12, 2);
    }
}

internal sealed class AppointmentConfiguration : IEntityTypeConfiguration<Appointment>
{
    public void Configure(EntityTypeBuilder<Appointment> b)
    {
        b.ToTable("appointments");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.Code).HasMaxLength(30).IsRequired();
        b.Property(x => x.CabinName).HasMaxLength(40).IsRequired();
        b.Property(x => x.Status).HasConversion<string>().HasMaxLength(30);
        b.Property(x => x.TotalPriceDop).HasPrecision(12, 2);
        b.Property(x => x.DepositAmountDop).HasPrecision(12, 2);
        b.Property(x => x.DepositBankName).HasMaxLength(80);
        b.Property(x => x.DepositReference).HasMaxLength(60);
        b.Property(x => x.DepositVoucherUrl).HasMaxLength(500);
        b.Property(x => x.BalanceAmountDop).HasPrecision(12, 2);
        b.Property(x => x.BalancePaymentMethod).HasConversion<string>().HasMaxLength(30);
        b.Property(x => x.RequiredPreOpLabs).HasMaxLength(1000);
        b.Property(x => x.PreOpLabsUrl).HasMaxLength(500);
        b.HasIndex(x => x.ScheduledAt);

        b.HasMany(x => x.SuppliesUsed)
            .WithOne()
            .HasForeignKey(u => u.AppointmentId)
            .OnDelete(DeleteBehavior.Cascade);
        b.Navigation(x => x.SuppliesUsed).UsePropertyAccessMode(PropertyAccessMode.Field);
    }
}

internal sealed class AppointmentVoucherConfiguration : IEntityTypeConfiguration<AppointmentVoucher>
{
    public void Configure(EntityTypeBuilder<AppointmentVoucher> b)
    {
        b.ToTable("appointment_vouchers");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.FileName).HasMaxLength(255).IsRequired();
        b.Property(x => x.ContentType).HasMaxLength(60).IsRequired();
        b.Property(x => x.Data).IsRequired();
        b.HasIndex(x => x.AppointmentId).IsUnique();
    }
}

internal sealed class AppointmentSupplyUsageConfiguration : IEntityTypeConfiguration<AppointmentSupplyUsage>
{
    public void Configure(EntityTypeBuilder<AppointmentSupplyUsage> b)
    {
        b.ToTable("appointment_supply_usages");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.SupplyName).HasMaxLength(150).IsRequired();
        b.Property(x => x.LotNumber).HasMaxLength(50).IsRequired();
        b.Property(x => x.QuantityUsed).HasPrecision(10, 2);
        b.Property(x => x.UnitCostUsd).HasPrecision(12, 2);
    }
}

internal sealed class ClinicCabinConfiguration : IEntityTypeConfiguration<ClinicCabin>
{
    public void Configure(EntityTypeBuilder<ClinicCabin> b)
    {
        b.ToTable("cabins");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.Name).HasMaxLength(60).IsRequired();
        b.Property(x => x.Description).HasMaxLength(250);
        b.HasIndex(x => x.Name).IsUnique();
    }
}
