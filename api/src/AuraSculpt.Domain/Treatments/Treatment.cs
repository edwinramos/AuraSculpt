using AuraSculpt.Domain.Common;

namespace AuraSculpt.Domain.Treatments;

public sealed class ProcedureCategory : Entity
{
    private ProcedureCategory() { }

    public string Name { get; private set; } = default!;
    public bool IsActive { get; private set; } = true;

    public static ProcedureCategory Create(string name) => new()
    {
        Name = name.Trim(),
        IsActive = true
    };
}

public sealed class Treatment : Entity
{
    private Treatment() { }

    public string Name { get; private set; } = default!;
    public string? Description { get; private set; }
    public string Category { get; private set; } = default!;
    public int DurationMinutes { get; private set; }

    /// <summary>Minutos previos a la cita para preparación en cabina.</summary>
    public int AnesthesiaLeadMinutes { get; private set; }

    public decimal PriceDop { get; private set; }
    /// <summary>Porcentaje requerido para agendar (50 = Abono 50%, 100 = Pago Completo 100% ej. Consulta de Evaluación).</summary>
    public int DepositPercentage { get; private set; } = 50;
    public bool IsActive { get; private set; } = true;

    /// <summary>Analíticas base por defecto separadas por '|' (plantilla del procedimiento).</summary>
    public string DefaultPreOpLabs { get; private set; } = string.Empty;

    public IReadOnlyList<string> GetDefaultLabsList() =>
        string.IsNullOrWhiteSpace(DefaultPreOpLabs)
            ? []
            : DefaultPreOpLabs.Split('|', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

    public static Treatment Create(
        string name, string? description, string category,
        int durationMinutes, int anesthesiaLeadMinutes, decimal priceDop,
        IEnumerable<string>? defaultPreOpLabs = null,
        int depositPercentage = 50)
    {
        var t = new Treatment();
        t.Apply(name, description, category, durationMinutes, anesthesiaLeadMinutes, priceDop, defaultPreOpLabs, depositPercentage);
        return t;
    }

    public void Update(
        string name, string? description, string category,
        int durationMinutes, int anesthesiaLeadMinutes, decimal priceDop,
        IEnumerable<string>? defaultPreOpLabs = null,
        int depositPercentage = 50)
    {
        Apply(name, description, category, durationMinutes, anesthesiaLeadMinutes, priceDop, defaultPreOpLabs, depositPercentage);
        Touch();
    }

    public void SetActive(bool active)
    {
        IsActive = active;
        Touch();
    }

    private void Apply(
        string name, string? description, string category,
        int durationMinutes, int anesthesiaLeadMinutes, decimal priceDop,
        IEnumerable<string>? defaultPreOpLabs,
        int depositPercentage)
    {
        Name = name.Trim();
        Description = description?.Trim();
        Category = category.Trim();
        DurationMinutes = durationMinutes;
        AnesthesiaLeadMinutes = anesthesiaLeadMinutes;
        PriceDop = priceDop;
        DepositPercentage = depositPercentage is 100 ? 100 : 50;
        DefaultPreOpLabs = defaultPreOpLabs is null
            ? string.Empty
            : string.Join('|',
                defaultPreOpLabs.Where(x => !string.IsNullOrWhiteSpace(x)).Select(x => x.Trim()).Distinct());
    }
}
