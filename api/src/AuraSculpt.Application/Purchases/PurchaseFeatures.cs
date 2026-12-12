using AuraSculpt.Application.Abstractions;
using AuraSculpt.Domain.Purchases;
using FluentValidation;
using AuraSculpt.Application.Common;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AuraSculpt.Application.Purchases;

public sealed record PurchaseItemInput(
    Guid MedicalSupplyId,
    string LotNumber,
    DateOnly ExpiryDate,
    decimal Quantity,
    decimal UnitCost);

public sealed record StockImpactPreviewDto(
    Guid MedicalSupplyId,
    string SupplyName,
    decimal PreviousStock,
    decimal NewStock,
    decimal UpdatedAverageCostUsd);

public sealed record SupplierPurchaseItemDto(
    Guid Id,
    Guid MedicalSupplyId,
    string SupplyName,
    string LotNumber,
    DateOnly ExpiryDate,
    decimal Quantity,
    decimal UnitCost,
    decimal Subtotal);

public sealed record SupplierPurchaseDto(
    Guid Id,
    string SupplierName,
    string InvoiceNumber,
    DateOnly PurchaseDate,
    PaymentTerm PaymentTerm,
    DateOnly? DueDate,
    PurchasePaymentStatus PaymentStatus,
    DateTimeOffset? PaidAt,
    string Currency,
    decimal Subtotal,
    decimal TaxItbis,
    decimal Total,
    decimal EquivalentTotalDop,
    string? InvoicePhotoUrl,
    IReadOnlyList<SupplierPurchaseItemDto> Items,
    IReadOnlyList<StockImpactPreviewDto> StockImpacts);

public sealed record RegisterSupplierPurchaseCommand(
    string SupplierName,
    string InvoiceNumber,
    DateOnly PurchaseDate,
    PaymentTerm PaymentTerm,
    DateOnly? DueDate,
    string Currency,
    bool ApplyItbis,
    string? InvoicePhotoUrl,
    IReadOnlyList<PurchaseItemInput> Items) : IRequest<SupplierPurchaseDto>;

public sealed class RegisterSupplierPurchaseValidator : AbstractValidator<RegisterSupplierPurchaseCommand>
{
    public RegisterSupplierPurchaseValidator()
    {
        RuleFor(x => x.SupplierName).NotEmpty().MaximumLength(150);
        RuleFor(x => x.InvoiceNumber).NotEmpty().MaximumLength(50);
        RuleFor(x => x.PaymentTerm).IsInEnum();
        RuleFor(x => x.Items).NotEmpty();
        RuleForEach(x => x.Items).ChildRules(item =>
        {
            item.RuleFor(i => i.MedicalSupplyId).NotEmpty();
            item.RuleFor(i => i.LotNumber).NotEmpty().MaximumLength(50);
            item.RuleFor(i => i.Quantity).GreaterThan(0);
            item.RuleFor(i => i.UnitCost).GreaterThan(0);
        });
    }
}

public sealed class RegisterSupplierPurchaseHandler(IAppDbContext db, BusinessMetrics metrics)
    : IRequestHandler<RegisterSupplierPurchaseCommand, SupplierPurchaseDto>
{
    private const decimal UsdToDopRate = 60.0m;

    public async Task<SupplierPurchaseDto> Handle(RegisterSupplierPurchaseCommand c, CancellationToken ct)
    {
        var supplyIds = c.Items.Select(i => i.MedicalSupplyId).Distinct().ToList();
        var supplies = await db.MedicalSupplies
            .Where(s => supplyIds.Contains(s.Id))
            .ToDictionaryAsync(s => s.Id, ct);

        var domainItems = new List<SupplierPurchaseItem>();
        var impacts = new List<StockImpactPreviewDto>();

        foreach (var line in c.Items)
        {
            if (!supplies.TryGetValue(line.MedicalSupplyId, out var supply))
                throw new ValidationException($"No existe el insumo con ID {line.MedicalSupplyId}");

            var prevStock = supply.StockQuantity;
            supply.AddStockFromPurchase(line.Quantity, line.UnitCost, line.LotNumber, line.ExpiryDate);

            domainItems.Add(SupplierPurchaseItem.Create(
                supply.Id, supply.Name, line.LotNumber, line.ExpiryDate, line.Quantity, line.UnitCost));
            metrics.InventoryReceiptLine();

            impacts.Add(new StockImpactPreviewDto(
                supply.Id, supply.Name, prevStock, supply.StockQuantity, supply.UnitCostUsd));
        }

        var purchase = SupplierPurchase.Create(
            c.SupplierName, c.InvoiceNumber, c.PurchaseDate,
            c.PaymentTerm, c.DueDate, c.Currency, c.ApplyItbis,
            c.InvoicePhotoUrl, domainItems);

        db.SupplierPurchases.Add(purchase);
        await db.SaveChangesAsync(ct);
        metrics.PurchaseCreated();

        return MapDto(purchase, impacts);
    }

    internal static SupplierPurchaseDto MapDto(
        SupplierPurchase p, IReadOnlyList<StockImpactPreviewDto> impacts) => new(
        p.Id,
        p.SupplierName,
        p.InvoiceNumber,
        p.PurchaseDate,
        p.PaymentTerm,
        p.DueDate,
        p.PaymentStatus,
        p.PaidAt,
        p.Currency,
        p.Subtotal,
        p.TaxItbis,
        p.Total,
        p.Currency == "USD" ? Math.Round(p.Total * UsdToDopRate, 2) : p.Total,
        p.InvoicePhotoUrl,
        p.Items.Select(i => new SupplierPurchaseItemDto(
            i.Id, i.MedicalSupplyId, i.SupplyName, i.LotNumber,
            i.ExpiryDate, i.Quantity, i.UnitCost, i.Subtotal)).ToList(),
        impacts);
}

public sealed record ListSupplierPurchasesQuery(PurchasePaymentStatus? Status = null)
    : IRequest<IReadOnlyList<SupplierPurchaseDto>>;

public sealed class ListSupplierPurchasesHandler(IAppDbContext db)
    : IRequestHandler<ListSupplierPurchasesQuery, IReadOnlyList<SupplierPurchaseDto>>
{
    public async Task<IReadOnlyList<SupplierPurchaseDto>> Handle(ListSupplierPurchasesQuery q, CancellationToken ct)
    {
        var query = db.SupplierPurchases.Include(p => p.Items).AsNoTracking();
        if (q.Status.HasValue)
            query = query.Where(p => p.PaymentStatus == q.Status.Value);

        var list = await query.OrderByDescending(p => p.PurchaseDate).ToListAsync(ct);
        return list.Select(p => RegisterSupplierPurchaseHandler.MapDto(p, [])).ToList();
    }
}

public sealed record UpdateSupplierPurchaseCommand(
    Guid Id,
    string SupplierName,
    string InvoiceNumber,
    DateOnly PurchaseDate,
    PaymentTerm PaymentTerm,
    DateOnly? DueDate,
    string Currency,
    bool ApplyItbis,
    string? InvoicePhotoUrl,
    IReadOnlyList<PurchaseItemInput> Items) : IRequest<SupplierPurchaseDto?>;

public sealed class UpdateSupplierPurchaseHandler(IAppDbContext db, BusinessMetrics metrics)
    : IRequestHandler<UpdateSupplierPurchaseCommand, SupplierPurchaseDto?>
{
    public async Task<SupplierPurchaseDto?> Handle(UpdateSupplierPurchaseCommand c, CancellationToken ct)
    {
        var purchase = await db.SupplierPurchases
            .Include(p => p.Items)
            .FirstOrDefaultAsync(p => p.Id == c.Id, ct);

        if (purchase is null) return null;

        if (purchase.PaymentStatus == PurchasePaymentStatus.Paid)
        {
            throw new ValidationException(
            [
                new FluentValidation.Results.ValidationFailure(
                    nameof(purchase.PaymentStatus),
                    "Las compras pagadas ya no se pueden editar, solo revisar.")
            ]);
        }

        var allSupplyIds = purchase.Items.Select(i => i.MedicalSupplyId)
            .Concat(c.Items.Select(i => i.MedicalSupplyId))
            .Distinct()
            .ToList();

        var supplies = await db.MedicalSupplies
            .Where(s => allSupplyIds.Contains(s.Id))
            .ToDictionaryAsync(s => s.Id, ct);

        // 1. Revertir las cantidades anteriores del stock
        foreach (var oldItem in purchase.Items)
        {
            if (supplies.TryGetValue(oldItem.MedicalSupplyId, out var oldSupply))
            {
                if (oldSupply.StockQuantity < oldItem.Quantity)
                    metrics.StockShortage();

                oldSupply.DeductStock(oldItem.Quantity);
            }
        }

        // Eliminar items anteriores explícitamente
        db.SupplierPurchaseItems.RemoveRange(purchase.Items);

        // 2. Aplicar las nuevas líneas y calcular impactos
        var domainItems = new List<SupplierPurchaseItem>();
        var impacts = new List<StockImpactPreviewDto>();

        foreach (var line in c.Items)
        {
            if (!supplies.TryGetValue(line.MedicalSupplyId, out var supply))
                throw new ValidationException($"No existe el insumo con ID {line.MedicalSupplyId}");

            var prevStock = supply.StockQuantity;
            supply.AddStockFromPurchase(line.Quantity, line.UnitCost, line.LotNumber, line.ExpiryDate);

            domainItems.Add(SupplierPurchaseItem.Create(
                supply.Id, supply.Name, line.LotNumber, line.ExpiryDate, line.Quantity, line.UnitCost));
            metrics.InventoryReceiptLine();

            impacts.Add(new StockImpactPreviewDto(
                supply.Id, supply.Name, prevStock, supply.StockQuantity, supply.UnitCostUsd));
        }

        purchase.Update(
            c.SupplierName, c.InvoiceNumber, c.PurchaseDate,
            c.PaymentTerm, c.DueDate, c.Currency, c.ApplyItbis,
            c.InvoicePhotoUrl, domainItems);
        await db.SaveChangesAsync(ct);
        metrics.PurchaseUpdated();
        return RegisterSupplierPurchaseHandler.MapDto(purchase, impacts);
    }
}

public sealed record MarkPurchasePaidCommand(Guid PurchaseId) : IRequest<SupplierPurchaseDto?>;

public sealed class MarkPurchasePaidHandler(IAppDbContext db, BusinessMetrics metrics)
    : IRequestHandler<MarkPurchasePaidCommand, SupplierPurchaseDto?>
{
    public async Task<SupplierPurchaseDto?> Handle(MarkPurchasePaidCommand c, CancellationToken ct)
    {
        var purchase = await db.SupplierPurchases
            .Include(p => p.Items)
            .FirstOrDefaultAsync(p => p.Id == c.PurchaseId, ct);

        if (purchase is null) return null;

        if (purchase.PaymentStatus == PurchasePaymentStatus.Paid)
        {
            throw new ValidationException(
            [
                new FluentValidation.Results.ValidationFailure(
                    nameof(purchase.PaymentStatus),
                    "Esta compra ya se encuentra pagada.")
            ]);
        }
        purchase.MarkAsPaid();
        await db.SaveChangesAsync(ct);
        metrics.PurchasePaid();
        return RegisterSupplierPurchaseHandler.MapDto(purchase, []);
    }
}
