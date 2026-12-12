using AuraSculpt.Domain.Invoicing;

namespace AuraSculpt.Application.Invoicing;

public sealed record DgiiConfigDto(
    string Rnc,
    string RazonSocial,
    string NombreComercial,
    DgiiEnvironment Environment,
    string? WebhookUrl,
    bool IsActive);

public sealed record NcfSequenceDto(
    Guid Id,
    NcfType Type,
    long Current,
    long Start,
    long End,
    DateTime ExpirationDate,
    bool IsActive);

public sealed record DgiiSubmissionDto(
    Guid Id,
    Guid AppointmentId,
    NcfType Type,
    string Ncf,
    DgiiStatus Status,
    string? TrackId,
    string? ErrorMessage,
    int RetryCount,
    DateTimeOffset SentAt,
    DateTimeOffset? AcknowledgedAt);

public sealed record CreateDgiiConfigRequest(
    string Rnc,
    string RazonSocial,
    string NombreComercial,
    string ApiKey,
    string ApiSecret,
    byte[] CertificatePfx,
    string CertificatePassword,
    DgiiEnvironment Environment,
    string? WebhookUrl);

public sealed record CreateNcfSequenceRequest(
    NcfType Type,
    long Start,
    long End,
    DateTime ExpirationDate);

public sealed record GenerateInvoiceRequest(
    Guid AppointmentId,
    NcfType Type);

public sealed record InvoiceGeneratedResult(
    Guid SubmissionId,
    string Ncf,
    string XmlSigned,
    string PdfBase64);
