using System.Diagnostics.Metrics;

namespace AuraSculpt.Application.Common;

/// <summary>
/// Contadores de negocio expuestos en /metrics. Nombres sin PII ni identificadores de paciente.
/// </summary>
public sealed class BusinessMetrics
{
    private readonly Meter _meter = new("AuraSculpt", "1.0");

    public Counter<long> LoginAttempts { get; }
    public Counter<long> OtpRequests { get; }
    public Counter<long> OtpVerifications { get; }
    public Counter<long> AppointmentsCreated { get; }
    public Counter<long> DepositsVerified { get; }
    public Counter<long> AppointmentsCompleted { get; }
    public Counter<long> InventoryUsageLines { get; }
    public Counter<long> InventoryReceiptLines { get; }
    public Counter<long> PurchasesCreated { get; }
    public Counter<long> PurchasesUpdated { get; }
    public Counter<long> PurchasesPaid { get; }
    public Counter<long> StockShortages { get; }
    public Counter<long> AuditWriteFailures { get; }

    public BusinessMetrics()
    {
        LoginAttempts = _meter.CreateCounter<long>("login_attempts");
        OtpRequests = _meter.CreateCounter<long>("otp_requests");
        OtpVerifications = _meter.CreateCounter<long>("otp_verifications");
        AppointmentsCreated = _meter.CreateCounter<long>("appointments_created");
        DepositsVerified = _meter.CreateCounter<long>("deposits_verified");
        AppointmentsCompleted = _meter.CreateCounter<long>("appointments_completed");
        InventoryUsageLines = _meter.CreateCounter<long>("inventory_usage_lines");
        InventoryReceiptLines = _meter.CreateCounter<long>("inventory_receipt_lines");
        PurchasesCreated = _meter.CreateCounter<long>("purchases_created");
        PurchasesUpdated = _meter.CreateCounter<long>("purchases_updated");
        PurchasesPaid = _meter.CreateCounter<long>("purchases_paid");
        StockShortages = _meter.CreateCounter<long>("stock_shortages");
        AuditWriteFailures = _meter.CreateCounter<long>("audit_write_failures");
    }

    public void Login(string result) =>
        LoginAttempts.Add(1, new KeyValuePair<string, object?>("result", result));

    public void OtpRequest(string result) =>
        OtpRequests.Add(1, new KeyValuePair<string, object?>("result", result));

    public void OtpVerification(string result) =>
        OtpVerifications.Add(1, new KeyValuePair<string, object?>("result", result));

    public void AppointmentCreated() => AppointmentsCreated.Add(1);
    public void DepositVerified() => DepositsVerified.Add(1);
    public void AppointmentCompleted() => AppointmentsCompleted.Add(1);
    public void InventoryUsageLine() => InventoryUsageLines.Add(1);
    public void InventoryReceiptLine() => InventoryReceiptLines.Add(1);
    public void PurchaseCreated() => PurchasesCreated.Add(1);
    public void PurchaseUpdated() => PurchasesUpdated.Add(1);
    public void PurchasePaid() => PurchasesPaid.Add(1);
    public void StockShortage() => StockShortages.Add(1);
    public void AuditWriteFailure() => AuditWriteFailures.Add(1);
}