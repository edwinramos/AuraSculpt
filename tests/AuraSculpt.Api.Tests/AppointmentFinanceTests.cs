using System.Net;
using System.Net.Http.Json;
using AuraSculpt.Api.Tests.Infrastructure;
using AuraSculpt.Application.Appointments;
using AuraSculpt.Application.Finance;
using AuraSculpt.Application.Inventory;
using AuraSculpt.Domain.Appointments;
using AuraSculpt.Domain.Cabins;
using AuraSculpt.Domain.Inventory;
using AuraSculpt.Domain.Treatments;
using AuraSculpt.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace AuraSculpt.Api.Tests;

[Collection("ApiTests")]
public sealed class AppointmentFinanceTests : ApiTestBase
{
    public AppointmentFinanceTests(DatabaseFixture db) : base(db) { }

    [Fact]
    public async Task Appointment_Deposit_Complete_Stock_And_Ledger()
    {
        await SeedAdminAsync();
        var token = await LoginAsync(TestConfig.AdminDocument, TestConfig.AdminPassword);
        Client.DefaultRequestHeaders.Authorization = new("Bearer", token);

        var (treatmentId, supplyId) = await SetupScenarioAsync();

        var create = await Client.PostAsJsonAsync("/api/appointments", new
        {
            patientDocumentId = "001-0000001-0",
            patientFullName = "Paciente Test",
            patientWhatsAppPhone = "18295550001",
            patientEmail = "paciente@test.local",
            acceptedPrivacyLaw17213 = true,
            allowsSocialMediaPhotos = false,
            treatmentId,
            scheduledAt = "2026-12-15T12:00:00Z",
            cabinName = "Cabina Test",
            depositBankName = "Banco Test",
            depositReference = "ABONO-001",
            depositVoucherUrl = "https://example.com/vouchers/abono-001.pdf"
        });
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);

        var appointment = await ReadAsync<AppointmentDto>(create);
        Assert.Equal(AppointmentStatus.DepositUnderReview, appointment.Status);
        Assert.Equal(10000m, appointment.TotalPriceDop);
        Assert.Equal(5000m, appointment.DepositAmountDop);
        Assert.Equal(5000m, appointment.BalanceAmountDop);
        Assert.False(appointment.IsDepositVerified);
        Assert.False(appointment.IsBalancePaid);

        var verify = await Client.PostAsJsonAsync($"/api/appointments/{appointment.Id}/verify-deposit", new
        {
            depositBankName = "Banco Test",
            depositReference = "ABONO-001"
        });
        Assert.Equal(HttpStatusCode.OK, verify.StatusCode);
        var verified = await ReadAsync<AppointmentDto>(verify);
        Assert.True(verified.IsDepositVerified);
        Assert.Equal(AppointmentStatus.Confirmed, verified.Status);

        var complete = await Client.PostAsJsonAsync($"/api/appointments/{appointment.Id}/complete", new
        {
            balancePaymentMethod = "Cash",
            suppliesConsumed = new[]
            {
                new { medicalSupplyId = supplyId, quantityUsed = 2 }
            }
        });
        Assert.Equal(HttpStatusCode.OK, complete.StatusCode);
        var completed = await ReadAsync<AppointmentDto>(complete);
        Assert.Equal(AppointmentStatus.Completed, completed.Status);
        Assert.True(completed.IsBalancePaid);
        Assert.Equal("Cash", completed.BalancePaymentMethod?.ToString());
        Assert.Contains(completed.SuppliesUsed, u => u.QuantityUsed == 2m);

        var supplies = await ReadAsync<List<MedicalSupplyDto>>(await Client.GetAsync("/api/inventory/supplies"));
        var supply = supplies.Single(s => s.Id == supplyId);
        Assert.Equal(3m, supply.StockQuantity);

        var ledger = await ReadAsync<DailyFinancialLedgerDto>(
            await Client.GetAsync("/api/finance/daily-ledger?date=2026-12-15"));
        Assert.Equal(5000m, ledger.TotalVerifiedDepositsDop);
        Assert.Equal(5000m, ledger.TotalSettledBalancesDop);
        Assert.Equal(10000m, ledger.TotalBilledTodayDop);
        Assert.Equal(2m, ledger.TotalVialsConsumed);
        Assert.Equal(20m, ledger.TotalSuppliesCostUsd);
        Assert.Contains(ledger.Movements, m => m.MovementType == CashMovementType.Deposit50 && m.AmountDop == 5000m);
        Assert.Contains(ledger.Movements, m => m.MovementType == CashMovementType.BalanceSettlement && m.AmountDop == 5000m);
    }

    [Fact]
    public async Task Appointment_UnknownTreatment_Returns400()
    {
        await SeedAdminAsync();
        var token = await LoginAsync(TestConfig.AdminDocument, TestConfig.AdminPassword);
        Client.DefaultRequestHeaders.Authorization = new("Bearer", token);

        var response = await Client.PostAsJsonAsync("/api/appointments", new
        {
            patientDocumentId = "002-0000002-0",
            patientFullName = "Paciente Test 2",
            patientWhatsAppPhone = "18295550002",
            patientEmail = "paciente2@test.local",
            acceptedPrivacyLaw17213 = true,
            allowsSocialMediaPhotos = false,
            treatmentId = Guid.Empty,
            scheduledAt = "2026-12-16T12:00:00Z",
            cabinName = "Cabina Test"
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    private async Task<(Guid TreatmentId, Guid SupplyId)> SetupScenarioAsync()
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var cabin = ClinicCabin.Create("Cabina Test", "Cabina de prueba");
        var treatment = Treatment.Create(
            "Tratamiento Test",
            "Descripción de prueba",
            "Consulta / Evaluación",
            30,
            0,
            10000m,
            depositPercentage: 50);
        var supply = MedicalSupply.Create(
            "TEST01",
            "Insumo Test",
            SupplyCategory.HyaluronicAcid,
            "vial",
            "Refrigerador A",
            null,
            "LOT-1",
            new DateOnly(2027, 12, 31),
            5,
            1,
            10m,
            20m);

        db.AddRange(cabin, treatment, supply);
        await db.SaveChangesAsync();
        return (treatment.Id, supply.Id);
    }
}