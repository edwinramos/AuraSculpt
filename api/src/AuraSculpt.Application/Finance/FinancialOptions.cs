namespace AuraSculpt.Application.Finance;

// Tasa de conversión DOP -> USD configurada vía configuración de la app.
// Sección: Financial:FX  (default 60.0)
public sealed class FinancialOptions
{
    public decimal DopToUsdRate { get; set; } = 60.0m;
}
