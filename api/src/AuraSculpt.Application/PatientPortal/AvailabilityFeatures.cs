using AuraSculpt.Application.Abstractions;
using AuraSculpt.Domain.Appointments;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AuraSculpt.Application.PatientPortal;

public sealed record AvailableSlotDto(string Time, DateTimeOffset StartsAt);

/// <summary>
/// Horarios reales del consultorio para una fecha: excluye citas ya agendadas
/// y todo lo que no pueda reservarse con 2 horas de anticipación.
/// </summary>
public sealed record GetAvailableSlotsQuery(DateOnly Date) : IRequest<IReadOnlyList<AvailableSlotDto>>;

public sealed class GetAvailableSlotsHandler(IAppDbContext db)
    : IRequestHandler<GetAvailableSlotsQuery, IReadOnlyList<AvailableSlotDto>>
{
    private static readonly TimeSpan SlotLength = TimeSpan.FromMinutes(30);
    private static readonly TimeSpan LeadTime = TimeSpan.FromHours(2);
    private const int FirstMinute = 8 * 60;   // 08:00
    private const int LastMinute = 17 * 60;   // 17:00

    public async Task<IReadOnlyList<AvailableSlotDto>> Handle(GetAvailableSlotsQuery q, CancellationToken ct)
    {
        var offset = ClinicOffset();
        var localMidnight = new DateTime(q.Date.Year, q.Date.Month, q.Date.Day, 0, 0, 0);
        var dayStart = new DateTimeOffset(localMidnight, offset).ToUniversalTime();
        var dayEnd = dayStart.AddDays(1);

        var appointments = await db.Appointments
            .AsNoTracking()
            .Where(a => a.Status != AppointmentStatus.Cancelled
                     && a.ScheduledAt >= dayStart.AddDays(-1)
                     && a.ScheduledAt < dayEnd)
            .ToListAsync(ct);

        var treatmentIds = appointments.Select(a => a.TreatmentId).Distinct().ToList();
        var treatments = await db.Treatments
            .AsNoTracking()
            .Where(t => treatmentIds.Contains(t.Id))
            .ToDictionaryAsync(t => t.Id, ct);

        var busy = appointments.Select(a => (
            Start: a.ScheduledAt,
            End: a.ScheduledAt.AddMinutes(treatments.TryGetValue(a.TreatmentId, out var t)
                ? Math.Max(15, t.DurationMinutes)
                : 30))).ToList();

        var earliest = DateTimeOffset.UtcNow.Add(LeadTime);
        var slots = new List<AvailableSlotDto>();

        for (var minute = FirstMinute; minute <= LastMinute; minute += (int)SlotLength.TotalMinutes)
        {
            var start = new DateTimeOffset(localMidnight.AddMinutes(minute), offset);
            if (start < earliest) continue;

            var end = start.Add(SlotLength);
            if (busy.Any(b => start < b.End && end > b.Start)) continue;

            slots.Add(new AvailableSlotDto(start.ToString("HH:mm"), start));
        }

        return slots;
    }

    private static TimeSpan ClinicOffset()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById("America/Santo_Domingo")
                .GetUtcOffset(DateTime.UtcNow);
        }
        catch (TimeZoneNotFoundException)
        {
            return TimeSpan.FromHours(-4); // República Dominicana no usa horario de verano.
        }
    }
}
