using AuraSculpt.Domain.Common;

namespace AuraSculpt.Domain.Inventory;

public enum SupplyCategory
{
    HyaluronicAcid = 1,
    BotulinumToxin = 2,
    Biostimulator = 3,
    SurgicalMaterial = 4
}

public sealed class MedicalSupply : Entity
{
    private MedicalSupply() { }

    public string Code { get; private set; } = default!; // JV, JU, BX, RD, MC
    public string Name { get; private set; } = default!;
    public SupplyCategory Category { get; private set; }
    public string UnitName { get; private set; } = "viales"; // viales, frascos, cajas
    public string StorageLocation { get; private set; } = "Refrigerador A";
    public string? PreferredSupplier { get; private set; }
    public string? CurrentLotNumber { get; private set; }
    public DateOnly? CurrentLotExpiry { get; private set; }
    public decimal StockQuantity { get; private set; }
    public decimal MinStockThreshold { get; private set; }
    public decimal UnitCostUsd { get; private set; }
    public decimal PatientPriceUsd { get; private set; }

    public static MedicalSupply Create(
        string code, string name, SupplyCategory category, string unitName,
        string storageLocation, string? preferredSupplier, string? currentLotNumber,
        DateOnly? currentLotExpiry, decimal stockQuantity, decimal minStockThreshold,
        decimal unitCostUsd, decimal patientPriceUsd)
    {
        return new MedicalSupply
        {
            Code = code.Trim().ToUpperInvariant(),
            Name = name.Trim(),
            Category = category,
            UnitName = unitName.Trim(),
            StorageLocation = storageLocation.Trim(),
            PreferredSupplier = preferredSupplier?.Trim(),
            CurrentLotNumber = currentLotNumber?.Trim(),
            CurrentLotExpiry = currentLotExpiry,
            StockQuantity = stockQuantity,
            MinStockThreshold = minStockThreshold,
            UnitCostUsd = unitCostUsd,
            PatientPriceUsd = patientPriceUsd
        };
    }

    public void AddStockFromPurchase(decimal quantity, decimal purchaseUnitCostUsd, string lotNumber, DateOnly expiryDate)
    {
        if (quantity <= 0) return;

        var currentTotalValue = StockQuantity > 0 ? StockQuantity * UnitCostUsd : 0m;
        var newTotalQuantity = StockQuantity + quantity;
        UnitCostUsd = Math.Round((currentTotalValue + (quantity * purchaseUnitCostUsd)) / newTotalQuantity, 2);
        StockQuantity = newTotalQuantity;
        CurrentLotNumber = lotNumber.Trim();
        CurrentLotExpiry = expiryDate;
        Touch();
    }

    public void DeductStock(decimal quantity)
    {
        StockQuantity = Math.Max(0, StockQuantity - quantity);
        Touch();
    }
}
