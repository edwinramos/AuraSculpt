using AuraSculpt.Domain.Common;

namespace AuraSculpt.Domain.Purchases;

public enum PaymentTerm
{
    Cash = 1,          // Contado
    Credit30Days = 2   // A crédito (30 días)
}

public enum PurchasePaymentStatus
{
    Paid = 1,
    Pending = 2
}

public sealed class SupplierPurchase : Entity
{
    private readonly List<SupplierPurchaseItem> _items = [];
    private SupplierPurchase() { }

    public string SupplierName { get; private set; } = default!;
    public string InvoiceNumber { get; private set; } = default!; // No. Factura / NCF
    public DateOnly PurchaseDate { get; private set; }
    public PaymentTerm PaymentTerm { get; private set; }
    public DateOnly? DueDate { get; private set; } // Fecha límite de pago (solo si es a crédito)
    public PurchasePaymentStatus PaymentStatus { get; private set; }
    public DateTimeOffset? PaidAt { get; private set; }
    public string Currency { get; private set; } = "USD";
    public decimal Subtotal { get; private set; }
    public decimal TaxItbis { get; private set; }
    public decimal Total { get; private set; }
    public string? InvoicePhotoUrl { get; private set; }
    public IReadOnlyCollection<SupplierPurchaseItem> Items => _items.AsReadOnly();

    public static SupplierPurchase Create(
        string supplierName, string invoiceNumber, DateOnly purchaseDate,
        PaymentTerm paymentTerm, DateOnly? dueDate, string currency,
        bool applyItbis, string? invoicePhotoUrl, IEnumerable<SupplierPurchaseItem> items)
    {
        var itemList = items.ToList();
        var subtotal = itemList.Sum(i => i.Subtotal);
        var tax = applyItbis ? Math.Round(subtotal * 0.18m, 2) : 0m;

        var purchase = new SupplierPurchase
        {
            SupplierName = supplierName.Trim(),
            InvoiceNumber = invoiceNumber.Trim(),
            PurchaseDate = purchaseDate,
            PaymentTerm = paymentTerm,
            DueDate = paymentTerm == PaymentTerm.Credit30Days
                ? (dueDate ?? purchaseDate.AddDays(30))
                : null,
            PaymentStatus = paymentTerm == PaymentTerm.Cash
                ? PurchasePaymentStatus.Paid
                : PurchasePaymentStatus.Pending,
            PaidAt = paymentTerm == PaymentTerm.Cash
                ? (purchaseDate == DateOnly.FromDateTime(DateTime.UtcNow)
                    ? DateTimeOffset.UtcNow
                    : new DateTimeOffset(purchaseDate.ToDateTime(new TimeOnly(12, 0)), TimeSpan.Zero))
                : null,
            Currency = string.IsNullOrWhiteSpace(currency) ? "USD" : currency.Trim().ToUpperInvariant(),
            Subtotal = subtotal,
            TaxItbis = tax,
            Total = subtotal + tax,
            InvoicePhotoUrl = invoicePhotoUrl?.Trim()
        };

        purchase._items.AddRange(itemList);
        return purchase;
    }

    public void Update(
        string supplierName, string invoiceNumber, DateOnly purchaseDate,
        PaymentTerm paymentTerm, DateOnly? dueDate, string currency,
        bool applyItbis, string? invoicePhotoUrl, IEnumerable<SupplierPurchaseItem> items)
    {
        if (PaymentStatus == PurchasePaymentStatus.Paid)
            throw new InvalidOperationException("Una compra pagada ya no puede editarse; solo se puede revisar.");

        var itemList = items.ToList();
        var subtotal = itemList.Sum(i => i.Subtotal);
        var tax = applyItbis ? Math.Round(subtotal * 0.18m, 2) : 0m;

        SupplierName = supplierName.Trim();
        InvoiceNumber = invoiceNumber.Trim();
        PurchaseDate = purchaseDate;
        PaymentTerm = paymentTerm;
        DueDate = paymentTerm == PaymentTerm.Credit30Days
            ? (dueDate ?? purchaseDate.AddDays(30))
            : null;
        if (paymentTerm == PaymentTerm.Cash)
        {
            PaymentStatus = PurchasePaymentStatus.Paid;
            PaidAt ??= purchaseDate == DateOnly.FromDateTime(DateTime.UtcNow)
                ? DateTimeOffset.UtcNow
                : new DateTimeOffset(purchaseDate.ToDateTime(new TimeOnly(12, 0)), TimeSpan.Zero);
        }
        Currency = string.IsNullOrWhiteSpace(currency) ? "USD" : currency.Trim().ToUpperInvariant();
        Subtotal = subtotal;
        TaxItbis = tax;
        Total = subtotal + tax;
        InvoicePhotoUrl = invoicePhotoUrl?.Trim();

        _items.Clear();
        _items.AddRange(itemList);
        Touch();
    }

    public void MarkAsPaid()
    {
        PaymentStatus = PurchasePaymentStatus.Paid;
        PaidAt = DateTimeOffset.UtcNow;
        Touch();
    }
}

public sealed class SupplierPurchaseItem : Entity
{
    private SupplierPurchaseItem() { }

    public Guid SupplierPurchaseId { get; private set; }
    public Guid MedicalSupplyId { get; private set; }
    public string SupplyName { get; private set; } = default!;
    public string LotNumber { get; private set; } = default!;
    public DateOnly ExpiryDate { get; private set; }
    public decimal Quantity { get; private set; }
    public decimal UnitCost { get; private set; }
    public decimal Subtotal { get; private set; }

    public static SupplierPurchaseItem Create(
        Guid medicalSupplyId, string supplyName, string lotNumber,
        DateOnly expiryDate, decimal quantity, decimal unitCost)
    {
        return new SupplierPurchaseItem
        {
            MedicalSupplyId = medicalSupplyId,
            SupplyName = supplyName.Trim(),
            LotNumber = lotNumber.Trim(),
            ExpiryDate = expiryDate,
            Quantity = quantity,
            UnitCost = unitCost,
            Subtotal = Math.Round(quantity * unitCost, 2)
        };
    }
}
