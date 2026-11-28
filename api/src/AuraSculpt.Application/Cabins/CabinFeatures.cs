using AuraSculpt.Application.Abstractions;
using AuraSculpt.Domain.Cabins;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AuraSculpt.Application.Cabins;

public sealed record CabinDto(Guid Id, string Name, string? Description, bool IsActive)
{
    public static CabinDto From(ClinicCabin c) => new(c.Id, c.Name, c.Description, c.IsActive);
}

public sealed record ListCabinsQuery(bool OnlyActive = false) : IRequest<IReadOnlyList<CabinDto>>;

public sealed class ListCabinsHandler(IAppDbContext db)
    : IRequestHandler<ListCabinsQuery, IReadOnlyList<CabinDto>>
{
    public async Task<IReadOnlyList<CabinDto>> Handle(ListCabinsQuery q, CancellationToken ct)
    {
        var query = db.Cabins.AsNoTracking();
        if (q.OnlyActive) query = query.Where(c => c.IsActive);

        var items = await query.OrderBy(c => c.Name).ToListAsync(ct);
        return items.Select(CabinDto.From).ToList();
    }
}

public sealed record CreateCabinCommand(string Name, string? Description) : IRequest<CabinDto>;

public sealed class CreateCabinValidator : AbstractValidator<CreateCabinCommand>
{
    public CreateCabinValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(60);
        RuleFor(x => x.Description).MaximumLength(250);
    }
}

public sealed class CreateCabinHandler(IAppDbContext db)
    : IRequestHandler<CreateCabinCommand, CabinDto>
{
    public async Task<CabinDto> Handle(CreateCabinCommand c, CancellationToken ct)
    {
        var trimmed = c.Name.Trim();
        var exists = await db.Cabins.AnyAsync(x => x.Name.ToLower() == trimmed.ToLower(), ct);
        if (exists)
            throw new ValidationException($"Ya existe una cabina o consultorio con el nombre '{trimmed}'.");

        var created = ClinicCabin.Create(trimmed, c.Description);
        db.Cabins.Add(created);
        await db.SaveChangesAsync(ct);
        return CabinDto.From(created);
    }
}

public sealed record UpdateCabinCommand(Guid Id, string Name, string? Description) : IRequest<CabinDto?>;

public sealed class UpdateCabinValidator : AbstractValidator<UpdateCabinCommand>
{
    public UpdateCabinValidator()
    {
        RuleFor(x => x.Id).NotEmpty();
        RuleFor(x => x.Name).NotEmpty().MaximumLength(60);
        RuleFor(x => x.Description).MaximumLength(250);
    }
}

public sealed class UpdateCabinHandler(IAppDbContext db)
    : IRequestHandler<UpdateCabinCommand, CabinDto?>
{
    public async Task<CabinDto?> Handle(UpdateCabinCommand c, CancellationToken ct)
    {
        var cabin = await db.Cabins.FirstOrDefaultAsync(x => x.Id == c.Id, ct);
        if (cabin is null) return null;

        var oldName = cabin.Name;
        var newName = c.Name.Trim();
        if (!string.Equals(oldName, newName, StringComparison.OrdinalIgnoreCase))
        {
            var duplicate = await db.Cabins.AnyAsync(
                x => x.Id != c.Id && x.Name.ToLower() == newName.ToLower(), ct);
            if (duplicate)
                throw new ValidationException($"Ya existe otra cabina con el nombre '{newName}'.");
        }

        cabin.Update(newName, c.Description);

        if (!string.Equals(oldName, newName, StringComparison.Ordinal))
        {
            var linkedAppointments = await db.Appointments
                .Where(a => a.CabinName == oldName)
                .ToListAsync(ct);
            foreach (var appt in linkedAppointments)
            {
                if (appt.Status is Domain.Appointments.AppointmentStatus.Completed
                    or Domain.Appointments.AppointmentStatus.Cancelled)
                {
                    continue;
                }
                appt.AssignCabin(newName);
            }
        }

        await db.SaveChangesAsync(ct);
        return CabinDto.From(cabin);
    }
}

public sealed record ToggleCabinActiveCommand(Guid Id, bool IsActive) : IRequest<CabinDto?>;

public sealed class ToggleCabinActiveHandler(IAppDbContext db)
    : IRequestHandler<ToggleCabinActiveCommand, CabinDto?>
{
    public async Task<CabinDto?> Handle(ToggleCabinActiveCommand c, CancellationToken ct)
    {
        var cabin = await db.Cabins.FirstOrDefaultAsync(x => x.Id == c.Id, ct);
        if (cabin is null) return null;

        cabin.SetActive(c.IsActive);
        await db.SaveChangesAsync(ct);
        return CabinDto.From(cabin);
    }
}

public sealed record DeleteCabinResultDto(Guid Id, bool Deleted, string Message);

public sealed record DeleteCabinCommand(Guid Id) : IRequest<DeleteCabinResultDto?>;

public sealed class DeleteCabinHandler(IAppDbContext db)
    : IRequestHandler<DeleteCabinCommand, DeleteCabinResultDto?>
{
    public async Task<DeleteCabinResultDto?> Handle(DeleteCabinCommand c, CancellationToken ct)
    {
        var cabin = await db.Cabins.FirstOrDefaultAsync(x => x.Id == c.Id, ct);
        if (cabin is null) return null;

        var count = await db.Appointments.CountAsync(a => a.CabinName == cabin.Name, ct);
        if (count > 0)
        {
            throw new ValidationException(
                $"No se puede eliminar '{cabin.Name}' porque tiene {count} cita(s) asociada(s). Deshabilítala para que no pueda asignarse a nuevas citas.");
        }

        db.Cabins.Remove(cabin);
        await db.SaveChangesAsync(ct);
        return new DeleteCabinResultDto(c.Id, true, $"Cabina '{cabin.Name}' eliminada permanentemente.");
    }
}
