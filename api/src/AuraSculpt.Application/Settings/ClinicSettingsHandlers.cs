using AuraSculpt.Application.Abstractions;
using AuraSculpt.Domain.Settings;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AuraSculpt.Application.Settings;

public sealed record ClinicSettingsDto(
    Guid? Id,
    string ClinicName,
    string ClinicSubtitle,
    string DirectorName,
    string SpecialtyLabel,
    string CityCountry,
    string? Address,
    string? Phone,
    string? Email,
    string? Rnc,
    string PatientPortalSubtitle,
    DateTimeOffset? UpdatedAt)
{
    public static ClinicSettingsDto Default() => new(
        Id: null,
        ClinicName: "AuraSculpt",
        ClinicSubtitle: "Suite Clínica",
        DirectorName: string.Empty,
        SpecialtyLabel: string.Empty,
        CityCountry: "República Dominicana",
        Address: null,
        Phone: null,
        Email: null,
        Rnc: null,
        PatientPortalSubtitle: "Portal del paciente",
        UpdatedAt: null);

    public static ClinicSettingsDto FromEntity(ClinicSettings entity) => new(
        entity.Id,
        entity.ClinicName,
        entity.ClinicSubtitle,
        entity.DirectorName,
        entity.SpecialtyLabel,
        entity.CityCountry,
        entity.Address,
        entity.Phone,
        entity.Email,
        entity.Rnc,
        entity.PatientPortalSubtitle,
        entity.UpdatedAt ?? entity.CreatedAt);
}

public sealed record GetClinicSettingsQuery : IRequest<ClinicSettingsDto>;

public sealed class GetClinicSettingsHandler(IAppDbContext db)
    : IRequestHandler<GetClinicSettingsQuery, ClinicSettingsDto>
{
    public async Task<ClinicSettingsDto> Handle(GetClinicSettingsQuery request, CancellationToken ct)
    {
        var entity = await db.ClinicSettings
            .AsNoTracking()
            .OrderBy(x => x.CreatedAt)
            .FirstOrDefaultAsync(ct);

        return entity is null ? ClinicSettingsDto.Default() : ClinicSettingsDto.FromEntity(entity);
    }
}

public sealed record UpdateClinicSettingsCommand(
    string ClinicName,
    string? ClinicSubtitle,
    string? DirectorName,
    string? SpecialtyLabel,
    string? CityCountry,
    string? Address,
    string? Phone,
    string? Email,
    string? Rnc,
    string? PatientPortalSubtitle) : IRequest<ClinicSettingsDto>;

internal sealed class UpdateClinicSettingsValidator : AbstractValidator<UpdateClinicSettingsCommand>
{
    public UpdateClinicSettingsValidator()
    {
        RuleFor(x => x.ClinicName)
            .NotEmpty().WithMessage("El nombre de la clínica es obligatorio.")
            .MinimumLength(2).WithMessage("El nombre de la clínica debe tener al menos 2 caracteres.")
            .MaximumLength(120).WithMessage("El nombre de la clínica no puede superar 120 caracteres.");

        RuleFor(x => x.ClinicSubtitle)
            .MaximumLength(160).WithMessage("El subtítulo no puede superar 160 caracteres.");

        RuleFor(x => x.DirectorName)
            .MaximumLength(120).WithMessage("El nombre del director/especialista no puede superar 120 caracteres.");

        RuleFor(x => x.SpecialtyLabel)
            .MaximumLength(120).WithMessage("La especialidad no puede superar 120 caracteres.");

        RuleFor(x => x.CityCountry)
            .MaximumLength(120).WithMessage("La ciudad o país no puede superar 120 caracteres.");

        RuleFor(x => x.Address)
            .MaximumLength(250).WithMessage("La dirección no puede superar 250 caracteres.");

        RuleFor(x => x.Phone)
            .MaximumLength(40).WithMessage("El teléfono no puede superar 40 caracteres.");

        RuleFor(x => x.Email)
            .MaximumLength(150).WithMessage("El correo no puede superar 150 caracteres.")
            .EmailAddress().When(x => !string.IsNullOrWhiteSpace(x.Email))
            .WithMessage("El correo de la clínica no es válido.");

        RuleFor(x => x.Rnc)
            .MaximumLength(20).WithMessage("El RNC no puede superar 20 caracteres.");

        RuleFor(x => x.PatientPortalSubtitle)
            .MaximumLength(120).WithMessage("El subtítulo del portal del paciente no puede superar 120 caracteres.");
    }
}

public sealed class UpdateClinicSettingsHandler(IAppDbContext db)
    : IRequestHandler<UpdateClinicSettingsCommand, ClinicSettingsDto>
{
    public async Task<ClinicSettingsDto> Handle(UpdateClinicSettingsCommand request, CancellationToken ct)
    {
        var entity = await db.ClinicSettings
            .OrderBy(x => x.CreatedAt)
            .FirstOrDefaultAsync(ct);

        if (entity is null)
        {
            entity = ClinicSettings.Create(
                request.ClinicName,
                request.ClinicSubtitle,
                request.DirectorName,
                request.SpecialtyLabel,
                request.CityCountry,
                request.Address,
                request.Phone,
                request.Email,
                request.Rnc,
                request.PatientPortalSubtitle);
            db.ClinicSettings.Add(entity);
        }
        else
        {
            entity.Update(
                request.ClinicName,
                request.ClinicSubtitle,
                request.DirectorName,
                request.SpecialtyLabel,
                request.CityCountry,
                request.Address,
                request.Phone,
                request.Email,
                request.Rnc,
                request.PatientPortalSubtitle);
        }

        await db.SaveChangesAsync(ct);
        return ClinicSettingsDto.FromEntity(entity);
    }
}
