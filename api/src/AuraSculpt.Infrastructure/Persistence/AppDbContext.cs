using AuraSculpt.Application.Abstractions;
using AuraSculpt.Domain.Appointments;
using AuraSculpt.Domain.BankAccounts;
using AuraSculpt.Domain.Cabins;
using AuraSculpt.Domain.Invoicing;
using AuraSculpt.Domain.Inventory;
using AuraSculpt.Domain.Patients;
using AuraSculpt.Domain.Purchases;
using AuraSculpt.Domain.Settings;
using AuraSculpt.Domain.Treatments;
using AuraSculpt.Domain.Users;
using Microsoft.EntityFrameworkCore;

namespace AuraSculpt.Infrastructure.Persistence;

public sealed class AppDbContext(DbContextOptions<AppDbContext> options)
    : DbContext(options), IAppDbContext
{
    public DbSet<Treatment> Treatments => Set<Treatment>();
    public DbSet<ProcedureCategory> ProcedureCategories => Set<ProcedureCategory>();
    public DbSet<BankAccount> BankAccounts => Set<BankAccount>();
    public DbSet<ClinicCabin> Cabins => Set<ClinicCabin>();
    public DbSet<Patient> Patients => Set<Patient>();
    public DbSet<EmailOtp> EmailOtps => Set<EmailOtp>();
    public DbSet<Appointment> Appointments => Set<Appointment>();
    public DbSet<AppointmentVoucher> AppointmentVouchers => Set<AppointmentVoucher>();
    public DbSet<AppointmentSupplyUsage> AppointmentSupplyUsages => Set<AppointmentSupplyUsage>();
    public DbSet<MedicalSupply> MedicalSupplies => Set<MedicalSupply>();
    public DbSet<SupplierPurchase> SupplierPurchases => Set<SupplierPurchase>();
    public DbSet<SupplierPurchaseItem> SupplierPurchaseItems => Set<SupplierPurchaseItem>();
    public DbSet<User> Users => Set<User>();
    public DbSet<AuditEvent> AuditEvents => Set<AuditEvent>();
    public DbSet<DgiiConfig> DgiiConfigs => Set<DgiiConfig>();
    public DbSet<NcfSequence> NcfSequences => Set<NcfSequence>();
    public DbSet<DgiiSubmission> DgiiSubmissions => Set<DgiiSubmission>();
    public DbSet<ClinicSettings> ClinicSettings => Set<ClinicSettings>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
    }
}
