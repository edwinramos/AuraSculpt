using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using AuraSculpt.Application.Abstractions;
using AuraSculpt.Application.Vouchers;
using AuraSculpt.Domain.Patients;

namespace AuraSculpt.Application.PatientPortal;

public sealed record OtpChallengeDto(DateTimeOffset ExpiresAt, string MaskedEmail);

public sealed record RegisterAndBookResultDto(
    string Token,
    DateTimeOffset ExpiresAt,
    PatientProfileDto Patient,
    PatientAppointmentDto Appointment);

public sealed record RequestLoginOtpCommand(string Phone, string Email)
    : IRequest<OtpChallengeDto>;

public sealed record RequestRegistrationOtpCommand(
    string FullName,
    string Phone,
    string? DocumentId,
    string Email,
    bool AcceptedPrivacyLaw17213,
    bool AllowsSocialMediaPhotos,
    Guid TreatmentId,
    DateTimeOffset ScheduledAt,
    string? DepositBankName,
    bool HasVoucher = false) : IRequest<OtpChallengeDto>;

public sealed record VerifyOtpCommand(string Phone, string Email, string Code)
    : IRequest<PatientSessionDto>;

public sealed record VerifyRegistrationOtpCommand(
    string FullName,
    string Phone,
    string? DocumentId,
    string Email,
    bool AcceptedPrivacyLaw17213,
    bool AllowsSocialMediaPhotos,
    string Code,
    Guid TreatmentId,
    DateTimeOffset ScheduledAt,
    string? DepositBankName,
    VoucherUpload? Voucher = null) : IRequest<RegisterAndBookResultDto>;

public sealed class RequestLoginOtpValidator : AbstractValidator<RequestLoginOtpCommand>
{
    public RequestLoginOtpValidator()
    {
        RuleFor(x => x.Phone)
            .NotEmpty()
            .WithMessage("Ingresa tu número de WhatsApp.")
            .Must(p => PatientPhone.Normalize(p).Length is >= 8 and <= 15)
            .WithMessage("El número de teléfono no es válido.");
        RuleFor(x => x.Email)
            .NotEmpty()
            .WithMessage("Ingresa tu correo electrónico.")
            .EmailAddress()
            .WithMessage("El correo electrónico no es válido.")
            .MaximumLength(150);
    }
}

public sealed class RequestRegistrationOtpValidator : AbstractValidator<RequestRegistrationOtpCommand>
{
    public RequestRegistrationOtpValidator()
    {
        RuleFor(x => x.FullName)
            .NotEmpty()
            .WithMessage("El nombre completo es obligatorio.")
            .MaximumLength(150);
        RuleFor(x => x.Phone)
            .NotEmpty()
            .WithMessage("El número de WhatsApp es obligatorio.")
            .Must(p => PatientPhone.Normalize(p).Length is >= 8 and <= 15)
            .WithMessage("El número de teléfono no es válido.");
        RuleFor(x => x.DocumentId)
            .MaximumLength(30);
        RuleFor(x => x.Email)
            .NotEmpty()
            .WithMessage("Ingresa tu correo electrónico.")
            .EmailAddress()
            .WithMessage("El correo electrónico no es válido.")
            .MaximumLength(150);
        RuleFor(x => x.AcceptedPrivacyLaw17213)
            .Equal(true)
            .WithMessage("Debes aceptar el Acuerdo de Privacidad y Consentimiento Médico (Ley 172-13).");
        RuleFor(x => x.TreatmentId)
            .NotEmpty()
            .WithMessage("Debes seleccionar un procedimiento para agendar tu primera cita.");
        RuleFor(x => x.ScheduledAt)
            .Must(x => x > DateTimeOffset.UtcNow.AddHours(2))
            .WithMessage("La cita debe agendarse con al menos 2 horas de anticipación.");
        RuleFor(x => x.DepositBankName)
            .MaximumLength(80);
    }
}

public sealed class VerifyRegistrationOtpValidator : AbstractValidator<VerifyRegistrationOtpCommand>
{
    public VerifyRegistrationOtpValidator()
    {
        RuleFor(x => x.FullName)
            .NotEmpty()
            .WithMessage("El nombre completo es obligatorio.")
            .MaximumLength(150);
        RuleFor(x => x.Phone)
            .NotEmpty()
            .Must(p => PatientPhone.Normalize(p).Length is >= 8 and <= 15)
            .WithMessage("El número de teléfono no es válido.");
        RuleFor(x => x.DocumentId)
            .MaximumLength(30);
        RuleFor(x => x.Email)
            .NotEmpty()
            .EmailAddress()
            .WithMessage("El correo electrónico no es válido.")
            .MaximumLength(150);
        RuleFor(x => x.AcceptedPrivacyLaw17213)
            .Equal(true)
            .WithMessage("Debes aceptar el Acuerdo de Privacidad y Consentimiento Médico (Ley 172-13).");
        RuleFor(x => x.Code)
            .NotEmpty()
            .Must(c => new string(c.Where(char.IsDigit).ToArray()).Length == 6)
            .WithMessage("Ingresa el código de 6 dígitos.");
        RuleFor(x => x.TreatmentId)
            .NotEmpty()
            .WithMessage("Debes seleccionar un procedimiento para agendar tu primera cita.");
        RuleFor(x => x.ScheduledAt)
            .Must(x => x > DateTimeOffset.UtcNow.AddHours(2))
            .WithMessage("La cita debe agendarse con al menos 2 horas de anticipación.");
        RuleFor(x => x.DepositBankName)
            .MaximumLength(80);
    }
}

public sealed class VerifyOtpValidator : AbstractValidator<VerifyOtpCommand>
{
    public VerifyOtpValidator()
    {
        RuleFor(x => x.Phone)
            .NotEmpty()
            .Must(p => PatientPhone.Normalize(p).Length is >= 8 and <= 15)
            .WithMessage("El número de teléfono no es válido.");
        RuleFor(x => x.Email)
            .NotEmpty()
            .EmailAddress()
            .WithMessage("El correo electrónico no es válido.")
            .MaximumLength(150);
        RuleFor(x => x.Code)
            .NotEmpty()
            .Must(c => new string(c.Where(char.IsDigit).ToArray()).Length == 6)
            .WithMessage("Ingresa el código de 6 dígitos.");
    }
}

public static class PatientOtp
{
    public static string NormalizeEmail(string? email) =>
        email?.Trim().ToLowerInvariant() ?? "";

    public static string MaskEmail(string email)
    {
        if (string.IsNullOrWhiteSpace(email)) return "—";
        var at = email.IndexOf('@');
        if (at <= 0) return "***";
        var local = email[..at];
        var domain = email[(at + 1)..];
        var visibleLocal = local.Length <= 1 ? local : local[..1] + "***";
        return $"{visibleLocal}@{domain}";
    }

    public static async Task<List<Patient>> FindByPhoneAsync(
        IAppDbContext db,
        string phone,
        CancellationToken ct)
    {
        var normalized = PatientPhone.Normalize(phone);
        var patients = await db.Patients.ToListAsync(ct);
        return patients
            .Where(p => normalized == PatientPhone.Normalize(p.WhatsAppPhone))
            .ToList();
    }

    public static async Task<List<Patient>> FindByEmailAsync(
        IAppDbContext db,
        string email,
        CancellationToken ct)
    {
        var normalized = NormalizeEmail(email);
        var patients = await db.Patients.ToListAsync(ct);
        return patients
            .Where(p => NormalizeEmail(p.Email) == normalized)
            .ToList();
    }

    public static PatientSessionDto CreateSession(Patient patient, IPatientTokenService tokens)
    {
        var lifetime = TimeSpan.FromDays(7);
        return new PatientSessionDto(
            tokens.Issue(patient.Id, lifetime),
            DateTimeOffset.UtcNow.Add(lifetime),
            PatientProfileDto.From(patient));
    }

    public static async Task<bool> IsRateLimitedAsync(
        IAppDbContext db,
        string phone,
        string email,
        DateTimeOffset now,
        OtpOptions options,
        CancellationToken ct)
    {
        var recent = await db.EmailOtps
            .Where(o => o.Phone == phone && o.Email == email && o.CreatedAt > now.AddMinutes(-60))
            .ToListAsync(ct);

        if (recent.Count >= options.MaxSendPerHour) return true;
        return recent.Any(o => o.CreatedAt > now.AddSeconds(-options.ResendCooldownSeconds));
    }
}