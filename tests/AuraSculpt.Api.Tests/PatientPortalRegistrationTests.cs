using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using AuraSculpt.Api.Tests.Infrastructure;
using AuraSculpt.Application.PatientPortal;
using AuraSculpt.Domain.Treatments;
using AuraSculpt.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace AuraSculpt.Api.Tests;

[Collection("ApiTests")]
public sealed class PatientPortalRegistrationTests : ApiTestBase
{
    public PatientPortalRegistrationTests(DatabaseFixture db) : base(db) { }

    [Fact]
    public async Task Register_WithoutAppointment_IsRejected_And_CreatesNoPatient()
    {
        var response = await Client.PostAsJsonAsync("/api/patient-portal/auth/register/otp/request", new
        {
            fullName = "Paciente Sin Cita",
            phone = "18295550101",
            documentId = (string?)null,
            email = "sincita@test.local",
            acceptedPrivacyLaw17213 = true,
            allowsSocialMediaPhotos = false,
            treatmentId = Guid.Empty,
            scheduledAt = DateTimeOffset.UtcNow.AddDays(1),
            depositBankName = "Banco Popular",
            hasVoucher = false
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Empty(Emails.Messages);

        await using var scope = Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.Empty(await db.Patients.ToListAsync());
        Assert.Empty(await db.Appointments.ToListAsync());
    }

    [Fact]
    public async Task Register_FullDepositTreatment_WithoutVoucher_IsRejected_BeforeSendingOtp()
    {
        var treatmentId = await CreateTreatmentAsync(depositPercentage: 100);
        var scheduledAt = DateTimeOffset.UtcNow.Date.AddDays(3).AddHours(14);

        var response = await Client.PostAsJsonAsync("/api/patient-portal/auth/register/otp/request", new
        {
            fullName = "Paciente Consulta",
            phone = "18295550102",
            documentId = "001-1234567-8",
            email = "consulta@test.local",
            acceptedPrivacyLaw17213 = true,
            allowsSocialMediaPhotos = false,
            treatmentId,
            scheduledAt,
            depositBankName = "Banco Popular",
            hasVoucher = false
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Empty(Emails.Messages);
    }

    [Fact]
    public async Task Register_CreatesPatientAndAppointment_OnlyAfterOtpVerify_And_RejectsLoginVerifyBypass()
    {
        var treatmentId = await CreateTreatmentAsync(depositPercentage: 100);
        var scheduledAt = DateTimeOffset.UtcNow.Date.AddDays(4).AddHours(15);
        var phone = "18295550103";
        var email = "flujo-completo@test.local";

        var otpRequest = await Client.PostAsJsonAsync("/api/patient-portal/auth/register/otp/request", new
        {
            fullName = "Ana María López",
            phone,
            documentId = "001-7654321-0",
            email,
            acceptedPrivacyLaw17213 = true,
            allowsSocialMediaPhotos = true,
            treatmentId,
            scheduledAt,
            depositBankName = "Banco Popular",
            hasVoucher = true
        });
        Assert.Equal(HttpStatusCode.OK, otpRequest.StatusCode);

        var code = Emails.LatestCode();
        Assert.False(string.IsNullOrWhiteSpace(code));

        // Antes de verificar el OTP, no debe existir ni el paciente ni la cita en la base de datos.
        await using (var scope = Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            Assert.Empty(await db.Patients.ToListAsync());
            Assert.Empty(await db.Appointments.ToListAsync());
        }

        // Un código de registro no puede usarse en /auth/otp/verify para saltarse la creación de la cita.
        var bypassAttempt = await Client.PostAsJsonAsync("/api/patient-portal/auth/otp/verify", new
        {
            phone,
            email,
            code
        });
        Assert.Equal(HttpStatusCode.BadRequest, bypassAttempt.StatusCode);

        // Si es 100% abono y no se envía el comprobante en verify, debe fallar sin crear paciente ni cita.
        using (var missingVoucherForm = BuildVerifyForm(
            "Ana María López", phone, "001-7654321-0", email, true, true, code!, treatmentId, scheduledAt, "Banco Popular", null))
        {
            var missingVoucher = await Client.PostAsync("/api/patient-portal/auth/register/verify", missingVoucherForm);
            Assert.Equal(HttpStatusCode.BadRequest, missingVoucher.StatusCode);
        }

        byte[] voucherBytes = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x00];
        using var verifyForm = BuildVerifyForm(
            "Ana María López", phone, "001-7654321-0", email, true, true, code!, treatmentId, scheduledAt, "Banco Popular", voucherBytes);
        var verify = await Client.PostAsync("/api/patient-portal/auth/register/verify", verifyForm);
        var verifyBody = await verify.Content.ReadAsStringAsync();
        Assert.True(verify.StatusCode == HttpStatusCode.Created, verifyBody);

        var result = await ReadAsync<RegisterAndBookResultDto>(verify);
        Assert.False(string.IsNullOrWhiteSpace(result.Token));
        Assert.Equal("Ana María López", result.Patient.FullName);
        Assert.True(result.Appointment.HasUploadedVoucher);
        Assert.Equal(treatmentId, await GetAppointmentTreatmentIdAsync(result.Appointment.Id));

        // Con la sesión emitida puede consultar sus citas y ver la que creó al registrarse.
        var patientClient = Factory.CreateClient();
        patientClient.DefaultRequestHeaders.Authorization = new("Bearer", result.Token);
        var appointmentsRes = await patientClient.GetAsync("/api/patient-portal/appointments");
        appointmentsRes.EnsureSuccessStatusCode();
        var appointments = await ReadAsync<List<PatientAppointmentDto>>(appointmentsRes);
        var created = Assert.Single(appointments);
        Assert.Equal(result.Appointment.Id, created.Id);
    }

    [Fact]
    public async Task Register_ExistingPhoneWithDifferentEmail_IsRejected()
    {
        var treatmentId = await CreateTreatmentAsync(depositPercentage: 50);
        var scheduledAt = DateTimeOffset.UtcNow.Date.AddDays(3).AddHours(14);
        var phone = "18295550104";

        var firstRequest = await Client.PostAsJsonAsync("/api/patient-portal/auth/register/otp/request", new
        {
            fullName = "Paciente Original",
            phone,
            documentId = (string?)null,
            email = "original@test.local",
            acceptedPrivacyLaw17213 = true,
            allowsSocialMediaPhotos = false,
            treatmentId,
            scheduledAt,
            depositBankName = "Banco BHD",
            hasVoucher = false
        });
        Assert.Equal(HttpStatusCode.OK, firstRequest.StatusCode);

        var code = Emails.LatestCode()!;
        using var firstVerifyForm = BuildVerifyForm(
            "Paciente Original", phone, null, "original@test.local", true, false, code, treatmentId, scheduledAt, "Banco BHD", null);
        var firstVerify = await Client.PostAsync("/api/patient-portal/auth/register/verify", firstVerifyForm);
        Assert.Equal(HttpStatusCode.Created, firstVerify.StatusCode);

        Emails.Clear();
        var secondAttempt = await Client.PostAsJsonAsync("/api/patient-portal/auth/register/otp/request", new
        {
            fullName = "Intento Cambio Correo",
            phone,
            documentId = (string?)null,
            email = "otro@test.local",
            acceptedPrivacyLaw17213 = true,
            allowsSocialMediaPhotos = false,
            treatmentId,
            scheduledAt = scheduledAt.AddHours(2),
            depositBankName = "Banco BHD",
            hasVoucher = false
        });
        Assert.Equal(HttpStatusCode.BadRequest, secondAttempt.StatusCode);
        Assert.Empty(Emails.Messages);
    }

    private async Task<Guid> CreateTreatmentAsync(int depositPercentage)
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var treatment = Treatment.Create(
            $"Tratamiento {depositPercentage}%",
            "Descripción de prueba",
            "Consulta / Evaluación",
            30,
            0,
            5000m,
            depositPercentage: depositPercentage);
        db.Treatments.Add(treatment);
        await db.SaveChangesAsync();
        return treatment.Id;
    }

    private async Task<Guid> GetAppointmentTreatmentIdAsync(Guid appointmentId)
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var appointment = await db.Appointments.SingleAsync(a => a.Id == appointmentId);
        return appointment.TreatmentId;
    }

    private static MultipartFormDataContent BuildVerifyForm(
        string fullName,
        string phone,
        string? documentId,
        string email,
        bool acceptedPrivacy,
        bool allowsPhotos,
        string code,
        Guid treatmentId,
        DateTimeOffset scheduledAt,
        string? depositBankName,
        byte[]? voucherBytes)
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
        if (voucherBytes is not null)
        {
            var file = new ByteArrayContent(voucherBytes);
            file.Headers.ContentType = new MediaTypeHeaderValue("image/png");
            form.Add(file, "voucher", "voucher.png");
        }
        return form;
    }
}
