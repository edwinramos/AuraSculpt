using AuraSculpt.Application.Abstractions;
using AuraSculpt.Application.Appointments;
using AuraSculpt.Application.Inventory;
using AuraSculpt.Application.Finance;
using AuraSculpt.Domain.Appointments;
using AuraSculpt.Domain.Purchases;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace AuraSculpt.Application.Finance;

public enum CashMovementType
{
    Deposit50 = 1,
    BalanceSettlement = 2,
    FullAppointmentPayment = 3,
    SupplierPurchase = 4
}

public sealed record CashMovementDto(
    string Id,
    DateTimeOffset OccurredAt,
    string Direction,
    CashMovementType MovementType,
    string ReferenceCode,
    Guid? PatientId,
    Guid? AppointmentId,
    Guid? PurchaseId,
    string CounterpartyName,
    string Concept,
    string PaymentChannel,
    string OriginalCurrency,
    decimal OriginalAmount,
    decimal AmountDop,
    decimal AmountUsd);

public sealed record BankBreakdownDto(string BankName, decimal AmountDop);
public sealed record MethodBreakdownDto(string MethodName, decimal AmountDop);

public sealed record PendingSupplierPayableDto(
    Guid PurchaseId,
    string SupplierName,
    string InvoiceNumber,
    DateOnly? DueDate,
    decimal TotalUsd,
    decimal EquivalentDop);

public sealed record DailyFinancialLedgerDto(
    DateOnly Date,
    // KPI 1: Abonos Previos (50% ACH)
    decimal TotalVerifiedDepositsDop,
    int VerifiedDepositsCount,
    IReadOnlyList<BankBreakdownDto> DepositsByBank,
    // KPI 2: Saldos Liquidados en Cabina
    decimal TotalSettledBalancesDop,
    int CompletedPatientsCount,
    IReadOnlyList<MethodBreakdownDto> BalancesByMethod,
    // KPI 3: Total Facturado Hoy
    decimal TotalBilledTodayDop,
    decimal EquivalentTotalBilledUsd,
    // KPI 4: Consumo de Viales & Margen Clínico
    decimal TotalVialsConsumed,
    decimal TotalSuppliesCostUsd,
    decimal GrossClinicalMarginPercent,
    // Columna Izquierda: Stock del Refrigerador
    IReadOnlyList<MedicalSupplyDto> RefrigeratorSupplies,
    // Columna Derecha: Libro de Conciliación Diaria (Cita x Cita)
    IReadOnlyList<AppointmentDto> AppointmentsLedger,
    // Cuentas por pagar a proveedores (Crédito 30 días)
    IReadOnlyList<PendingSupplierPayableDto> PendingSupplierPayables,
    // Libro de Movimientos Individuales (cada ingreso y cada compra por separado)
    IReadOnlyList<CashMovementDto> Movements);

public sealed record GetDailyFinancialLedgerQuery(DateOnly? Date = null) : IRequest<DailyFinancialLedgerDto>;

public sealed class GetDailyFinancialLedgerHandler(IAppDbContext db, IOptions<FinancialOptions> options)
    : IRequestHandler<GetDailyFinancialLedgerQuery, DailyFinancialLedgerDto>
{
    private readonly decimal DopToUsdRate = options.Value.DopToUsdRate;

    public async Task<DailyFinancialLedgerDto> Handle(GetDailyFinancialLedgerQuery q, CancellationToken ct)
    {
        var targetDate = q.Date ?? DateOnly.FromDateTime(DateTime.UtcNow);
        var start = new DateTimeOffset(targetDate.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero);
        var end = start.AddDays(1);

        var allAppointments = await db.Appointments
            .Include(a => a.SuppliesUsed)
            .AsNoTracking()
            .Where(a => a.Status != AppointmentStatus.Cancelled)
            .OrderBy(a => a.ScheduledAt)
            .ToListAsync(ct);

        var appointments = allAppointments
            .Where(a => a.ScheduledAt >= start && a.ScheduledAt < end)
            .ToList();

        var patientIds = allAppointments.Select(a => a.PatientId).Distinct().ToList();
        var treatmentIds = allAppointments.Select(a => a.TreatmentId).Distinct().ToList();

        var patients = await db.Patients.AsNoTracking()
            .Where(p => patientIds.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id, ct);

        var treatments = await db.Treatments.AsNoTracking()
            .Where(t => treatmentIds.Contains(t.Id))
            .ToDictionaryAsync(t => t.Id, ct);

        // KPI 1: Abonos verificados del día
        var verifiedDeposits = appointments.Where(a => a.IsDepositVerified).ToList();
        var totalDepositsDop = verifiedDeposits.Sum(a => a.DepositAmountDop);
        var depositsByBank = verifiedDeposits
            .GroupBy(a => string.IsNullOrWhiteSpace(a.DepositBankName) ? "Transferencia / Pago Confirmado" : a.DepositBankName)
            .Select(g => new BankBreakdownDto(g.Key, g.Sum(x => x.DepositAmountDop)))
            .ToList();

        // KPI 2: Saldos liquidados en cabina del día
        var settledAppointments = appointments.Where(a => a.IsBalancePaid).ToList();
        var totalBalancesDop = settledAppointments.Sum(a => a.BalanceAmountDop);
        var balancesByMethod = settledAppointments
            .Where(a => a.BalanceAmountDop > 0)
            .GroupBy(a => a.BalancePaymentMethod?.ToString() ?? "Otro")
            .Select(g => new MethodBreakdownDto(g.Key, g.Sum(x => x.BalanceAmountDop)))
            .ToList();

        // KPI 3: Total facturado hoy
        var totalBilledDop = totalDepositsDop + totalBalancesDop;
        var totalBilledUsd = Math.Round(totalBilledDop / DopToUsdRate, 2);

        // KPI 4: Consumo de viales y margen bruto clínico
        var allUsages = appointments.SelectMany(a => a.SuppliesUsed).ToList();
        var totalVialsConsumed = Math.Round(allUsages.Sum(u => u.QuantityUsed), 2);
        var totalSuppliesCostUsd = Math.Round(allUsages.Sum(u => u.QuantityUsed * u.UnitCostUsd), 2);
        var grossMarginPercent = totalBilledUsd > 0
            ? Math.Round(((totalBilledUsd - totalSuppliesCostUsd) / totalBilledUsd) * 100m, 1)
            : 0m;

        var supplies = await db.MedicalSupplies.AsNoTracking()
            .OrderBy(s => s.Category)
            .ThenBy(s => s.Name)
            .ToListAsync(ct);

        var allPurchases = await db.SupplierPurchases
            .Include(p => p.Items)
            .AsNoTracking()
            .ToListAsync(ct);

        var pendingPayables = allPurchases
            .Where(p => p.PaymentStatus == PurchasePaymentStatus.Pending)
            .OrderBy(p => p.DueDate)
            .Select(p => new PendingSupplierPayableDto(
                p.Id, p.SupplierName, p.InvoiceNumber, p.DueDate, p.Total,
                Math.Round(p.Total * DopToUsdRate, 2)))
            .ToList();

        var ledgerDtos = appointments.Select(a =>
        {
            patients.TryGetValue(a.PatientId, out var p);
            treatments.TryGetValue(a.TreatmentId, out var t);
            return ListAppointmentsHandler.MapDto(a, p, t?.Name ?? "Tratamiento", t?.AnesthesiaLeadMinutes ?? 20);
        }).ToList();

        // Libro de movimientos separados (Abonos, Pagos Completos, Liquidación de Saldo y Compras Pagadas)
        var movements = new List<CashMovementDto>();

        foreach (var a in allAppointments)
        {
            patients.TryGetValue(a.PatientId, out var pat);
            treatments.TryGetValue(a.TreatmentId, out var tr);
            var patientName = pat?.FullName ?? "Paciente";
            var treatmentName = tr?.Name ?? "Tratamiento";

            if (a.IsDepositVerified && a.BalanceAmountDop == 0m)
            {
                var channel = !string.IsNullOrWhiteSpace(a.DepositBankName)
                    ? $"{a.DepositBankName}{(string.IsNullOrWhiteSpace(a.DepositReference) ? "" : $" · {a.DepositReference}")}"
                    : "Pago Confirmado (100%)";

                movements.Add(new CashMovementDto(
                    $"{a.Id}:full",
                    a.DepositVerifiedAt ?? a.ScheduledAt,
                    "IN",
                    CashMovementType.FullAppointmentPayment,
                    a.Code,
                    a.PatientId,
                    a.Id,
                    null,
                    patientName,
                    $"Pago Completo (100%) · {treatmentName}",
                    channel,
                    "DOP",
                    a.DepositAmountDop,
                    a.DepositAmountDop,
                    Math.Round(a.DepositAmountDop / DopToUsdRate, 2)));
            }
            else if (a.IsDepositVerified && a.BalanceAmountDop > 0m)
            {
                var channel = !string.IsNullOrWhiteSpace(a.DepositBankName)
                    ? $"{a.DepositBankName}{(string.IsNullOrWhiteSpace(a.DepositReference) ? "" : $" · {a.DepositReference}")}"
                    : "Anticipo Confirmado";

                movements.Add(new CashMovementDto(
                    $"{a.Id}:deposit",
                    a.DepositVerifiedAt ?? a.ScheduledAt,
                    "IN",
                    CashMovementType.Deposit50,
                    a.Code,
                    a.PatientId,
                    a.Id,
                    null,
                    patientName,
                    $"Abono 50% · {treatmentName}",
                    channel,
                    "DOP",
                    a.DepositAmountDop,
                    a.DepositAmountDop,
                    Math.Round(a.DepositAmountDop / DopToUsdRate, 2)));
            }

            if (a.IsBalancePaid && a.BalanceAmountDop > 0m)
            {
                var methodLabel = a.BalancePaymentMethod switch
                {
                    PaymentMethod.CardPos => "Tarjeta POS",
                    PaymentMethod.Cash => "Efectivo",
                    PaymentMethod.BankTransfer => "Transferencia Bancaria",
                    _ => "Liquidación en Cabina"
                };

                movements.Add(new CashMovementDto(
                    $"{a.Id}:balance",
                    a.BalancePaidAt ?? a.UpdatedAt ?? a.ScheduledAt.AddMinutes(45),
                    "IN",
                    CashMovementType.BalanceSettlement,
                    a.Code,
                    a.PatientId,
                    a.Id,
                    null,
                    patientName,
                    $"Liquidación Saldo 50% · {treatmentName}",
                    methodLabel,
                    "DOP",
                    a.BalanceAmountDop,
                    a.BalanceAmountDop,
                    Math.Round(a.BalanceAmountDop / DopToUsdRate, 2)));
            }
        }

        foreach (var p in allPurchases.Where(x => x.PaymentStatus == PurchasePaymentStatus.Paid))
        {
            var itemsSummary = p.Items.Count > 0
                ? string.Join(", ", p.Items.Select(i => $"{i.Quantity}x {i.SupplyName}"))
                : "Insumos clínicos";
            var isUsd = string.Equals(p.Currency, "USD", StringComparison.OrdinalIgnoreCase);
            var amountDop = isUsd ? Math.Round(p.Total * DopToUsdRate, 2) : p.Total;
            var amountUsd = isUsd ? p.Total : Math.Round(p.Total / DopToUsdRate, 2);

            movements.Add(new CashMovementDto(
                $"{p.Id}:purchase",
                p.PaidAt ?? new DateTimeOffset(p.PurchaseDate.ToDateTime(new TimeOnly(12, 0)), TimeSpan.Zero),
                "OUT",
                CashMovementType.SupplierPurchase,
                p.InvoiceNumber,
                null,
                null,
                p.Id,
                p.SupplierName,
                $"Compra de Insumos ({(p.PaymentTerm == PaymentTerm.Cash ? "Contado" : "Pago Crédito 30d")}) · {itemsSummary}",
                p.PaymentTerm == PaymentTerm.Cash ? $"Contado ({p.Currency})" : $"Liquidación Crédito ({p.Currency})",
                p.Currency,
                p.Total,
                amountDop,
                amountUsd));
        }

        movements = movements
            .OrderByDescending(m => m.OccurredAt)
            .ToList();

        return new DailyFinancialLedgerDto(
            targetDate,
            totalDepositsDop,
            verifiedDeposits.Count,
            depositsByBank,
            totalBalancesDop,
            settledAppointments.Count,
            balancesByMethod,
            totalBilledDop,
            totalBilledUsd,
            totalVialsConsumed,
            totalSuppliesCostUsd,
            grossMarginPercent,
            supplies.Select(MedicalSupplyDto.From).ToList(),
            ledgerDtos,
            pendingPayables,
            movements);
    }
}
