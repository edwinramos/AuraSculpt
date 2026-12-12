namespace AuraSculpt.Application.Invoicing;

using AuraSculpt.Application.Abstractions;
using AuraSculpt.Domain.Invoicing;

public interface IDgiiConfigService
{
    Task<DgiiConfigDto?> GetConfigAsync(CancellationToken ct = default);
    Task<DgiiConfigDto> CreateOrUpdateConfigAsync(CreateDgiiConfigRequest request, CancellationToken ct = default);
    Task SetConfigActiveAsync(bool active, CancellationToken ct = default);
}

public interface INcfSequenceService
{
    Task<IReadOnlyList<NcfSequenceDto>> GetSequencesAsync(CancellationToken ct = default);
    Task<NcfSequenceDto> CreateSequenceAsync(CreateNcfSequenceRequest request, CancellationToken ct = default);
    Task<string> GetNextNcfAsync(NcfType type, CancellationToken ct = default);
    Task SetSequenceActiveAsync(Guid sequenceId, bool active, CancellationToken ct = default);
}

public interface IDgiiSubmissionService
{
    Task<IReadOnlyList<DgiiSubmissionDto>> GetSubmissionsAsync(
        Guid? appointmentId = null,
        DgiiStatus? status = null,
        CancellationToken ct = default);
    Task<DgiiSubmissionDto?> GetByAppointmentIdAsync(Guid appointmentId, CancellationToken ct = default);
    Task<InvoiceGeneratedResult> GenerateInvoiceAsync(GenerateInvoiceRequest request, CancellationToken ct = default);
    Task DispatchPendingAsync(CancellationToken ct = default);
}

public interface IInvoicePdfGenerator
{
    Task<string> GeneratePdfAsync(
        string xmlSigned,
        string ncf,
        string trackId,
        string rncEmisor,
        CancellationToken ct = default);
}

public interface IDgiiClient
{
    Task<DgiiSendResult> SendInvoiceAsync(string xmlSigned, string ncf, CancellationToken ct = default);
    Task<DgiiStatusResult> GetStatusAsync(string trackId, CancellationToken ct = default);
}

public sealed record DgiiSendResult(bool Success, string? TrackId, string? ErrorCode, string? ResponseXml);

public sealed record DgiiStatusResult(bool Acknowledged, string Estado, string ResponseXml);
