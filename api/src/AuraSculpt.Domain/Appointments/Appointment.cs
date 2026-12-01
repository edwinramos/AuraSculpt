using AuraSculpt.Domain.Common;

namespace AuraSculpt.Domain.Appointments;

public enum AppointmentStatus
{
    DepositUnderReview = 1,
    Confirmed = 2,
    InAnesthesia = 3, // En Preparación
    InProcedure = 4,
    Completed = 5,
    Cancelled = 6
}

public enum PaymentMethod
{
    BankTransfer = 1,
    CardPos = 2,
    Cash = 3
}

public sealed class Appointment : Entity
{
    private readonly List<AppointmentSupplyUsage> _suppliesUsed = [];
    private Appointment() { }

    public string Code { get; private set; } = default!;
    public Guid PatientId { get; private set; }
    public Guid TreatmentId { get; private set; }
    public DateTimeOffset ScheduledAt { get; private set; }
    public string CabinName { get; private set; } = "Cabina 1";
    public AppointmentStatus Status { get; private set; }

    // Finanzas de la cita (50% abono + 50% saldo en cabina)
    public decimal TotalPriceDop { get; private set; }
    public decimal DepositAmountDop { get; private set; }
    public string DepositBankName { get; private set; } = default!;
    public string? DepositReference { get; private set; }
    public string? DepositVoucherUrl { get; private set; }
    public bool IsDepositVerified { get; private set; }
    public DateTimeOffset? DepositVerifiedAt { get; private set; }

    public decimal BalanceAmountDop { get; private set; }
    public bool IsBalancePaid { get; private set; }
    public DateTimeOffset? BalancePaidAt { get; private set; }
    public PaymentMethod? BalancePaymentMethod { get; private set; }

    // Control clínico y analíticas personalizadas por cita (heredadas del procedimiento + extras del paciente)
    public DateTimeOffset? AnesthesiaAppliedAt { get; private set; }
    public string RequiredPreOpLabs { get; private set; } = string.Empty;
    public string? PreOpLabsUrl { get; private set; }
    public bool ArePreOpLabsApproved { get; private set; }

    public IReadOnlyCollection<AppointmentSupplyUsage> SuppliesUsed => _suppliesUsed.AsReadOnly();

    public IReadOnlyList<string> GetRequiredLabsList() =>
        string.IsNullOrWhiteSpace(RequiredPreOpLabs)
            ? []
            : RequiredPreOpLabs.Split('|', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

    public static Appointment Create(
        string code, Guid patientId, Guid treatmentId, DateTimeOffset scheduledAt,
        string? cabinName, decimal totalPriceDop, string? depositBankName,
        string? depositReference, string? depositVoucherUrl,
        IEnumerable<string>? requiredPreOpLabs = null,
        int depositPercentage = 50)
    {
        var pct = depositPercentage is 100 ? 1.00m : 0.50m;
        var deposit = Math.Round(totalPriceDop * pct, 2);
        var balance = totalPriceDop - deposit;
        var defaultCabin = depositPercentage is 100 ? "Consultorio" : "Cabina 1";

        // Los laboratorios preoperatorios por defecto del tratamiento se aplican
        // a la cita (normalizados: sin espacios, sin duplicados).
        var requiredPreOpLabsValues = requiredPreOpLabs
            is null
                ? []
                : requiredPreOpLabs.Where(l => !string.IsNullOrWhiteSpace(l))
                    .Select(l => l.Trim()).Distinct().ToList();

        return new Appointment
        {
            Code = code.Trim(),
            PatientId = patientId,
            TreatmentId = treatmentId,
            ScheduledAt = scheduledAt,
            CabinName = string.IsNullOrWhiteSpace(cabinName) ? defaultCabin : cabinName.Trim(),
            Status = AppointmentStatus.DepositUnderReview,
            TotalPriceDop = totalPriceDop,
            DepositAmountDop = deposit,
            BalanceAmountDop = balance,
            DepositBankName = string.IsNullOrWhiteSpace(depositBankName) ? string.Empty : depositBankName.Trim(),
            DepositReference = string.IsNullOrWhiteSpace(depositReference) ? null : depositReference.Trim(),
            DepositVoucherUrl = string.IsNullOrWhiteSpace(depositVoucherUrl) ? null : depositVoucherUrl.Trim(),
            IsDepositVerified = false,
            IsBalancePaid = false,
            RequiredPreOpLabs = string.Join('|', requiredPreOpLabsValues),
            ArePreOpLabsApproved = requiredPreOpLabsValues.Count == 0,
        };
    }

    public void UpdateRequiredPreOpLabs(IEnumerable<string> labs, bool? approveNow = null)
    {
        var normalized = labs
            .Where(x => !string.IsNullOrWhiteSpace(x))
            .Select(x => x.Trim())
            .Distinct()
            .ToList();

        RequiredPreOpLabs = string.Join('|', normalized);
        if (normalized.Count == 0)
        {
            ArePreOpLabsApproved = true;
        }
        else if (approveNow.HasValue)
        {
            ArePreOpLabsApproved = approveNow.Value;
        }
        else
        {
            // Si se agregaron nuevas analíticas y no se pidió aprobarlas en el acto, quedan pendientes de revisión
            ArePreOpLabsApproved = false;
        }
        Touch();
    }

    public void Reschedule(DateTimeOffset scheduledAt, string? cabinName = null)
    {
        if (Status is AppointmentStatus.Completed or AppointmentStatus.Cancelled)
            throw new InvalidOperationException("No se puede reprogramar una cita completada o cancelada.");

        ScheduledAt = scheduledAt;
        if (!string.IsNullOrWhiteSpace(cabinName))
            CabinName = cabinName.Trim();
        Touch();
    }

    public void AssignCabin(string cabinName)
    {
        if (Status is AppointmentStatus.Completed or AppointmentStatus.Cancelled)
            throw new InvalidOperationException("No se puede cambiar la cabina de una cita completada o cancelada.");

        CabinName = cabinName.Trim();
        Touch();
    }

    /// <summary>Adjunta o reemplaza el comprobante de abono enviado desde el portal del paciente.</summary>
    public void SetDepositVoucher(string? voucherUrl)
    {
        DepositVoucherUrl = string.IsNullOrWhiteSpace(voucherUrl) ? null : voucherUrl.Trim();
        Touch();
    }

    public void VerifyDeposit(string? depositBankName = null, string? depositReference = null)
    {
        if (depositBankName is not null)
            DepositBankName = depositBankName.Trim();
        if (depositReference is not null)
            DepositReference = string.IsNullOrWhiteSpace(depositReference) ? null : depositReference.Trim();

        var now = DateTimeOffset.UtcNow;
        IsDepositVerified = true;
        DepositVerifiedAt ??= now;
        if (BalanceAmountDop <= 0m)
        {
            IsBalancePaid = true;
            BalancePaidAt ??= DepositVerifiedAt;
            BalancePaymentMethod ??= PaymentMethod.BankTransfer;
        }
        if (Status == AppointmentStatus.DepositUnderReview)
            Status = AppointmentStatus.Confirmed;
        Touch();
    }

    public void StartTopicalAnesthesia()
    {
        AnesthesiaAppliedAt = DateTimeOffset.UtcNow;
        Status = AppointmentStatus.InAnesthesia;
        Touch();
    }

    public void ApprovePreOpLabs(string? labsUrl = null)
    {
        if (!string.IsNullOrWhiteSpace(labsUrl))
            PreOpLabsUrl = labsUrl.Trim();
        ArePreOpLabsApproved = true;
        Touch();
    }

    public void CompleteAndSettleBalance(PaymentMethod paymentMethod, IEnumerable<AppointmentSupplyUsage> suppliesUsed)
    {
        var now = DateTimeOffset.UtcNow;
        IsDepositVerified = true;
        DepositVerifiedAt ??= now;
        IsBalancePaid = true;
        BalancePaidAt ??= now;
        BalancePaymentMethod = paymentMethod;
        Status = AppointmentStatus.Completed;
        _suppliesUsed.Clear();
        _suppliesUsed.AddRange(suppliesUsed);
        Touch();
    }
}

public sealed class AppointmentSupplyUsage : Entity
{
    private AppointmentSupplyUsage() { }

    public Guid AppointmentId { get; private set; }
    public Guid MedicalSupplyId { get; private set; }
    public string SupplyName { get; private set; } = default!;
    public string LotNumber { get; private set; } = default!;
    public decimal QuantityUsed { get; private set; }
    public decimal UnitCostUsd { get; private set; }

    public static AppointmentSupplyUsage Create(
        Guid medicalSupplyId, string supplyName, string lotNumber,
        decimal quantityUsed, decimal unitCostUsd)
    {
        return new AppointmentSupplyUsage
        {
            MedicalSupplyId = medicalSupplyId,
            SupplyName = supplyName.Trim(),
            LotNumber = lotNumber.Trim(),
            QuantityUsed = quantityUsed,
            UnitCostUsd = unitCostUsd
        };
    }
}
