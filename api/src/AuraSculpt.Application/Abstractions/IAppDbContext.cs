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

namespace AuraSculpt.Application.Abstractions;

public interface IAppDbContext
{
    DbSet<Treatment> Treatments { get; }
    DbSet<ProcedureCategory> ProcedureCategories { get; }
    DbSet<BankAccount> BankAccounts { get; }
    DbSet<ClinicCabin> Cabins { get; }
    DbSet<Patient> Patients { get; }
    DbSet<EmailOtp> EmailOtps { get; }
    DbSet<Appointment> Appointments { get; }
    DbSet<AppointmentVoucher> AppointmentVouchers { get; }
    DbSet<AppointmentSupplyUsage> AppointmentSupplyUsages { get; }
    DbSet<MedicalSupply> MedicalSupplies { get; }
    DbSet<SupplierPurchase> SupplierPurchases { get; }
    DbSet<SupplierPurchaseItem> SupplierPurchaseItems { get; }
    DbSet<User> Users { get; }
    DbSet<DgiiConfig> DgiiConfigs { get; }
    DbSet<NcfSequence> NcfSequences { get; }
    DbSet<DgiiSubmission> DgiiSubmissions { get; }
    DbSet<ClinicSettings> ClinicSettings { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
