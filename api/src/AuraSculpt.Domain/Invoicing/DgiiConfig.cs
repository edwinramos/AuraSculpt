using AuraSculpt.Domain.Common;

namespace AuraSculpt.Domain.Invoicing;

public enum DgiiEnvironment
{
    Certification = 1,
    Production = 2
}

public enum NcfType
{
    CreditoFiscal = 1,
    Consumo = 2,
    Servicios = 31,
    ServiciosExento = 32,
    Mixto = 33,
    RegimenEspecial = 34,
    NotaCredito = 41,
    NotaDebito = 43,
    Anulacion = 44,
    Sustitucion = 45,
    Exportacion = 46
}

public enum DgiiStatus
{
    Pending = 1,
    Sent = 2,
    Acknowledged = 3,
    Rejected = 4,
    Cancelled = 5
}

public sealed class DgiiConfig : Entity
{
    private DgiiConfig() { }

    public string Rnc { get; private set; } = default!;
    public string RazonSocial { get; private set; } = default!;
    public string NombreComercial { get; private set; } = default!;
    public string ApiKeyEncrypted { get; private set; } = default!;
    public string ApiSecretEncrypted { get; private set; } = default!;
    public byte[] CertificatePfxEncrypted { get; private set; } = default!;
    public string CertificatePasswordEncrypted { get; private set; } = default!;
    public DgiiEnvironment Environment { get; private set; } = DgiiEnvironment.Certification;
    public string? WebhookUrl { get; private set; }
    public bool IsActive { get; private set; } = true;

    public static DgiiConfig Create(
        string rnc,
        string razonSocial,
        string nombreComercial,
        string apiKeyEncrypted,
        string apiSecretEncrypted,
        byte[] certificatePfxEncrypted,
        string certificatePasswordEncrypted,
        DgiiEnvironment environment,
        string? webhookUrl = null) => new()
    {
        Rnc = rnc.Trim().ToUpperInvariant(),
        RazonSocial = razonSocial.Trim(),
        NombreComercial = nombreComercial.Trim(),
        ApiKeyEncrypted = apiKeyEncrypted,
        ApiSecretEncrypted = apiSecretEncrypted,
        CertificatePfxEncrypted = certificatePfxEncrypted,
        CertificatePasswordEncrypted = certificatePasswordEncrypted,
        Environment = environment,
        WebhookUrl = webhookUrl,
        IsActive = true
    };

    public void UpdateCredentials(
        string? apiKeyEncrypted,
        string? apiSecretEncrypted,
        byte[]? certificatePfxEncrypted,
        string? certificatePasswordEncrypted,
        DgiiEnvironment? environment,
        string? webhookUrl)
    {
        if (apiKeyEncrypted is not null) ApiKeyEncrypted = apiKeyEncrypted;
        if (apiSecretEncrypted is not null) ApiSecretEncrypted = apiSecretEncrypted;
        if (certificatePfxEncrypted is not null) CertificatePfxEncrypted = certificatePfxEncrypted;
        if (certificatePasswordEncrypted is not null) CertificatePasswordEncrypted = certificatePasswordEncrypted;
        if (environment is not null) Environment = environment.Value;
        if (webhookUrl is not null) WebhookUrl = webhookUrl;
        Touch();
    }

    public void SetActive(bool active)
    {
        IsActive = active;
        Touch();
    }
}
