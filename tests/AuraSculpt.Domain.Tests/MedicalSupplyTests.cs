using AuraSculpt.Domain.Inventory;
using Xunit;

namespace AuraSculpt.Domain.Tests;

public sealed class MedicalSupplyTests
{
    [Fact]
    public void AddStockFromPurchase_WeightedAverageAndStock()
    {
        var supply = MedicalSupply.Create(
            "S1", "Insumo", SupplyCategory.HyaluronicAcid, "vial", "Refrigerador A",
            null, "LOT-1", new DateOnly(2027, 1, 1), 2, 1, 10m, 20m);

        supply.AddStockFromPurchase(4, 20m, "LOT-2", new DateOnly(2027, 2, 1));

        Assert.Equal(6m, supply.StockQuantity);
        Assert.Equal(16.67m, supply.UnitCostUsd);
        Assert.Equal("LOT-2", supply.CurrentLotNumber);
        Assert.Equal(new DateOnly(2027, 2, 1), supply.CurrentLotExpiry);
    }

    [Fact]
    public void DeductStock_ClampsAtZero()
    {
        var supply = MedicalSupply.Create(
            "S2", "Insumo", SupplyCategory.HyaluronicAcid, "vial", "Refrigerador A",
            null, "LOT-1", new DateOnly(2027, 1, 1), 5, 1, 10m, 20m);

        supply.DeductStock(7);

        Assert.Equal(0m, supply.StockQuantity);
    }
}