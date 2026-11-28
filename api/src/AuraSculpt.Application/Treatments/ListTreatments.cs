using AuraSculpt.Application.Abstractions;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AuraSculpt.Application.Treatments;

public sealed record ListTreatmentsQuery(bool OnlyActive = true) : IRequest<IReadOnlyList<TreatmentDto>>;

public sealed class ListTreatmentsHandler(IAppDbContext db)
    : IRequestHandler<ListTreatmentsQuery, IReadOnlyList<TreatmentDto>>
{
    public async Task<IReadOnlyList<TreatmentDto>> Handle(ListTreatmentsQuery q, CancellationToken ct)
    {
        var query = db.Treatments.AsNoTracking();
        if (q.OnlyActive) query = query.Where(t => t.IsActive);

        var items = await query.OrderBy(t => t.Category).ThenBy(t => t.Name).ToListAsync(ct);
        return items.Select(TreatmentDto.From).ToList();
    }
}

public sealed record UpdateTreatmentCommand(
    Guid Id,
    string Name,
    string? Description,
    string Category,
    int DurationMinutes,
    int AnesthesiaLeadMinutes,
    decimal PriceDop,
    IReadOnlyList<string>? DefaultPreOpLabs = null,
    int DepositPercentage = 50) : IRequest<TreatmentDto?>;

public sealed class UpdateTreatmentValidator : AbstractValidator<UpdateTreatmentCommand>
{
    public UpdateTreatmentValidator()
    {
        RuleFor(x => x.Id).NotEmpty();
        RuleFor(x => x.Name).NotEmpty().MaximumLength(150);
        RuleFor(x => x.Description).MaximumLength(1000);
        RuleFor(x => x.Category).NotEmpty().MaximumLength(80);
        RuleFor(x => x.DurationMinutes).InclusiveBetween(5, 480);
        RuleFor(x => x.AnesthesiaLeadMinutes).InclusiveBetween(0, 120);
        RuleFor(x => x.PriceDop).GreaterThan(0);
        RuleFor(x => x.DepositPercentage).Must(p => p is 50 or 100);
    }
}

public sealed class UpdateTreatmentHandler(IAppDbContext db)
    : IRequestHandler<UpdateTreatmentCommand, TreatmentDto?>
{
    public async Task<TreatmentDto?> Handle(UpdateTreatmentCommand c, CancellationToken ct)
    {
        var t = await db.Treatments.FirstOrDefaultAsync(x => x.Id == c.Id, ct);
        if (t is null) return null;

        var catName = c.Category.Trim();
        var exists = await db.ProcedureCategories
            .AnyAsync(x => x.Name.ToLower() == catName.ToLower(), ct);
        if (!exists)
        {
            db.ProcedureCategories.Add(Domain.Treatments.ProcedureCategory.Create(catName));
        }

        t.Update(c.Name, c.Description, catName, c.DurationMinutes, c.AnesthesiaLeadMinutes, c.PriceDop, c.DefaultPreOpLabs, c.DepositPercentage);
        await db.SaveChangesAsync(ct);
        return TreatmentDto.From(t);
    }
}

public sealed record ToggleTreatmentActiveCommand(Guid Id, bool IsActive) : IRequest<TreatmentDto?>;

public sealed class ToggleTreatmentActiveHandler(IAppDbContext db)
    : IRequestHandler<ToggleTreatmentActiveCommand, TreatmentDto?>
{
    public async Task<TreatmentDto?> Handle(ToggleTreatmentActiveCommand c, CancellationToken ct)
    {
        var t = await db.Treatments.FirstOrDefaultAsync(x => x.Id == c.Id, ct);
        if (t is null) return null;
        t.SetActive(c.IsActive);
        await db.SaveChangesAsync(ct);
        return TreatmentDto.From(t);
    }
}

public sealed record DeleteTreatmentResultDto(Guid Id, bool Deleted, string Message);

public sealed record DeleteTreatmentCommand(Guid Id) : IRequest<DeleteTreatmentResultDto?>;

public sealed class DeleteTreatmentHandler(IAppDbContext db)
    : IRequestHandler<DeleteTreatmentCommand, DeleteTreatmentResultDto?>
{
    public async Task<DeleteTreatmentResultDto?> Handle(DeleteTreatmentCommand c, CancellationToken ct)
    {
        var t = await db.Treatments.FirstOrDefaultAsync(x => x.Id == c.Id, ct);
        if (t is null) return null;

        var appointmentsCount = await db.Appointments.CountAsync(a => a.TreatmentId == c.Id, ct);
        if (appointmentsCount > 0)
        {
            throw new ValidationException(
                $"No se puede eliminar '{t.Name}' porque tiene {appointmentsCount} cita(s) registrada(s) en el historial. Deshabilítalo para que no aparezca en nuevas citas.");
        }

        db.Treatments.Remove(t);
        await db.SaveChangesAsync(ct);
        return new DeleteTreatmentResultDto(c.Id, true, $"Procedimiento '{t.Name}' eliminado permanentemente.");
    }
}
