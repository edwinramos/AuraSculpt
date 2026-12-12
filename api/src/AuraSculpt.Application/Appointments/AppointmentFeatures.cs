using AuraSculpt.Application.Abstractions;
using AuraSculpt.Domain.Appointments;
using AuraSculpt.Domain.Patients;
using FluentValidation;
using AuraSculpt.Application.Common;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AuraSculpt.Application.Appointments;

public sealed record SupplyUsageDto(
    Guid MedicalSupplyId,
    string SupplyName,
    string LotNumber,
    decimal QuantityUsed,
    decimal UnitCostUsd);

public sealed record AppointmentDto(
    Guid Id,
    string Code,
    Guid PatientId,
    string PatientName,
    string PatientDocumentId,
    string PatientWhatsApp,
    bool PatientAllowsSocialMedia,
    Guid TreatmentId,
    string TreatmentName,
    int AnesthesiaLeadMinutes,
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
    PaymentMethod? BalancePaymentMethod,
    DateTimeOffset? AnesthesiaAppliedAt,
    IReadOnlyList<string> RequiredPreOpLabs,
    bool ArePreOpLabsApproved,
    string WhatsAppDirectUrl,
    IReadOnlyList<SupplyUsageDto> SuppliesUsed,
    bool HasUploadedVoucher = false);

public sealed record ListAppointmentsQuery(DateOnly? Date = null, AppointmentStatus? Status = null)
    : IRequest<IReadOnlyList<AppointmentDto>>;

public sealed class ListAppointmentsHandler(IAppDbContext db)
    : IRequestHandler<ListAppointmentsQuery, IReadOnlyList<AppointmentDto>>
{
    public async Task<IReadOnlyList<AppointmentDto>> Handle(ListAppointmentsQuery q, CancellationToken ct)
    {
        var query = db.Appointments
            .Include(a => a.SuppliesUsed)
            .AsNoTracking();

        if (q.Date.HasValue)
        {
            var start = new DateTimeOffset(q.Date.Value.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero);
            var end = start.AddDays(1);
            query = query.Where(a => a.ScheduledAt >= start && a.ScheduledAt < end);
        }

        if (q.Status.HasValue)
            query = query.Where(a => a.Status == q.Status.Value);

        var appointments = await query.OrderBy(a => a.ScheduledAt).ToListAsync(ct);
        var patientIds = appointments.Select(a => a.PatientId).Distinct().ToList();
        var treatmentIds = appointments.Select(a => a.TreatmentId).Distinct().ToList();

        var patients = await db.Patients
            .AsNoTracking()
            .Where(p => patientIds.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id, ct);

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

        return appointments.Select(a =>
        {
            patients.TryGetValue(a.PatientId, out var p);
            treatments.TryGetValue(a.TreatmentId, out var t);
            return MapDto(a, p, t?.Name ?? "Tratamiento", t?.AnesthesiaLeadMinutes ?? 20,
                voucherSet.Contains(a.Id));
        }).ToList();
    }

    internal static AppointmentDto MapDto(
        Appointment a, Patient? p, string treatmentName, int anesthesiaLeadMin,
        bool hasUploadedVoucher = false)
    {
        var phoneDigits = new string((p?.WhatsAppPhone ?? "").Where(char.IsDigit).ToArray());
        var msg = Uri.EscapeDataString(
            $"Hola {p?.FullName}, su cita {a.Code} para {treatmentName} el {a.ScheduledAt:dd/MM/yyyy hh:mm tt} está registrada.");
        var waUrl = $"https://wa.me/{phoneDigits}?text={msg}";

        return new AppointmentDto(
            a.Id,
            a.Code,
            a.PatientId,
            p?.FullName ?? "Paciente",
            p?.DocumentId ?? "",
            p?.WhatsAppPhone ?? "",
            p?.AllowsSocialMediaPhotos ?? false,
            a.TreatmentId,
            treatmentName,
            anesthesiaLeadMin,
            a.ScheduledAt,
            a.CabinName,
            a.Status,
            a.TotalPriceDop,
            a.DepositAmountDop,
            a.DepositBankName,
            a.DepositReference,
            a.DepositVoucherUrl,
            a.IsDepositVerified,
            a.BalanceAmountDop,
            a.IsBalancePaid,
            a.BalancePaymentMethod,
            a.AnesthesiaAppliedAt,
            [],
            true,
            waUrl,
            a.SuppliesUsed.Select(u => new SupplyUsageDto(
                u.MedicalSupplyId, u.SupplyName, u.LotNumber, u.QuantityUsed, u.UnitCostUsd)).ToList(),
            hasUploadedVoucher);
    }
}

public sealed record BookAppointmentCommand(
    string PatientDocumentId,
    string PatientFullName,
    string PatientWhatsAppPhone,
    string? PatientEmail,
    bool AcceptedPrivacyLaw17213,
    bool AllowsSocialMediaPhotos,
    Guid TreatmentId,
    DateTimeOffset ScheduledAt,
    string? CabinName,
    string? DepositBankName,
    string? DepositReference,
    string? DepositVoucherUrl,
    IReadOnlyList<string>? RequiredPreOpLabs = null) : IRequest<AppointmentDto>;

public sealed class BookAppointmentValidator : AbstractValidator<BookAppointmentCommand>
{
    public BookAppointmentValidator()
    {
        RuleFor(x => x.PatientDocumentId).NotEmpty().MaximumLength(30);
        RuleFor(x => x.PatientFullName).NotEmpty().MaximumLength(150);
        RuleFor(x => x.PatientWhatsAppPhone).NotEmpty().MaximumLength(30);
        RuleFor(x => x.AcceptedPrivacyLaw17213).Equal(true)
            .WithMessage("Debe aceptar el Acuerdo de Privacidad y Consentimiento Médico (Ley 172-13).");
        RuleFor(x => x.TreatmentId).NotEmpty();
        RuleFor(x => x.DepositBankName).MaximumLength(80);
    }
}

public sealed class BookAppointmentHandler(IAppDbContext db, BusinessMetrics metrics)
    : IRequestHandler<BookAppointmentCommand, AppointmentDto>
{
    public async Task<AppointmentDto> Handle(BookAppointmentCommand c, CancellationToken ct)
    {
        var treatment = await db.Treatments.FirstOrDefaultAsync(t => t.Id == c.TreatmentId, ct)
            ?? throw new ValidationException("El tratamiento seleccionado no existe.");

        if (!treatment.IsActive)
            throw new ValidationException($"El procedimiento '{treatment.Name}' está deshabilitado y no admite nuevas citas.");

        var docId = c.PatientDocumentId.Trim();
        var patient = await db.Patients.FirstOrDefaultAsync(p => p.DocumentId == docId, ct);
        if (patient is null)
        {
            patient = Patient.Create(
                docId, c.PatientFullName, c.PatientWhatsAppPhone,
                c.PatientEmail, c.AcceptedPrivacyLaw17213, c.AllowsSocialMediaPhotos);
            db.Patients.Add(patient);
        }
        else
        {
            patient.UpdateContactAndConsent(
                c.PatientFullName, c.PatientWhatsAppPhone, c.PatientEmail,
                c.AcceptedPrivacyLaw17213, c.AllowsSocialMediaPhotos);
        }

        var count = await db.Appointments.CountAsync(ct);
        var code = $"#AS-2026-{880 + count + 1}";

        var appointment = Appointment.Create(
            code, patient.Id, treatment.Id, c.ScheduledAt,
            c.CabinName, treatment.PriceDop,
            c.DepositBankName, c.DepositReference, c.DepositVoucherUrl,
            treatment.GetDefaultLabsList(), treatment.DepositPercentage);

        db.Appointments.Add(appointment);
        await db.SaveChangesAsync(ct);
        metrics.AppointmentCreated();

        return ListAppointmentsHandler.MapDto(
            appointment, patient, treatment.Name, treatment.AnesthesiaLeadMinutes);
    }
}

public sealed record UpdateAppointmentPreOpLabsCommand(
    Guid AppointmentId,
    IReadOnlyList<string> RequiredPreOpLabs,
    bool? ApproveNow = null) : IRequest<AppointmentDto?>;

public sealed class UpdateAppointmentPreOpLabsHandler(IAppDbContext db)
    : IRequestHandler<UpdateAppointmentPreOpLabsCommand, AppointmentDto?>
{
    public async Task<AppointmentDto?> Handle(UpdateAppointmentPreOpLabsCommand c, CancellationToken ct)
    {
        var appt = await db.Appointments
            .Include(a => a.SuppliesUsed)
            .FirstOrDefaultAsync(a => a.Id == c.AppointmentId, ct);
        if (appt is null) return null;

        appt.UpdateRequiredPreOpLabs(c.RequiredPreOpLabs, c.ApproveNow);
        await db.SaveChangesAsync(ct);

        var patient = await db.Patients.AsNoTracking().FirstOrDefaultAsync(p => p.Id == appt.PatientId, ct);
        var treatment = await db.Treatments.AsNoTracking().FirstOrDefaultAsync(t => t.Id == appt.TreatmentId, ct);
        return ListAppointmentsHandler.MapDto(
            appt, patient, treatment?.Name ?? "Tratamiento", treatment?.AnesthesiaLeadMinutes ?? 20);
    }
}

public sealed record AssignAppointmentCabinCommand(
    Guid AppointmentId,
    string CabinName) : IRequest<AppointmentDto?>;

public sealed class AssignAppointmentCabinValidator : AbstractValidator<AssignAppointmentCabinCommand>
{
    public AssignAppointmentCabinValidator()
    {
        RuleFor(x => x.AppointmentId).NotEmpty();
        RuleFor(x => x.CabinName).NotEmpty().MaximumLength(60);
    }
}

public sealed class AssignAppointmentCabinHandler(IAppDbContext db)
    : IRequestHandler<AssignAppointmentCabinCommand, AppointmentDto?>
{
    public async Task<AppointmentDto?> Handle(AssignAppointmentCabinCommand c, CancellationToken ct)
    {
        var appt = await db.Appointments
            .Include(a => a.SuppliesUsed)
            .FirstOrDefaultAsync(a => a.Id == c.AppointmentId, ct);
        if (appt is null) return null;

        if (appt.Status is AppointmentStatus.Completed or AppointmentStatus.Cancelled)
            throw new ValidationException("No se puede cambiar la cabina de una cita completada o cancelada.");

        appt.AssignCabin(c.CabinName);
        await db.SaveChangesAsync(ct);

        var patient = await db.Patients.AsNoTracking().FirstOrDefaultAsync(p => p.Id == appt.PatientId, ct);
        var treatment = await db.Treatments.AsNoTracking().FirstOrDefaultAsync(t => t.Id == appt.TreatmentId, ct);
        return ListAppointmentsHandler.MapDto(
            appt, patient, treatment?.Name ?? "Tratamiento", treatment?.AnesthesiaLeadMinutes ?? 20);
    }
}

public sealed record VerifyAppointmentDepositCommand(
    Guid AppointmentId,
    string? DepositBankName = null,
    string? DepositReference = null) : IRequest<AppointmentDto?>;

public sealed class VerifyAppointmentDepositHandler(IAppDbContext db, BusinessMetrics metrics)
    : IRequestHandler<VerifyAppointmentDepositCommand, AppointmentDto?>
{
    public async Task<AppointmentDto?> Handle(VerifyAppointmentDepositCommand c, CancellationToken ct)
    {
        var appt = await db.Appointments
            .Include(a => a.SuppliesUsed)
            .FirstOrDefaultAsync(a => a.Id == c.AppointmentId, ct);
        if (appt is null) return null;

        appt.VerifyDeposit(c.DepositBankName, c.DepositReference);
        await db.SaveChangesAsync(ct);
        metrics.DepositVerified();

        var patient = await db.Patients.AsNoTracking().FirstOrDefaultAsync(p => p.Id == appt.PatientId, ct);
        var treatment = await db.Treatments.AsNoTracking().FirstOrDefaultAsync(t => t.Id == appt.TreatmentId, ct);
        return ListAppointmentsHandler.MapDto(
            appt, patient, treatment?.Name ?? "Tratamiento", treatment?.AnesthesiaLeadMinutes ?? 20);
    }
}

public sealed record RescheduleAppointmentCommand(
    Guid AppointmentId,
    DateTimeOffset ScheduledAt,
    string? CabinName = null) : IRequest<AppointmentDto?>;

public sealed class RescheduleAppointmentValidator : AbstractValidator<RescheduleAppointmentCommand>
{
    public RescheduleAppointmentValidator()
    {
        RuleFor(x => x.AppointmentId).NotEmpty();
        RuleFor(x => x.CabinName).MaximumLength(40);
    }
}

public sealed class RescheduleAppointmentHandler(IAppDbContext db)
    : IRequestHandler<RescheduleAppointmentCommand, AppointmentDto?>
{
    public async Task<AppointmentDto?> Handle(RescheduleAppointmentCommand c, CancellationToken ct)
    {
        var appt = await db.Appointments
            .Include(a => a.SuppliesUsed)
            .FirstOrDefaultAsync(a => a.Id == c.AppointmentId, ct);
        if (appt is null) return null;

        if (appt.Status is AppointmentStatus.Completed or AppointmentStatus.Cancelled)
            throw new ValidationException("No se puede cambiar la fecha ni la hora de una cita completada.");

        appt.Reschedule(c.ScheduledAt, c.CabinName);
        await db.SaveChangesAsync(ct);

        var patient = await db.Patients.AsNoTracking().FirstOrDefaultAsync(p => p.Id == appt.PatientId, ct);
        var treatment = await db.Treatments.AsNoTracking().FirstOrDefaultAsync(t => t.Id == appt.TreatmentId, ct);
        return ListAppointmentsHandler.MapDto(
            appt, patient, treatment?.Name ?? "Tratamiento", treatment?.AnesthesiaLeadMinutes ?? 20);
    }
}

public sealed record StartTopicalAnesthesiaCommand(Guid AppointmentId) : IRequest<AppointmentDto?>;

public sealed class StartTopicalAnesthesiaHandler(IAppDbContext db)
    : IRequestHandler<StartTopicalAnesthesiaCommand, AppointmentDto?>
{
    public async Task<AppointmentDto?> Handle(StartTopicalAnesthesiaCommand c, CancellationToken ct)
    {
        var appt = await db.Appointments
            .Include(a => a.SuppliesUsed)
            .FirstOrDefaultAsync(a => a.Id == c.AppointmentId, ct);
        if (appt is null) return null;

        appt.StartTopicalAnesthesia();
        await db.SaveChangesAsync(ct);

        var patient = await db.Patients.AsNoTracking().FirstOrDefaultAsync(p => p.Id == appt.PatientId, ct);
        var treatment = await db.Treatments.AsNoTracking().FirstOrDefaultAsync(t => t.Id == appt.TreatmentId, ct);
        return ListAppointmentsHandler.MapDto(
            appt, patient, treatment?.Name ?? "Tratamiento", treatment?.AnesthesiaLeadMinutes ?? 20);
    }
}

public sealed record ApprovePreOpLabsCommand(Guid AppointmentId, string? LabsUrl = null) : IRequest<AppointmentDto?>;

public sealed class ApprovePreOpLabsHandler(IAppDbContext db)
    : IRequestHandler<ApprovePreOpLabsCommand, AppointmentDto?>
{
    public async Task<AppointmentDto?> Handle(ApprovePreOpLabsCommand c, CancellationToken ct)
    {
        var appt = await db.Appointments
            .Include(a => a.SuppliesUsed)
            .FirstOrDefaultAsync(a => a.Id == c.AppointmentId, ct);
        if (appt is null) return null;

        appt.ApprovePreOpLabs(c.LabsUrl);
        await db.SaveChangesAsync(ct);

        var patient = await db.Patients.AsNoTracking().FirstOrDefaultAsync(p => p.Id == appt.PatientId, ct);
        var treatment = await db.Treatments.AsNoTracking().FirstOrDefaultAsync(t => t.Id == appt.TreatmentId, ct);
        return ListAppointmentsHandler.MapDto(
            appt, patient, treatment?.Name ?? "Tratamiento", treatment?.AnesthesiaLeadMinutes ?? 20);
    }
}

public sealed record SupplyConsumptionInput(Guid MedicalSupplyId, decimal QuantityUsed);

public sealed record CompleteAppointmentCommand(
    Guid AppointmentId,
    PaymentMethod BalancePaymentMethod,
    IReadOnlyList<SupplyConsumptionInput> SuppliesConsumed) : IRequest<AppointmentDto?>;

public sealed class CompleteAppointmentHandler(IAppDbContext db, BusinessMetrics metrics)
    : IRequestHandler<CompleteAppointmentCommand, AppointmentDto?>
{
    public async Task<AppointmentDto?> Handle(CompleteAppointmentCommand c, CancellationToken ct)
    {
        var appt = await db.Appointments
            .Include(a => a.SuppliesUsed)
            .FirstOrDefaultAsync(a => a.Id == c.AppointmentId, ct);
        if (appt is null) return null;

        var supplyIds = c.SuppliesConsumed.Select(s => s.MedicalSupplyId).Distinct().ToList();
        var supplies = await db.MedicalSupplies
            .Where(s => supplyIds.Contains(s.Id))
            .ToDictionaryAsync(s => s.Id, ct);

        var usages = new List<AppointmentSupplyUsage>();
        foreach (var item in c.SuppliesConsumed)
        {
            if (!supplies.TryGetValue(item.MedicalSupplyId, out var supply))
                throw new ValidationException($"No existe el insumo médico con ID {item.MedicalSupplyId}");

            if (supply.StockQuantity < item.QuantityUsed)
                metrics.StockShortage();

            supply.DeductStock(item.QuantityUsed);
            usages.Add(AppointmentSupplyUsage.Create(
                supply.Id, supply.Name, supply.CurrentLotNumber ?? "S/L",
                item.QuantityUsed, supply.UnitCostUsd));
            metrics.InventoryUsageLine();
        }

        appt.CompleteAndSettleBalance(c.BalancePaymentMethod, usages);
        await db.SaveChangesAsync(ct);
        metrics.AppointmentCompleted();

        var patient = await db.Patients.AsNoTracking().FirstOrDefaultAsync(p => p.Id == appt.PatientId, ct);
        var treatment = await db.Treatments.AsNoTracking().FirstOrDefaultAsync(t => t.Id == appt.TreatmentId, ct);
        return ListAppointmentsHandler.MapDto(
            appt, patient, treatment?.Name ?? "Tratamiento", treatment?.AnesthesiaLeadMinutes ?? 20);
    }
}
