using AuraSculpt.Application.Abstractions;
using AuraSculpt.Domain.Patients;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AuraSculpt.Application.Patients;

public sealed record PatientDto(
    Guid Id,
    string DocumentId,
    string FullName,
    string WhatsAppPhone,
    string? Email,
    bool AcceptedPrivacyLaw17213,
    bool AllowsSocialMediaPhotos)
{
    public static PatientDto From(Patient p) => new(
        p.Id, p.DocumentId, p.FullName, p.WhatsAppPhone,
        p.Email, p.AcceptedPrivacyLaw17213, p.AllowsSocialMediaPhotos);
}

public sealed record ListPatientsQuery : IRequest<IReadOnlyList<PatientDto>>;

public sealed class ListPatientsHandler(IAppDbContext db)
    : IRequestHandler<ListPatientsQuery, IReadOnlyList<PatientDto>>
{
    public async Task<IReadOnlyList<PatientDto>> Handle(ListPatientsQuery q, CancellationToken ct)
    {
        var list = await db.Patients.AsNoTracking().OrderBy(p => p.FullName).ToListAsync(ct);
        return list.Select(PatientDto.From).ToList();
    }
}

public sealed record UpsertPatientCommand(
    string DocumentId,
    string FullName,
    string WhatsAppPhone,
    string? Email,
    bool AcceptedPrivacyLaw17213,
    bool AllowsSocialMediaPhotos) : IRequest<PatientDto>;

public sealed class UpsertPatientHandler(IAppDbContext db)
    : IRequestHandler<UpsertPatientCommand, PatientDto>
{
    public async Task<PatientDto> Handle(UpsertPatientCommand c, CancellationToken ct)
    {
        var docId = c.DocumentId.Trim();
        var existing = await db.Patients.FirstOrDefaultAsync(p => p.DocumentId == docId, ct);
        if (existing is null)
        {
            existing = Patient.Create(
                docId, c.FullName, c.WhatsAppPhone,
                c.Email, c.AcceptedPrivacyLaw17213, c.AllowsSocialMediaPhotos);
            db.Patients.Add(existing);
        }
        else
        {
            existing.UpdateContactAndConsent(
                c.FullName, c.WhatsAppPhone, c.Email,
                c.AcceptedPrivacyLaw17213, c.AllowsSocialMediaPhotos);
        }

        await db.SaveChangesAsync(ct);
        return PatientDto.From(existing);
    }
}
