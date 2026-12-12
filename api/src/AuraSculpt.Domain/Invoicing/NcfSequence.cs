using AuraSculpt.Domain.Common;

namespace AuraSculpt.Domain.Invoicing;

public sealed class NcfSequence : Entity
{
    private NcfSequence() { }

    public Guid DgiiConfigId { get; private set; }
    public NcfType Type { get; private set; }
    public long Current { get; private set; }
    public long Start { get; private set; }
    public long End { get; private set; }
    public DateTime ExpirationDate { get; private set; }
    public bool IsActive { get; private set; } = true;

    public static NcfSequence Create(
        Guid dgiiConfigId,
        NcfType type,
        long start,
        long end,
        DateTime expirationDate) => new()
    {
        DgiiConfigId = dgiiConfigId,
        Type = type,
        Current = start - 1,
        Start = start,
        End = end,
        ExpirationDate = expirationDate,
        IsActive = true
    };

    public string NextNcf()
    {
        if (!IsActive) throw new InvalidOperationException("Secuencia NCF inactiva.");
        if (DateTime.UtcNow.Date > ExpirationDate.Date) throw new InvalidOperationException("Secuencia NCF expirada.");
        if (Current >= End) throw new InvalidOperationException("Secuencia NCF agotada.");

        Current++;
        var prefix = Type switch
        {
            NcfType.CreditoFiscal => "E31",
            NcfType.Consumo => "E32",
            NcfType.Servicios => "E31",
            NcfType.ServiciosExento => "E32",
            NcfType.Mixto => "E33",
            NcfType.RegimenEspecial => "E34",
            NcfType.NotaCredito => "E41",
            NcfType.NotaDebito => "E43",
            NcfType.Anulacion => "E44",
            NcfType.Sustitucion => "E45",
            NcfType.Exportacion => "E46",
            _ => "E31"
        };
        return $"{prefix}{Current:D11}";
    }

    public void SetActive(bool active)
    {
        IsActive = active;
        Touch();
    }
}
