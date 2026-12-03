using AuraSculpt.Application.Abstractions;
using AuraSculpt.Domain.Appointments;
using AuraSculpt.Domain.BankAccounts;
using AuraSculpt.Domain.Treatments;
using AuraSculpt.Application.Vouchers;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AuraSculpt.Application.PatientPortal;

/// <summary>Firma/valida tokens de sesión del portal del paciente sin dependencias externas.</summary>
public interface IPatientTokenService
{
    string Issue(Guid patientId, TimeSpan lifetime);
    bool TryValidate(string token, out Guid patientId);
}

public static class PatientPhone
{
    public static string Normalize(string? raw)
    {
        var digits = new string((raw ?? string.Empty).Where(char.IsDigit).ToArray());
        if (digits.StartsWith("00", StringComparison.Ordinal)) digits = digits[2..];
        // Formato local RD (0XXX-XXXXXXX o XXX-XXXXXXX) -> internacional (1XXX-XXXXXXX).
        if (digits.Length == 10)
            digits = (digits[0] == '0' ? "1" + digits[1..] : "1" + digits);
        return digits;
    }
}

public sealed record PatientProfileDto(
    Guid Id,
    string FullName,
    string DocumentId,
    string WhatsAppPhone,
    string? Email,
    bool AcceptedPrivacyLaw17213,
    bool AllowsSocialMediaPhotos)
{
    public static PatientProfileDto From(Domain.Patients.Patient p) => new(
        p.Id, p.FullName, p.DocumentId, p.WhatsAppPhone,
        p.Email, p.AcceptedPrivacyLaw17213, p.AllowsSocialMediaPhotos);
}

public sealed record PatientSessionDto(
    string Token,
    DateTimeOffset ExpiresAt,
    PatientProfileDto Patient);

public sealed record PatientRegistrationRequest(
    string FullName,
    string Phone,
    string? DocumentId,
    string? Email,
    bool AcceptedPrivacyLaw17213,
    bool AllowsSocialMediaPhotos);

public sealed record RegisterPatientCommand(
    string FullName,
    string Phone,
    string DocumentId,
    string? Email,
    bool AcceptedPrivacyLaw17213,
    bool AllowsSocialMediaPhotos) : IRequest<PatientSessionDto>;

public sealed class RegisterPatientValidator : AbstractValidator<RegisterPatientCommand>
{
    public RegisterPatientValidator()
    {
        RuleFor(x => x.FullName)
            .NotEmpty().WithMessage("El nombre completo es obligatorio.")
            .MaximumLength(150).WithMessage("El nombre es demasiado largo.");
        RuleFor(x => x.Phone)
            .NotEmpty().WithMessage("El número de teléfono es obligatorio.")
            .Must(p => PatientPhone.Normalize(p).Length is >= 8 and <= 15)
            .WithMessage("El número de teléfono no es válido.");
        RuleFor(x => x.AcceptedPrivacyLaw17213)
            .Equal(true).WithMessage("Debes aceptar el Acuerdo de Privacidad y Consentimiento Médico (Ley 172-13).");
    }
}

public sealed class RegisterPatientHandler(
    IAppDbContext db,
    IPatientTokenService tokens)
    : IRequestHandler<RegisterPatientCommand, PatientSessionDto>
{
    public async Task<PatientSessionDto> Handle(RegisterPatientCommand c, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(c.FullName))
            throw new ValidationException("El nombre completo es obligatorio.");
        if (string.IsNullOrWhiteSpace(c.Phone))
            throw new ValidationException("El número de teléfono es obligatorio.");

        var phone = PatientPhone.Normalize(c.Phone);

        // Genera un identificador de respaldo si el paciente no posee cédula/pasaporte
        // todavía; el id real se pide después a la recepción.
        var documentId = string.IsNullOrWhiteSpace(c.DocumentId)
            ? $"REG-{phone}-{DateTimeOffset.UtcNow:yyyyMMdd-HHmmss}"
            : c.DocumentId.Trim();

        var upsert = new AuraSculpt.Application.Patients.UpsertPatientCommand(
            documentId, c.FullName, phone, c.Email, c.AcceptedPrivacyLaw17213, c.AllowsSocialMediaPhotos);
        var patient = await new AuraSculpt.Application.Patients.UpsertPatientHandler(db).Handle(upsert, ct);

        var lifetime = TimeSpan.FromDays(7);
        return new PatientSessionDto(
            tokens.Issue(patient.Id, lifetime),
            DateTimeOffset.UtcNow.Add(lifetime),
            new PatientProfileDto(
                patient.Id,
                patient.FullName,
                patient.DocumentId,
                patient.WhatsAppPhone,
                patient.Email,
                patient.AcceptedPrivacyLaw17213,
                patient.AllowsSocialMediaPhotos));
    }
}

public sealed record PatientLoginCommand(string Phone) : IRequest<PatientSessionDto>;

public sealed class PatientLoginValidator : AbstractValidator<PatientLoginCommand>
{
    public PatientLoginValidator()
    {
        RuleFor(x => x.Phone)
            .NotEmpty().WithMessage("Ingresa el número de WhatsApp registrado en el consultorio.")
            .Must(p => PatientPhone.Normalize(p).Length is >= 8 and <= 15)
            .WithMessage("El número de teléfono no es válido.");
    }
}

public sealed class PatientLoginHandler(IAppDbContext db, IPatientTokenService tokens)
    : IRequestHandler<PatientLoginCommand, PatientSessionDto>
{
    public async Task<PatientSessionDto> Handle(PatientLoginCommand c, CancellationToken ct)
    {
        var phone = PatientPhone.Normalize(c.Phone);
        // Acepta el número completo con indicativo y también registros antiguos
        // guardados sin él (10 dígitos) o con el "1" ya incluido.
        var candidates = new HashSet<string> { phone };
        if (phone.Length == 10) candidates.Add("1" + phone);
        if (phone.Length == 11 && phone[0] == '1') candidates.Add(phone[1..]);

        var patients = await db.Patients.AsNoTracking().ToListAsync(ct);
        var matches = patients
            .Where(p => candidates.Contains(PatientPhone.Normalize(p.WhatsAppPhone)))
            .ToList();

        if (matches.Count == 0)
            throw new ValidationException("No encontramos ninguna cuenta con ese número. Verifícalo o escríbenos por WhatsApp.");
        if (matches.Count > 1)
            throw new ValidationException("Hay más de una cuenta asociada a ese número. Contacta al consultorio.");

        var lifetime = TimeSpan.FromDays(7);
        return new PatientSessionDto(
            tokens.Issue(matches[0].Id, lifetime),
            DateTimeOffset.UtcNow.Add(lifetime),
            PatientProfileDto.From(matches[0]));
    }
}

public sealed record GetPatientProfileQuery(Guid PatientId) : IRequest<PatientProfileDto?>;

public sealed class GetPatientProfileHandler(IAppDbContext db)
    : IRequestHandler<GetPatientProfileQuery, PatientProfileDto?>
{
    public async Task<PatientProfileDto?> Handle(GetPatientProfileQuery q, CancellationToken ct)
    {
        var patient = await db.Patients.AsNoTracking().FirstOrDefaultAsync(p => p.Id == q.PatientId, ct);
        return patient is null ? null : PatientProfileDto.From(patient);
    }
}

public sealed record PatientAppointmentDto(
    Guid Id,
    string Code,
    string TreatmentName,
    DateTimeOffset ScheduledAt,
    string CabinName,
    AppointmentStatus Status,
    decimal TotalPriceDop,
    decimal DepositAmountDop,
    string DepositBankName,
    string? DepositReference,
    string? DepositVoucherUrl,
    bool IsDepositVerified,
    decimal BalanceAmountDop,
    bool IsBalancePaid,
    IReadOnlyList<string> RequiredPreOpLabs,
    bool ArePreOpLabsApproved,
    bool HasUploadedVoucher);

public sealed record ListMyAppointmentsQuery(Guid PatientId)
    : IRequest<IReadOnlyList<PatientAppointmentDto>>;

public sealed class ListMyAppointmentsHandler(IAppDbContext db)
    : IRequestHandler<ListMyAppointmentsQuery, IReadOnlyList<PatientAppointmentDto>>
{
    public async Task<IReadOnlyList<PatientAppointmentDto>> Handle(ListMyAppointmentsQuery q, CancellationToken ct)
    {
        var appointments = await db.Appointments
            .AsNoTracking()
            .Where(a => a.PatientId == q.PatientId)
            .OrderBy(a => a.ScheduledAt)
            .ToListAsync(ct);

        var treatmentIds = appointments.Select(a => a.TreatmentId).Distinct().ToList();
        var treatments = await db.Treatments
            .AsNoTracking()
            .Where(t => treatmentIds.Contains(t.Id))
            .ToDictionaryAsync(t => t.Id, ct);

        var appointmentIds = appointments.Select(a => a.Id).ToList();
        var withVoucher = await db.AppointmentVouchers
            .AsNoTracking()
            .Where(v => appointmentIds.Contains(v.AppointmentId))
            .Select(v => v.AppointmentId)
            .ToListAsync(ct);
        var voucherSet = withVoucher.ToHashSet();

        return appointments.Select(a => Map(
            a, treatments.TryGetValue(a.TreatmentId, out var t) ? t.Name : "Tratamiento",
            voucherSet.Contains(a.Id))).ToList();
    }

    internal static PatientAppointmentDto Map(
        Appointment a, string treatmentName, bool hasUploadedVoucher = false) => new(
        a.Id, a.Code, treatmentName, a.ScheduledAt, a.CabinName, a.Status,
        a.TotalPriceDop, a.DepositAmountDop, a.DepositBankName, a.DepositReference,
        a.DepositVoucherUrl, a.IsDepositVerified, a.BalanceAmountDop, a.IsBalancePaid,
        a.GetRequiredLabsList(), a.ArePreOpLabsApproved, hasUploadedVoucher);
}

public sealed record PatientTreatmentDto(
    Guid Id,
    string Name,
    string? Description,
    string Category,
    int DurationMinutes,
    int AnesthesiaLeadMinutes,
    decimal PriceDop,
    int DepositPercentage,
    IReadOnlyList<string> DefaultPreOpLabs);

public sealed record ListPortalTreatmentsQuery : IRequest<IReadOnlyList<PatientTreatmentDto>>;

public sealed class ListPortalTreatmentsHandler(IAppDbContext db)
    : IRequestHandler<ListPortalTreatmentsQuery, IReadOnlyList<PatientTreatmentDto>>
{
    public async Task<IReadOnlyList<PatientTreatmentDto>> Handle(ListPortalTreatmentsQuery q, CancellationToken ct)
    {
        var treatments = await db.Treatments
            .AsNoTracking()
            .Where(t => t.IsActive)
            .OrderBy(t => t.Name)
            .ToListAsync(ct);

        return treatments.Select(t => new PatientTreatmentDto(
            t.Id, t.Name, t.Description, t.Category, t.DurationMinutes,
            t.AnesthesiaLeadMinutes, t.PriceDop, t.DepositPercentage, t.GetDefaultLabsList())).ToList();
    }
}

public sealed record DepositAccountDto(
    string BankName,
    string AccountNumber,
    string AccountType,
    string HolderName,
    string Currency);

public sealed record ListDepositAccountsQuery : IRequest<IReadOnlyList<DepositAccountDto>>;

public sealed class ListDepositAccountsHandler(IAppDbContext db)
    : IRequestHandler<ListDepositAccountsQuery, IReadOnlyList<DepositAccountDto>>
{
    public async Task<IReadOnlyList<DepositAccountDto>> Handle(ListDepositAccountsQuery q, CancellationToken ct)
    {
        var accounts = await db.BankAccounts
            .AsNoTracking()
            .Where(b => b.IsActive && b.Currency == CurrencyCode.DOP)
            .OrderBy(b => b.BankName)
            .ToListAsync(ct);

        return accounts.Select(b => new DepositAccountDto(
            b.BankName, b.AccountNumber, b.AccountType, b.HolderName, b.Currency.ToString())).ToList();
    }
}

/// <summary>El paciente solo puede agendar para sí mismo: la identidad viene del token.</summary>
public sealed record BookPortalAppointmentCommand(
    Guid PatientId,
    Guid TreatmentId,
    DateTimeOffset ScheduledAt,
    string? DepositBankName,
    VoucherUpload? Voucher = null) : IRequest<PatientAppointmentDto>;

public sealed class BookPortalAppointmentValidator : AbstractValidator<BookPortalAppointmentCommand>
{
    public BookPortalAppointmentValidator()
    {
        RuleFor(x => x.PatientId).NotEmpty();
        RuleFor(x => x.TreatmentId).NotEmpty();
        RuleFor(x => x.ScheduledAt)
            .Must(x => x > DateTimeOffset.UtcNow.AddHours(2))
            .WithMessage("La cita debe agendarse con al menos 2 horas de anticipación.");
        RuleFor(x => x.DepositBankName).MaximumLength(80);
    }
}

public sealed class BookPortalAppointmentHandler(IAppDbContext db)
    : IRequestHandler<BookPortalAppointmentCommand, PatientAppointmentDto>
{
    public async Task<PatientAppointmentDto> Handle(BookPortalAppointmentCommand c, CancellationToken ct)
    {
        var patient = await db.Patients.FirstOrDefaultAsync(p => p.Id == c.PatientId, ct)
            ?? throw new ValidationException("No encontramos tu perfil. Inicia sesión nuevamente.");
        if (!patient.AcceptedPrivacyLaw17213)
            throw new ValidationException("Debes aceptar el Acuerdo de Privacidad y Consentimiento Médico para agendar.");

        var treatment = await db.Treatments.FirstOrDefaultAsync(t => t.Id == c.TreatmentId, ct)
            ?? throw new ValidationException("El tratamiento seleccionado no existe.");
        if (!treatment.IsActive)
            throw new ValidationException($"El procedimiento '{treatment.Name}' no admite nuevas citas.");

        // Las consultas (pago 100%) no se crean sin su comprobante.
        if (treatment.DepositPercentage == 100 && c.Voucher is null)
            throw new ValidationException("Las consultas requieren adjuntar el comprobante de pago completo para agendar.");
        DepositVoucherRules.Validate(c.Voucher);

        // Npgsql solo acepta DateTimeOffset en UTC en parámetros SQL.
        var requestedAt = c.ScheduledAt.ToUniversalTime();

        // Revalidamos en servidor: aunque el formulario muestre solo huecos libres,
        // otra cita pudo tomar ese horario mientras el paciente completaba el formulario.
        var requestedEnd = requestedAt.AddMinutes(Math.Max(15, treatment.DurationMinutes));
        var candidates = await db.Appointments
            .AsNoTracking()
            .Where(a => a.Status != AppointmentStatus.Cancelled
                     && a.ScheduledAt > requestedAt.AddDays(-1)
                     && a.ScheduledAt < requestedEnd)
            .Select(a => new { a.ScheduledAt, a.TreatmentId })
            .ToListAsync(ct);
        var candidateTreatmentIds = candidates.Select(x => x.TreatmentId).Distinct().ToList();
        var durations = await db.Treatments
            .AsNoTracking()
            .Where(t => candidateTreatmentIds.Contains(t.Id))
            .ToDictionaryAsync(t => t.Id, t => t.DurationMinutes, ct);
        var occupied = candidates.Any(x =>
            x.ScheduledAt.AddMinutes(Math.Max(15,
                durations.TryGetValue(x.TreatmentId, out var minutes) ? minutes : 30)) > requestedAt);
        if (occupied)
            throw new ValidationException("Ese horario ya fue tomado. Elige otro de la agenda disponible.");

        // Correlativo basado en el último código real (evita duplicados si se borran citas).
        var lastCode = await db.Appointments
            .AsNoTracking()
            .Where(a => a.Code.StartsWith("#AS-2026-"))
            .OrderByDescending(a => a.Code)
            .Select(a => a.Code)
            .FirstOrDefaultAsync(ct);
        var nextNumber = 881;
        if (!string.IsNullOrWhiteSpace(lastCode)
            && int.TryParse(lastCode[(lastCode.LastIndexOf('-') + 1)..].TrimStart('#'), out var parsed)
            && parsed >= 881)
            nextNumber = parsed + 1;

        var appointment = Appointment.Create(
            $"#AS-2026-{nextNumber}",
            patient.Id, treatment.Id, requestedAt, null,
            treatment.PriceDop, c.DepositBankName, null, null,
            treatment.GetDefaultLabsList(), treatment.DepositPercentage);

        if (c.Voucher is not null)
        {
            // El Id se genera en la entidad antes de guardar (Guid.CreateVersion7).
            appointment.SetDepositVoucher($"/api/appointments/{appointment.Id}/voucher");
            db.AppointmentVouchers.Add(AppointmentVoucher.Create(
                appointment.Id, c.Voucher.FileName, c.Voucher.ContentType, c.Voucher.Data));
        }

        db.Appointments.Add(appointment);
        await db.SaveChangesAsync(ct);

        return ListMyAppointmentsHandler.Map(appointment, treatment.Name, c.Voucher is not null);
    }
}

public sealed record UploadPatientVoucherCommand(
    Guid PatientId,
    Guid AppointmentId,
    VoucherUpload Upload) : IRequest<PatientAppointmentDto>;

public sealed class UploadPatientVoucherHandler(IAppDbContext db)
    : IRequestHandler<UploadPatientVoucherCommand, PatientAppointmentDto>
{
    public async Task<PatientAppointmentDto> Handle(UploadPatientVoucherCommand c, CancellationToken ct)
    {
        DepositVoucherRules.Validate(c.Upload);
        var upload = c.Upload!;

        var appointment = await db.Appointments
            .FirstOrDefaultAsync(a => a.Id == c.AppointmentId && a.PatientId == c.PatientId, ct)
            ?? throw new ValidationException("No encontramos esa cita en tu cuenta.");

        var existing = await db.AppointmentVouchers
            .FirstOrDefaultAsync(v => v.AppointmentId == c.AppointmentId, ct);
        if (existing is null)
            db.AppointmentVouchers.Add(AppointmentVoucher.Create(
                appointment.Id, upload.FileName, upload.ContentType, upload.Data));
        else
            existing.Replace(upload.FileName, upload.ContentType, upload.Data);

        appointment.SetDepositVoucher($"/api/appointments/{appointment.Id}/voucher");
        await db.SaveChangesAsync(ct);

        var treatment = await db.Treatments.AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == appointment.TreatmentId, ct);
        return ListMyAppointmentsHandler.Map(appointment, treatment?.Name ?? "Tratamiento", true);
    }
}
