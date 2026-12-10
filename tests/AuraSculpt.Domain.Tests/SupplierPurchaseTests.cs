using AuraSculpt.Domain.Purchases;
using Xunit;

namespace AuraSculpt.Domain.Tests;

public sealed class SupplierPurchaseTests
{
    private static SupplierPurchaseItem CreateItem(decimal quantity, decimal unitCost) =>
        SupplierPurchaseItem.Create(
            Guid.NewGuid(), "Insumo Test", "LOT-NEW", new DateOnly(2027, 12, 31), quantity, unitCost);

    [Fact]
    public void Create_AppliesItbis_AndTotals()
    {
        var purchase = SupplierPurchase.Create(
            "Proveedor Test",
            "INV-001",
            new DateOnly(2026, 12, 15),
            PaymentTerm.Credit30Days,
            null,
            "DOP",
            applyItbis: true,
            invoicePhotoUrl: null,
            new[] { CreateItem(4, 10m) });

        Assert.Equal(40m, purchase.Subtotal);
        Assert.Equal(7.20m, purchase.TaxItbis);
        Assert.Equal(47.20m, purchase.Total);
        Assert.Equal(PurchasePaymentStatus.Pending, purchase.PaymentStatus);
        Assert.Equal(new DateOnly(2027, 1, 14), purchase.DueDate);
        Assert.Equal("DOP", purchase.Currency);
    }

    [Fact]
    public void Create_WithCash_IsImmediatelyPaid()
    {
        var purchase = SupplierPurchase.Create(
            "Proveedor Test",
            "INV-002",
            new DateOnly(2026, 12, 15),
            PaymentTerm.Cash,
            null,
            "DOP",
            applyItbis: false,
            invoicePhotoUrl: null,
            new[] { CreateItem(2, 5m) });

        Assert.Equal(PurchasePaymentStatus.Paid, purchase.PaymentStatus);
        Assert.NotNull(purchase.PaidAt);
        Assert.Equal(10m, purchase.Subtotal);
        Assert.Equal(0m, purchase.TaxItbis);
        Assert.Equal(10m, purchase.Total);
    }
}