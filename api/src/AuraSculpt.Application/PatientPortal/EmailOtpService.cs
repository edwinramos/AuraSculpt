using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Logging;
using FluentValidation;
using AuraSculpt.Application.Abstractions;
using AuraSculpt.Domain.Patients;

namespace AuraSculpt.Application.PatientPortal;

public sealed class EmailOtpService(
    IAppDbContext db,
    IEmailSender emailSender,
    IPatientTokenService tokens,
    IOptions<OtpOptions> options,
    ILogger<EmailOtpService> logger)
{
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
            throw new ValidationException("Espera un momento antes de solicitar otro código.");

        var matches = await PatientOtp.FindByPhoneAsync(db, normalizedPhone, ct);
        if (matches.Count != 1)
            return challenge;

        var patient = matches[0];
        if (string.IsNullOrEmpty(normalizedEmail)
            || PatientOtp.NormalizeEmail(patient.Email) != normalizedEmail
            || !patient.AcceptedPrivacyLaw17213)
            return challenge;

        await CreateAndSendOtpAsync(patient, normalizedPhone, normalizedEmail, otpOptions, ct);
        return challenge;
    }

    public async Task<OtpChallengeDto> StartRegistrationAsync(
        RequestRegistrationOtpCommand command,
        CancellationToken ct)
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
        Patient patient;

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
            // Registro nuevo: el correo se registra en el paciente antes de enviar.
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

        await db.SaveChangesAsync(ct);
        await CreateAndSendOtpAsync(patient, phone, email, otpOptions, ct);
        return challenge;
    }

    public async Task<PatientSessionDto> VerifyAsync(string phone, string email, string code, CancellationToken ct)
    {
        var normalizedPhone = PatientPhone.Normalize(phone);
        var normalizedEmail = PatientOtp.NormalizeEmail(email);
        var digits = new string(code.Where(char.IsDigit).ToArray());
        var otpOptions = options.Value;
        var now = DateTimeOffset.UtcNow;

        var record = await db.EmailOtps
            .Where(o => o.Phone == normalizedPhone
                     && o.Email == normalizedEmail
                     && o.ConsumedAt == null)
            .OrderByDescending(o => o.CreatedAt)
            .FirstOrDefaultAsync(ct);

        if (record is null || !record.IsActive(now))
            throw new ValidationException("Código inválido o expirado. Solicita uno nuevo.");

        if (record.FailedAttempts >= otpOptions.MaxAttempts)
        {
            record.Consume();
            await db.SaveChangesAsync(ct);
            throw new ValidationException("Código inválido. Solicita uno nuevo.");
        }

        if (!OtpCodes.Matches(digits, record.CodeHash, otpOptions.Pepper))
        {
            record.RegisterFailedAttempt();
            if (record.FailedAttempts >= otpOptions.MaxAttempts)
                record.Consume();

            await db.SaveChangesAsync(ct);
            throw new ValidationException("Código inválido. Intenta de nuevo.");
        }

        record.Consume();
        await db.SaveChangesAsync(ct);

        var patient = await db.Patients.FirstOrDefaultAsync(p => p.Id == record.PatientId, ct)
            ?? throw new ValidationException("No encontramos tu cuenta. Contacta al consultorio.");

        logger.LogInformation("Código OTP verificado para {Email}", PatientOtp.MaskEmail(normalizedEmail));
        return PatientOtp.CreateSession(patient, tokens);
    }

    private async Task CreateAndSendOtpAsync(
        Patient patient,
        string phone,
        string email,
        OtpOptions otpOptions,
        CancellationToken ct)
    {
        var now = DateTimeOffset.UtcNow;

        // Nunca enviar un OTP a un correo que no esté registrado en el paciente.
        var registeredEmail = await db.Patients
            .Where(p => p.Id == patient.Id)
            .Select(p => p.Email)
            .FirstOrDefaultAsync(ct);

        if (PatientOtp.NormalizeEmail(registeredEmail) != email)
            throw new ValidationException(
                "No se pudo enviar el código. Contacta al consultorio.");

        var previous = await db.EmailOtps
            .Where(o => o.PatientId == patient.Id
                     && o.Phone == phone
                     && o.Email == email
                     && o.ConsumedAt == null)
            .ToListAsync(ct);

        foreach (var old in previous)
            old.Consume();

        var code = OtpCodes.Generate();
        var record = EmailOtp.Create(
            patient.Id,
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