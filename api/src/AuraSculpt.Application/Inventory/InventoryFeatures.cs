using AuraSculpt.Application.Abstractions;
using AuraSculpt.Domain.Inventory;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AuraSculpt.Application.Inventory;

public sealed record MedicalSupplyDto(
    Guid Id,
    string Code,
    string Name,
    SupplyCategory Category,
    string UnitName,
    string StorageLocation,
    string? PreferredSupplier,
    string? CurrentLotNumber,
    DateOnly? CurrentLotExpiry,
    decimal StockQuantity,
    decimal MinStockThreshold,
    decimal UnitCostUsd,
    decimal PatientPriceUsd,
    string StockStatus) // OPTIMO | PEDIR_PRONTO | STOCK_CRITICO
{
    public static MedicalSupplyDto From(MedicalSupply s)
    {
        var status = s.StockQuantity <= 1 || s.StockQuantity <= (s.MinStockThreshold * 0.5m)
            ? "STOCK_CRITICO"
            : s.StockQuantity <= s.MinStockThreshold
                ? "PEDIR_PRONTO"
                : "OPTIMO";

        return new MedicalSupplyDto(
            s.Id, s.Code, s.Name, s.Category, s.UnitName, s.StorageLocation,
            s.PreferredSupplier, s.CurrentLotNumber, s.CurrentLotExpiry,
            s.StockQuantity, s.MinStockThreshold, s.UnitCostUsd, s.PatientPriceUsd, status);
    }
}

public sealed record ListMedicalSuppliesQuery : IRequest<IReadOnlyList<MedicalSupplyDto>>;

public sealed class ListMedicalSuppliesHandler(IAppDbContext db)
    : IRequestHandler<ListMedicalSuppliesQuery, IReadOnlyList<MedicalSupplyDto>>
{
    public async Task<IReadOnlyList<MedicalSupplyDto>> Handle(ListMedicalSuppliesQuery q, CancellationToken ct)
    {
        var items = await db.MedicalSupplies
            .AsNoTracking()
            .OrderBy(s => s.Category)
            .ThenBy(s => s.Name)
            .ToListAsync(ct);

        return items.Select(MedicalSupplyDto.From).ToList();
    }
}

public sealed record CreateMedicalSupplyCommand(
    string Code,
    string Name,
    SupplyCategory Category,
    string UnitName,
    string StorageLocation,
    string? PreferredSupplier,
    string? CurrentLotNumber,
    DateOnly? CurrentLotExpiry,
    decimal InitialStock,
    decimal MinStockThreshold,
    decimal UnitCostUsd,
    decimal PatientPriceUsd) : IRequest<MedicalSupplyDto>;

public sealed class CreateMedicalSupplyValidator : AbstractValidator<CreateMedicalSupplyCommand>
{
    public CreateMedicalSupplyValidator()
    {
        RuleFor(x => x.Code).NotEmpty().MaximumLength(10);
        RuleFor(x => x.Name).NotEmpty().MaximumLength(150);
        RuleFor(x => x.Category).IsInEnum();
        RuleFor(x => x.UnitName).NotEmpty().MaximumLength(30);
        RuleFor(x => x.StorageLocation).NotEmpty().MaximumLength(60);
        RuleFor(x => x.InitialStock).GreaterThanOrEqualTo(0);
        RuleFor(x => x.MinStockThreshold).GreaterThanOrEqualTo(0);
        RuleFor(x => x.UnitCostUsd).GreaterThanOrEqualTo(0);
        RuleFor(x => x.PatientPriceUsd).GreaterThanOrEqualTo(0);
    }
}

public sealed class CreateMedicalSupplyHandler(IAppDbContext db)
    : IRequestHandler<CreateMedicalSupplyCommand, MedicalSupplyDto>
{
    public async Task<MedicalSupplyDto> Handle(CreateMedicalSupplyCommand c, CancellationToken ct)
    {
        var supply = MedicalSupply.Create(
            c.Code, c.Name, c.Category, c.UnitName, c.StorageLocation,
            c.PreferredSupplier, c.CurrentLotNumber, c.CurrentLotExpiry,
            c.InitialStock, c.MinStockThreshold, c.UnitCostUsd, c.PatientPriceUsd);

        db.MedicalSupplies.Add(supply);
        await db.SaveChangesAsync(ct);
        return MedicalSupplyDto.From(supply);
    }
}
