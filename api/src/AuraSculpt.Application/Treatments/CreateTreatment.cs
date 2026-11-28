using AuraSculpt.Application.Abstractions;
using AuraSculpt.Domain.Treatments;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AuraSculpt.Application.Treatments;

public sealed record CreateTreatmentCommand(
    string Name,
    string? Description,
    string Category,
    int DurationMinutes,
    int AnesthesiaLeadMinutes,
    decimal PriceDop,
    IReadOnlyList<string>? DefaultPreOpLabs = null,
    int DepositPercentage = 50) : IRequest<TreatmentDto>;

public sealed class CreateTreatmentValidator : AbstractValidator<CreateTreatmentCommand>
{
    public CreateTreatmentValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(150);
        RuleFor(x => x.Description).MaximumLength(1000);
        RuleFor(x => x.Category).NotEmpty().MaximumLength(80);
        RuleFor(x => x.DurationMinutes).InclusiveBetween(5, 480);
        RuleFor(x => x.AnesthesiaLeadMinutes).InclusiveBetween(0, 120);
        RuleFor(x => x.PriceDop).GreaterThan(0);
        RuleFor(x => x.DepositPercentage).Must(p => p is 50 or 100);
    }
}

public sealed class CreateTreatmentHandler(IAppDbContext db)
    : IRequestHandler<CreateTreatmentCommand, TreatmentDto>
{
    public async Task<TreatmentDto> Handle(CreateTreatmentCommand c, CancellationToken ct)
    {
        var catName = c.Category.Trim();
        var exists = await db.ProcedureCategories
            .AnyAsync(x => x.Name.ToLower() == catName.ToLower(), ct);
        if (!exists)
        {
            db.ProcedureCategories.Add(ProcedureCategory.Create(catName));
        }

        var treatment = Treatment.Create(
            c.Name, c.Description, catName,
            c.DurationMinutes, c.AnesthesiaLeadMinutes, c.PriceDop,
            c.DefaultPreOpLabs, c.DepositPercentage);

        db.Treatments.Add(treatment);
        await db.SaveChangesAsync(ct);
        return TreatmentDto.From(treatment);
    }
}

public sealed record ListProcedureCategoriesQuery : IRequest<IReadOnlyList<ProcedureCategoryDto>>;

public sealed class ListProcedureCategoriesHandler(IAppDbContext db)
    : IRequestHandler<ListProcedureCategoriesQuery, IReadOnlyList<ProcedureCategoryDto>>
{
    public async Task<IReadOnlyList<ProcedureCategoryDto>> Handle(ListProcedureCategoriesQuery q, CancellationToken ct)
    {
        var items = await db.ProcedureCategories
            .AsNoTracking()
            .Where(c => c.IsActive)
            .OrderBy(c => c.Name)
            .ToListAsync(ct);

        return items.Select(ProcedureCategoryDto.From).ToList();
    }
}

public sealed record CreateProcedureCategoryCommand(string Name) : IRequest<ProcedureCategoryDto>;

public sealed class CreateProcedureCategoryValidator : AbstractValidator<CreateProcedureCategoryCommand>
{
    public CreateProcedureCategoryValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(80);
    }
}

public sealed class CreateProcedureCategoryHandler(IAppDbContext db)
    : IRequestHandler<CreateProcedureCategoryCommand, ProcedureCategoryDto>
{
    public async Task<ProcedureCategoryDto> Handle(CreateProcedureCategoryCommand c, CancellationToken ct)
    {
        var trimmed = c.Name.Trim();
        var existing = await db.ProcedureCategories
            .FirstOrDefaultAsync(x => x.Name.ToLower() == trimmed.ToLower(), ct);
        if (existing is not null)
            return ProcedureCategoryDto.From(existing);

        var created = ProcedureCategory.Create(trimmed);
        db.ProcedureCategories.Add(created);
        await db.SaveChangesAsync(ct);
        return ProcedureCategoryDto.From(created);
    }
}
