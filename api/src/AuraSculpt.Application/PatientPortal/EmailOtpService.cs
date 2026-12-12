using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Logging;
using FluentValidation;
using AuraSculpt.Application.Abstractions;
using AuraSculpt.Application.Common;
using AuraSculpt.Application.Vouchers;
using AuraSculpt.Domain.Patients;

namespace AuraSculpt.Application.PatientPortal;

public sealed class EmailOtpService(
    IAppDbContext db,
    IEmailSender emailSender,
    IPatientTokenService tokens,
    IOptions<OtpOptions> options,
    ILogger<EmailOtpService> logger,
    IAuditWriter audit,
    BusinessMetrics metrics)
{
    private async Task AuditOtpAsync(AuditRecord record, CancellationToken ct)
    {
        try
        {
            await audit.WriteAsync(record, ct);
        }
        catch (Exception ex)
        {
            metrics.AuditWriteFailure();
            logger.LogError(ex, "No se pudo escribir el evento de auditoría de OTP.");
        }
    }

    private Task AuditOtpSkippedAsync(string reason, CancellationToken ct) =>
        AuditOtpAsync(new AuditRecord(
            Action: "Portal.OtpRequested",
            EntityType: "EmailOtp",
            Outcome: "Skipped",
            MetadataJson: $"{{\"reason\":\"{reason}\"}}"), ct);

    private async Task AuditOtpFailureAsync(string reason, Guid? entityId, CancellationToken ct) =>
        await AuditOtpAsync(new AuditRecord(
            Action: "Portal.OtpVerificationFailed",
            EntityType: "EmailOtp",
            EntityId: entityId,
            Outcome: "Failure",
            Severity: "Warning",
            MetadataJson: $"{{\"reason\":\"{reason}\"}}"), ct);

    private Task AuditOtpRequestFailureAsync(string reason, CancellationToken ct) =>
        AuditOtpAsync(new AuditRecord(
            Action: "Portal.OtpRequestFailed",
            EntityType: "EmailOtp",
            Outcome: "Failure",
            Severity: "Warning",
            MetadataJson: $"{{\"reason\":\"{reason}\"}}"), ct);

    public async Task<OtpChallengeDto> StartLoginAsync(string phone, string email, CancellationToken ct)
    {
        var normalizedPhone = PatientPhone.Normalize(phone);
        var normalizedEmail = PatientOtp.NormalizeEmail(email);
        var now = DateTimeOffset.UtcNow;
        var otpOptions = options.Value;
        var challenge = new OtpChallengeDto(
            now.AddMinutes(otpOptions.LifetimeMinutes),
            PatientOtp.MaskEmail(normalizedEmail));

        if (await PatientOtp.IsRateLimitedAsync(db, normalizedPhone, normalizedEmail, now, otpOptions, ct))
        {
            metrics.OtpRequest("failed");
            await AuditOtpRequestFailureAsync("rate_limited", ct);
            throw new ValidationException("Espera un momento antes de solicitar otro código.");
        }

        var matches = await PatientOtp.FindByPhoneAsync(db, normalizedPhone, ct);
        if (matches.Count != 1)
        {
            metrics.OtpRequest("skipped");
            await AuditOtpSkippedAsync("no_matching_patient", ct);
            return challenge;
        }

        var patient = matches[0];
        if (string.IsNullOrEmpty(normalizedEmail)
            || PatientOtp.NormalizeEmail(patient.Email) != normalizedEmail
            || !patient.AcceptedPrivacyLaw17213)
        {
            metrics.OtpRequest("skipped");
            await AuditOtpSkippedAsync("email_not_registered_or_consent", ct);
            return challenge;
        }

        var otp = await CreateAndSendOtpAsync(
            patient.Id, OtpPurpose.Login, normalizedPhone, normalizedEmail, otpOptions, ct);
        metrics.OtpRequest("sent");
        await AuditOtpAsync(new AuditRecord(
            Action: "Portal.OtpRequested",
            EntityType: "EmailOtp",
            EntityId: otp.Id,
            Outcome: "Success",
            ActorId: patient.Id.ToString(),
            ActorName: patient.FullName,
            ActorRole: "Patient",
            MetadataJson: "{\"channel\":\"login\"}"), ct);
        return challenge;
    }

    public async Task<OtpChallengeDto> StartRegistrationAsync(
        RequestRegistrationOtpCommand command,
        CancellationToken ct)
    {
        try
        {
            var phone = PatientPhone.Normalize(command.Phone);
            var email = PatientOtp.NormalizeEmail(command.Email);
            var now = DateTimeOffset.UtcNow;
            var otpOptions = options.Value;
            var challenge = new OtpChallengeDto(
                now.AddMinutes(otpOptions.LifetimeMinutes),
                PatientOtp.MaskEmail(email));

            if (await PatientOtp.IsRateLimitedAsync(db, phone, email, now, otpOptions, ct))
                throw new ValidationException("Espera un momento antes de solicitar otro código.");

            var matches = await PatientOtp.FindByPhoneAsync(db, phone, ct);
            var emailPatients = await PatientOtp.FindByEmailAsync(db, email, ct);
            Guid? existingPatientId = null;

            if (matches.Count == 1)
            {
                var existing = matches[0];

                // El correo ya debe estar registrado en el paciente existente.
                // No se permite cambiarlo a partir del teléfono durante el OTP.
                if (PatientOtp.NormalizeEmail(existing.Email) != email)
                    throw new ValidationException(
                        "No se pudo completar el registro. Contacta al consultorio.");

                if (emailPatients.Any(p => p.Id != existing.Id))
                    throw new ValidationException(
                        "No se pudo completar el registro. Contacta al consultorio.");

                existingPatientId = existing.Id;
            }
            else if (matches.Count > 1)
            {
                throw new ValidationException(
                    "No se pudo completar el registro. Contacta al consultorio.");
            }
            else
            {
                if (emailPatients.Count > 0)
                    throw new ValidationException(
                        "No se pudo completar el registro. Contacta al consultorio.");

                var documentId = string.IsNullOrWhiteSpace(command.DocumentId)
                    ? $"REG-{phone}"
                    : command.DocumentId.Trim();

                var documentExists = await db.Patients.AnyAsync(p => p.DocumentId == documentId, ct);
                if (documentExists)
                    throw new ValidationException(
                        "No se pudo completar el registro. Contacta al consultorio.");
            }

            // El registro está ligado a agendar una cita: validamos procedimiento,
            // horario y requisito de comprobante antes de enviar el código OTP, sin crear
            // el paciente ni reservar el horario hasta verificar el código.
            await PortalBookingRules.ValidateBookingAsync(
                db, command.TreatmentId, command.ScheduledAt, command.HasVoucher, ct);

            var otp = await CreateAndSendOtpAsync(
                existingPatientId, OtpPurpose.Registration, phone, email, otpOptions, ct);
            metrics.OtpRequest("sent");
            await AuditOtpAsync(new AuditRecord(
                Action: "Portal.OtpRequested",
                EntityType: "EmailOtp",
                EntityId: otp.Id,
                Outcome: "Success",
                ActorId: existingPatientId?.ToString(),
                ActorName: command.FullName.Trim(),
                ActorRole: "Patient",
                MetadataJson: "{\"channel\":\"registration\"}"), ct);
            return challenge;
        }
        catch (ValidationException)
        {
            metrics.OtpRequest("failed");
            await AuditOtpRequestFailureAsync("request_failed", ct);
            throw;
        }
    }

    public async Task<PatientSessionDto> VerifyAsync(string phone, string email, string code, CancellationToken ct)
    {
        var normalizedPhone = PatientPhone.Normalize(phone);
        var normalizedEmail = PatientOtp.NormalizeEmail(email);
        var record = await ValidateOtpCodeAsync(
            normalizedPhone, normalizedEmail, code, OtpPurpose.Login, ct);

        record.Consume();
        await db.SaveChangesAsync(ct);

        var patient = record.PatientId is Guid patientId
            ? await db.Patients.FirstOrDefaultAsync(p => p.Id == patientId, ct)
            : null;
        if (patient is null)
            throw new ValidationException("No encontramos tu cuenta. Contacta al consultorio.");

        metrics.OtpVerification("success");
        await AuditOtpAsync(new AuditRecord(
            Action: "Portal.OtpVerified",
            EntityType: "EmailOtp",
            EntityId: record.Id,
            Outcome: "Success",
            ActorId: patient.Id.ToString(),
            ActorName: patient.FullName,
            ActorRole: "Patient",
            MetadataJson: "{\"channel\":\"verify\"}"), ct);

        logger.LogInformation("Código OTP verificado para {Email}", PatientOtp.MaskEmail(normalizedEmail));
        return PatientOtp.CreateSession(patient, tokens);
    }

    public async Task<RegisterAndBookResultDto> VerifyRegistrationAndBookAsync(
        VerifyRegistrationOtpCommand command,
        CancellationToken ct)
    {
        DepositVoucherRules.Validate(command.Voucher);

        var phone = PatientPhone.Normalize(command.Phone);
        var email = PatientOtp.NormalizeEmail(command.Email);
        var record = await ValidateOtpCodeAsync(
            phone, email, command.Code, OtpPurpose.Registration, ct);

        // Revalidamos disponibilidad y comprobante antes de consumir el OTP o crear registros.
        var treatment = await PortalBookingRules.ValidateBookingAsync(
            db, command.TreatmentId, command.ScheduledAt, command.Voucher is not null, ct);

        var matches = await PatientOtp.FindByPhoneAsync(db, phone, ct);
        var emailPatients = await PatientOtp.FindByEmailAsync(db, email, ct);
        Patient patient;

        if (matches.Count == 1)
        {
            var existing = matches[0];
            if (PatientOtp.NormalizeEmail(existing.Email) != email
                || emailPatients.Any(p => p.Id != existing.Id))
                throw new ValidationException(
                    "No se pudo completar el registro. Contacta al consultorio.");

            existing.UpdateContactAndConsent(
                command.FullName,
                phone,
                command.Email,
                command.AcceptedPrivacyLaw17213,
                command.AllowsSocialMediaPhotos);
            patient = existing;
        }
        else if (matches.Count > 1)
        {
            throw new ValidationException(
                "No se pudo completar el registro. Contacta al consultorio.");
        }
        else
        {
            if (emailPatients.Count > 0)
                throw new ValidationException(
                    "No se pudo completar el registro. Contacta al consultorio.");

            var documentId = string.IsNullOrWhiteSpace(command.DocumentId)
                ? $"REG-{phone}"
                : command.DocumentId.Trim();

            var documentExists = await db.Patients.AnyAsync(p => p.DocumentId == documentId, ct);
            if (documentExists)
                throw new ValidationException(
                    "No se pudo completar el registro. Contacta al consultorio.");

            patient = Patient.Create(
                documentId,
                command.FullName,
                phone,
                command.Email,
                command.AcceptedPrivacyLaw17213,
                command.AllowsSocialMediaPhotos);
            db.Patients.Add(patient);
        }

        var appointment = await PortalBookingRules.StageAppointmentAsync(
            db,
            patient.Id,
            treatment,
            command.ScheduledAt,
            command.DepositBankName,
            command.Voucher,
            ct);

        record.AttachPatient(patient.Id);
        record.Consume();
        await db.SaveChangesAsync(ct);

        metrics.OtpVerification("success");
        metrics.AppointmentCreated();
        await AuditOtpAsync(new AuditRecord(
            Action: "Portal.OtpVerified",
            EntityType: "EmailOtp",
            EntityId: record.Id,
            Outcome: "Success",
            ActorId: patient.Id.ToString(),
            ActorName: patient.FullName,
            ActorRole: "Patient",
            MetadataJson: "{\"channel\":\"registration\"}"), ct);

        logger.LogInformation(
            "Registro con cita {Code} completado para {Email}",
            appointment.Code,
            PatientOtp.MaskEmail(email));

        var session = PatientOtp.CreateSession(patient, tokens);
        var appointmentDto = ListMyAppointmentsHandler.Map(
            appointment, treatment.Name, command.Voucher is not null);
        return new RegisterAndBookResultDto(
            session.Token,
            session.ExpiresAt,
            session.Patient,
            appointmentDto);
    }

    private async Task<EmailOtp> ValidateOtpCodeAsync(
        string normalizedPhone,
        string normalizedEmail,
        string code,
        OtpPurpose purpose,
        CancellationToken ct)
    {
        var digits = new string(code.Where(char.IsDigit).ToArray());
        var otpOptions = options.Value;
        var now = DateTimeOffset.UtcNow;

        var record = await db.EmailOtps
            .Where(o => o.Phone == normalizedPhone
                     && o.Email == normalizedEmail
                     && o.Purpose == purpose
                     && o.ConsumedAt == null)
            .OrderByDescending(o => o.CreatedAt)
            .FirstOrDefaultAsync(ct);

        if (record is null || !record.IsActive(now))
        {
            metrics.OtpVerification("failure");
            await AuditOtpFailureAsync("invalid_or_expired", null, ct);
            throw new ValidationException("Código inválido o expirado. Solicita uno nuevo.");
        }

        if (record.FailedAttempts >= otpOptions.MaxAttempts)
        {
            record.Consume();
            await db.SaveChangesAsync(ct);
            metrics.OtpVerification("failure");
            await AuditOtpFailureAsync("locked", record.Id, ct);
            throw new ValidationException("Código inválido. Solicita uno nuevo.");
        }

        if (!OtpCodes.Matches(digits, record.CodeHash, otpOptions.Pepper))
        {
            record.RegisterFailedAttempt();
            if (record.FailedAttempts >= otpOptions.MaxAttempts)
                record.Consume();

            await db.SaveChangesAsync(ct);
            metrics.OtpVerification("failure");
            await AuditOtpFailureAsync("invalid_code", record.Id, ct);
            throw new ValidationException("Código inválido. Intenta de nuevo.");
        }

        return record;
    }

    private async Task<EmailOtp> CreateAndSendOtpAsync(
        Guid? patientId,
        OtpPurpose purpose,
        string phone,
        string email,
        OtpOptions otpOptions,
        CancellationToken ct)
    {
        // Si ya existe un paciente vinculado, nunca enviar un OTP a un correo distinto al registrado.
        if (patientId is Guid existingId)
        {
            var registeredEmail = await db.Patients
                .Where(p => p.Id == existingId)
                .Select(p => p.Email)
                .FirstOrDefaultAsync(ct);

            if (PatientOtp.NormalizeEmail(registeredEmail) != email)
                throw new ValidationException(
                    "No se pudo enviar el código. Contacta al consultorio.");
        }

        var previous = await db.EmailOtps
            .Where(o => o.Phone == phone
                     && o.Email == email
                     && o.Purpose == purpose
                     && o.ConsumedAt == null)
            .ToListAsync(ct);

        foreach (var old in previous)
            old.Consume();

        var code = OtpCodes.Generate();
        var record = EmailOtp.Create(
            patientId,
            purpose,
            phone,
            email,
            OtpCodes.Hash(code, otpOptions.Pepper),
            TimeSpan.FromMinutes(otpOptions.LifetimeMinutes));

        db.EmailOtps.Add(record);
        await db.SaveChangesAsync(ct);

        try
        {
            await emailSender.SendAsync(BuildOtpEmail(email, code, otpOptions.LifetimeMinutes), ct);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            db.EmailOtps.Remove(record);
            await db.SaveChangesAsync(CancellationToken.None);
            throw;
        }
        catch (Exception ex)
        {
            db.EmailOtps.Remove(record);
            await db.SaveChangesAsync(CancellationToken.None);
            logger.LogError(ex, "No se pudo enviar el código OTP a {Email}", PatientOtp.MaskEmail(email));
            throw new ValidationException(
                "No pudimos enviar el código. Intenta de nuevo en unos minutos.");
        }

        logger.LogInformation("Código OTP enviado a {Email}", PatientOtp.MaskEmail(email));
        return record;
    }

    private static EmailMessage BuildOtpEmail(string email, string code, int lifetimeMinutes) =>
        new(
            email,
            "Tu código de acceso a AuraSculpt",
            """
            <div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1b1b1e">
              <h2 style="margin:0 0 12px;font-size:20px">Código de acceso</h2>
              <p>Tu código de verificación es:</p>
              <p style="font-size:32px;font-weight:700;letter-spacing:8px;margin:16px 0">{{0}}</p>
              <p>Válido por {{1}} minutos. No compartas este código con nadie.</p>
              <p style="color:#5b5b5f;font-size:13px">
                Si no solicitaste este código, ignora este mensaje.
              </p>
            </div>
            """.Replace("{{0}}", code).Replace("{{1}}", lifetimeMinutes.ToString(System.Globalization.CultureInfo.InvariantCulture)),
            $"Tu código de acceso a AuraSculpt es: {code}\nVálido por {lifetimeMinutes} minutos. No lo compartas con nadie.");
}