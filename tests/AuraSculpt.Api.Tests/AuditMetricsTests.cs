using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using AuraSculpt.Api.Tests.Infrastructure;
using AuraSculpt.Application.Appointments;
using AuraSculpt.Application.PatientPortal;
using AuraSculpt.Application.Purchases;
using AuraSculpt.Domain.Cabins;
using AuraSculpt.Domain.Inventory;
using AuraSculpt.Domain.Treatments;
using AuraSculpt.Domain.Users;
using AuraSculpt.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace AuraSculpt.Api.Tests;

[Collection("ApiTests")]
public sealed class AuditMetricsTests : ApiTestBase
{
    public AuditMetricsTests(DatabaseFixture db) : base(db) { }

    [Fact]
    public async Task Audit_Records_Appointment_Lifecycle_With_Admin_Actor()
    {
        await SeedAdminAsync();
        var token = await LoginAsync(TestConfig.AdminDocument, TestConfig.AdminPassword);
        Client.DefaultRequestHeaders.Authorization = new("Bearer", token);
        var admin = await AdminUserAsync();
        var (treatmentId, supplyId) = await SetupAppointmentScenarioAsync();

        var create = await Client.PostAsJsonAsync("/api/appointments", new
        {
            patientDocumentId = "001-0000001-0",
            patientFullName = "Paciente Audit",
            patientWhatsAppPhone = "18295550001",
            patientEmail = "paciente-audit@test.local",
            acceptedPrivacyLaw17213 = true,
            allowsSocialMediaPhotos = false,
            treatmentId,
            scheduledAt = "2026-12-15T12:00:00Z",
            cabinName = "Cabina Test",
            depositBankName = "Banco Test",
            depositReference = "ABONO-AUDIT",
            depositVoucherUrl = "https://example.com/vouchers/abono-audit.pdf"
        });
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var appointment = await ReadAsync<AppointmentDto>(create);

        var verify = await Client.PostAsJsonAsync($"/api/appointments/{appointment.Id}/verify-deposit", new
        {
            depositBankName = "Banco Test",
            depositReference = "ABONO-AUDIT"
        });
        Assert.Equal(HttpStatusCode.OK, verify.StatusCode);

        var complete = await Client.PostAsJsonAsync($"/api/appointments/{appointment.Id}/complete", new
        {
            balancePaymentMethod = "Cash",
            suppliesConsumed = new[]
            {
                new { medicalSupplyId = supplyId, quantityUsed = 2 }
            }
        });
        Assert.Equal(HttpStatusCode.OK, complete.StatusCode);

        var audits = await AuditAsync();
        Assert.Contains(audits, a =>
            a.Action == "Auth.LoginSucceeded" &&
            a.EntityType == "User" &&
            a.EntityId == admin.Id &&
            a.ActorId == admin.Id.ToString() &&
            a.ActorRole == "Admin");

        Assert.Contains(audits, a =>
            a.Action == "Appointment.Created" &&
            a.EntityType == "Appointment" &&
            a.EntityId == appointment.Id &&
            a.ActorId == admin.Id.ToString());

        var appointmentUpdates = audits
            .Where(a => a.Action == "Appointment.Updated" && a.EntityId == appointment.Id)
            .ToList();
        Assert.NotEmpty(appointmentUpdates);
        Assert.Contains(appointmentUpdates, a => (a.MetadataJson ?? "").Contains("IsDepositVerified"));
        Assert.Contains(appointmentUpdates, a => (a.MetadataJson ?? "").Contains("IsBalancePaid"));

        Assert.Contains(audits, a =>
            a.Action == "AppointmentSupplyUsage.Created" &&
            a.ActorId == admin.Id.ToString());

        Assert.Contains(audits, a =>
            a.Action == "MedicalSupply.Updated" &&
            a.EntityId == supplyId &&
            a.ActorId == admin.Id.ToString());

        Assert.DoesNotContain(audits, a => (a.MetadataJson ?? "").Contains(TestConfig.AdminPassword));
        Assert.DoesNotContain(audits, a => (a.MetadataJson ?? "").Contains("paciente-audit@test.local"));
    }

    [Fact]
    public async Task Audit_Records_Purchase_Cycle_With_Admin_Actor()
    {
        await SeedAdminAsync();
        var token = await LoginAsync(TestConfig.AdminDocument, TestConfig.AdminPassword);
        Client.DefaultRequestHeaders.Authorization = new("Bearer", token);
        var admin = await AdminUserAsync();
        var supplyId = await CreateSupplyAsync("AUD-PURCH", 0);

        var create = await Client.PostAsJsonAsync("/api/purchases", new
        {
            supplierName = "Proveedor Audit",
            invoiceNumber = "INV-AUDIT",
            purchaseDate = "2026-12-15",
            paymentTerm = "Credit30Days",
            dueDate = (DateOnly?)null,
            currency = "DOP",
            applyItbis = true,
            invoicePhotoUrl = (string?)null,
            items = new[]
            {
                new
                {
                    medicalSupplyId = supplyId,
                    lotNumber = "LOT-AUDIT",
                    expiryDate = "2027-12-31",
                    quantity = 4,
                    unitCost = 10m
                }
            }
        });
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var purchase = await ReadAsync<SupplierPurchaseDto>(create);

        var paid = await Client.PostAsync($"/api/purchases/{purchase.Id}/mark-paid", null);
        Assert.Equal(HttpStatusCode.OK, paid.StatusCode);

        var audits = await AuditAsync();
        Assert.Contains(audits, a =>
            a.Action == "SupplierPurchase.Created" &&
            a.EntityId == purchase.Id &&
            a.ActorId == admin.Id.ToString());

        Assert.Contains(audits, a =>
            a.Action == "SupplierPurchaseItem.Created" &&
            a.ActorId == admin.Id.ToString());

        Assert.Contains(audits, a =>
            a.Action == "MedicalSupply.Updated" &&
            a.EntityId == supplyId &&
            a.ActorId == admin.Id.ToString());

        Assert.Contains(audits, a =>
            a.Action == "SupplierPurchase.Updated" &&
            a.EntityId == purchase.Id &&
            a.ActorId == admin.Id.ToString());
    }

    [Fact]
    public async Task Audit_Logs_Otp_Failed_Login_And_Exposes_Prometheus()
    {
        var badLogin = await Client.PostAsJsonAsync("/api/auth/login", new
        {
            documentId = TestConfig.AdminDocument,
            password = "wrong-password"
        });
        Assert.Equal(HttpStatusCode.Unauthorized, badLogin.StatusCode);

        var (treatmentId, _) = await SetupAppointmentScenarioAsync();
        var scheduledAt = DateTimeOffset.UtcNow.Date.AddDays(3).AddHours(14);
        var phone = "18295550003";
        var email = "otp-audit@test.local";
        var request = await Client.PostAsJsonAsync("/api/patient-portal/auth/register/otp/request", new
        {
            fullName = "Paciente OTP",
            phone,
            documentId = (string?)null,
            email,
            acceptedPrivacyLaw17213 = true,
            allowsSocialMediaPhotos = false,
            treatmentId,
            scheduledAt,
            depositBankName = "Banco Test",
            hasVoucher = false
        });
        var requestBody = await request.Content.ReadAsStringAsync();
        Assert.True(request.StatusCode == HttpStatusCode.OK, requestBody);

        var code = Emails.LatestCode();
        Assert.False(string.IsNullOrWhiteSpace(code));

        var wrongCode = code == "000000" ? "111111" : "000000";
        using var wrongForm = BuildRegisterVerifyForm(
            "Paciente OTP", phone, null, email, true, false, wrongCode, treatmentId, scheduledAt, "Banco Test");
        var wrong = await Client.PostAsync("/api/patient-portal/auth/register/verify", wrongForm);
        Assert.Equal(HttpStatusCode.BadRequest, wrong.StatusCode);

        await using (var scope = Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var otp = await db.EmailOtps
                .SingleAsync(o => o.Phone == phone && o.Email == email && o.ConsumedAt == null);
            await using var auditScope = Factory.Services.CreateAsyncScope();
            var auditDb = auditScope.ServiceProvider.GetRequiredService<AppDbContext>();
            var failed = await auditDb.AuditEvents
                .SingleAsync(a => a.Action == "Portal.OtpVerificationFailed" && a.EntityId == otp.Id);
            Assert.Equal("Failure", failed.Outcome);
            Assert.Equal("Warning", failed.Severity);
            Assert.Contains("invalid_code", failed.MetadataJson);
        }

        using var verifyForm = BuildRegisterVerifyForm(
            "Paciente OTP", phone, null, email, true, false, code!, treatmentId, scheduledAt, "Banco Test");
        var verify = await Client.PostAsync("/api/patient-portal/auth/register/verify", verifyForm);
        Assert.Equal(HttpStatusCode.Created, verify.StatusCode);

        var patientId = await PatientIdByEmailAsync(email);

        var audits = await AuditAsync();
        Assert.Contains(audits, a =>
            a.Action == "Portal.OtpRequested" &&
            a.Outcome == "Success" &&
            a.ActorRole == "Patient" &&
            a.ActorName == "Paciente OTP");

        Assert.Contains(audits, a =>
            a.Action == "Portal.OtpVerificationFailed" &&
            a.Outcome == "Failure");

        Assert.Contains(audits, a =>
            a.Action == "Portal.OtpVerified" &&
            a.Outcome == "Success" &&
            a.ActorRole == "Patient" &&
            a.ActorId == patientId.ToString());

        var metrics = await Client.GetStringAsync("/metrics");
        Assert.False(string.IsNullOrWhiteSpace(metrics));
        Assert.Contains("login_attempts", metrics);
        Assert.Contains("otp_requests", metrics);
        Assert.Contains("otp_verifications", metrics);
        Assert.Contains("http_server", metrics);
    }

    [Fact]
    public async Task Audit_Logs_Staff_View_Of_Patient_Voucher()
    {
        await SeedAdminAsync();
        var adminToken = await LoginAsync(TestConfig.AdminDocument, TestConfig.AdminPassword);
        var adminUser = await AdminUserAsync();
        var admin = Factory.CreateClient();
        admin.DefaultRequestHeaders.Authorization = new("Bearer", adminToken);

        var (treatmentId, _) = await SetupAppointmentScenarioAsync();
        var firstScheduledAt = DateTimeOffset.UtcNow.Date.AddDays(3).AddHours(14);
        var phone = "18295550004";
        var email = "otp-voucher@test.local";
        var documentId = "002-0000002-0";
        var request = await Client.PostAsJsonAsync("/api/patient-portal/auth/register/otp/request", new
        {
            fullName = "Paciente Voucher",
            phone,
            documentId,
            email,
            acceptedPrivacyLaw17213 = true,
            allowsSocialMediaPhotos = false,
            treatmentId,
            scheduledAt = firstScheduledAt,
            depositBankName = "Banco Test",
            hasVoucher = false
        });
        Assert.Equal(HttpStatusCode.OK, request.StatusCode);

        var code = Emails.LatestCode();
        Assert.False(string.IsNullOrWhiteSpace(code));

        using var verifyForm = BuildRegisterVerifyForm(
            "Paciente Voucher", phone, documentId, email, true, false, code!, treatmentId, firstScheduledAt, "Banco Test");
        var verify = await Client.PostAsync("/api/patient-portal/auth/register/verify", verifyForm);
        Assert.Equal(HttpStatusCode.Created, verify.StatusCode);
        var session = await ReadAsync<RegisterAndBookResultDto>(verify);

        var patientClient = Factory.CreateClient();
        patientClient.DefaultRequestHeaders.Authorization = new("Bearer", session.Token);

        var create = await admin.PostAsJsonAsync("/api/appointments", new
        {
            patientDocumentId = documentId,
            patientFullName = "Paciente Voucher",
            patientWhatsAppPhone = phone,
            patientEmail = email,
            acceptedPrivacyLaw17213 = true,
            allowsSocialMediaPhotos = false,
            treatmentId,
            scheduledAt = DateTimeOffset.UtcNow.Date.AddDays(5).AddHours(16),
            cabinName = "Cabina Test",
            depositBankName = "Banco Test",
            depositReference = "ABONO-VOUCHER",
            depositVoucherUrl = "https://example.com/vouchers/abono.pdf"
        });
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var appointment = await ReadAsync<AppointmentDto>(create);

        byte[] voucherBytes = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x00];
        var form = new MultipartFormDataContent();
        var file = new ByteArrayContent(voucherBytes);
        file.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        form.Add(file, "file", "voucher.png");
        var upload = await patientClient.PostAsync($"/api/patient-portal/appointments/{appointment.Id}/voucher", form);
        Assert.Equal(HttpStatusCode.OK, upload.StatusCode);

        var get = await admin.GetAsync($"/api/appointments/{appointment.Id}/voucher");
        Assert.Equal(HttpStatusCode.OK, get.StatusCode);
        Assert.Equal(voucherBytes, await get.Content.ReadAsByteArrayAsync());

        var audits = await AuditAsync();
        var read = Assert.Single(audits, a =>
            a.Action == "Appointment.VoucherViewed" &&
            a.EntityId == appointment.Id &&
            a.ActorId == adminUser.Id.ToString());
        Assert.Equal("Appointment", read.EntityType);
        using var metadata = JsonDocument.Parse(read.MetadataJson ?? "{}");
        Assert.Equal("staff", metadata.RootElement.GetProperty("channel").GetString());
    }

    private static MultipartFormDataContent BuildRegisterVerifyForm(
        string fullName,
        string phone,
        string? documentId,
        string email,
        bool acceptedPrivacy,
        bool allowsPhotos,
        string code,
        Guid treatmentId,
        DateTimeOffset scheduledAt,
        string? depositBankName)
    {
        var form = new MultipartFormDataContent();
        form.Add(new StringContent(fullName), "fullName");
        form.Add(new StringContent(phone), "phone");
        if (!string.IsNullOrWhiteSpace(documentId))
            form.Add(new StringContent(documentId), "documentId");
        form.Add(new StringContent(email), "email");
        form.Add(new StringContent(acceptedPrivacy ? "true" : "false"), "acceptedPrivacyLaw17213");
        form.Add(new StringContent(allowsPhotos ? "true" : "false"), "allowsSocialMediaPhotos");
        form.Add(new StringContent(code), "code");
        form.Add(new StringContent(treatmentId.ToString()), "treatmentId");
        form.Add(new StringContent(scheduledAt.ToString("O")), "scheduledAt");
        if (!string.IsNullOrWhiteSpace(depositBankName))
            form.Add(new StringContent(depositBankName), "depositBankName");
        return form;
    }

    private async Task<Guid> PatientIdByEmailAsync(string email)
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var patient = await db.Patients.SingleAsync(p => p.Email == email);
        return patient.Id;
    }

    private async Task<User> AdminUserAsync()
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return await db.Users.SingleAsync(u => u.DocumentId == TestConfig.AdminDocument);
    }

    private async Task<Guid> CreateSupplyAsync(string code, decimal stock)
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var supply = MedicalSupply.Create(
            code,
            "Insumo Audit",
            SupplyCategory.HyaluronicAcid,
            "vial",
            "Refrigerador A",
            null,
            "LOT-AUDIT",
            new DateOnly(2027, 12, 31),
            stock,
            1,
            10m,
            20m);
        db.MedicalSupplies.Add(supply);
        await db.SaveChangesAsync();
        return supply.Id;
    }

    private async Task<(Guid TreatmentId, Guid SupplyId)> SetupAppointmentScenarioAsync()
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var cabin = ClinicCabin.Create("Cabina Test", "Cabina de prueba");
        var treatment = Treatment.Create(
            "Tratamiento Audit",
            "Descripción de prueba",
            "Consulta / Evaluación",
            30,
            0,
            10000m,
            depositPercentage: 50);
        var supply = MedicalSupply.Create(
            "TEST-AUD",
            "Insumo Audit",
            SupplyCategory.HyaluronicAcid,
            "vial",
            "Refrigerador A",
            null,
            "LOT-AUDIT",
            new DateOnly(2027, 12, 31),
            5,
            1,
            10m,
            20m);

        db.AddRange(cabin, treatment, supply);
        await db.SaveChangesAsync();
        return (treatment.Id, supply.Id);
    }

    private async Task<List<AuditEvent>> AuditAsync()
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return await db.AuditEvents.AsNoTracking().OrderBy(a => a.OccurredAt).ToListAsync();
    }
}