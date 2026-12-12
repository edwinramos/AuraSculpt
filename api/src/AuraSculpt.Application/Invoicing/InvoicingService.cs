using AuraSculpt.Application.Abstractions;
using AuraSculpt.Application.Invoicing;
using AuraSculpt.Domain.Invoicing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace AuraSculpt.Application.Invoicing;

public sealed class InvoicingService : 
    IDgiiConfigService,
    INcfSequenceService,
    IDgiiSubmissionService
{
    private readonly IAppDbContext _db;
    private readonly EcfXmlGenerator _xmlGenerator;
    private readonly IDgiiClient _dgiiClient;
    private readonly IInvoicePdfGenerator _pdfGenerator;
    private readonly ILogger<InvoicingService> _logger;

    public InvoicingService(
        IAppDbContext db,
        EcfXmlGenerator xmlGenerator,
        IDgiiClient dgiiClient,
        IInvoicePdfGenerator pdfGenerator,
        ILogger<InvoicingService> logger)
    {
        _db = db;
        _xmlGenerator = xmlGenerator;
        _dgiiClient = dgiiClient;
        _pdfGenerator = pdfGenerator;
        _logger = logger;
    }

    #region IDgiiConfigService

    public async Task<DgiiConfigDto?> GetConfigAsync(CancellationToken ct = default)
    {
        var config = await _db.DgiiConfigs
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.IsActive, ct);

        return config is null ? null : MapConfig(config);
    }

    public async Task<DgiiConfigDto> CreateOrUpdateConfigAsync(
        CreateDgiiConfigRequest request,
        CancellationToken ct = default)
    {
        var existing = await _db.DgiiConfigs.FirstOrDefaultAsync(c => c.IsActive, ct);

        if (existing is null)
        {
            var config = DgiiConfig.Create(
                request.Rnc,
                request.RazonSocial,
                request.NombreComercial,
                request.ApiKey, // En producción: encriptar
                request.ApiSecret, // En producción: encriptar
                request.CertificatePfx, // En producción: encriptar
                request.CertificatePassword, // En producción: encriptar
                request.Environment,
                request.WebhookUrl);

            _db.DgiiConfigs.Add(config);
            await _db.SaveChangesAsync(ct);
            _logger.LogInformation("Configuración DGII creada: RNC={Rnc}", request.Rnc);
            return MapConfig(config);
        }
        else
        {
            existing.UpdateCredentials(
                request.ApiKey,
                request.ApiSecret,
                request.CertificatePfx,
                request.CertificatePassword,
                request.Environment,
                request.WebhookUrl);

            await _db.SaveChangesAsync(ct);
            _logger.LogInformation("Configuración DGII actualizada: RNC={Rnc}", request.Rnc);
            return MapConfig(existing);
        }
    }

    public async Task SetConfigActiveAsync(bool active, CancellationToken ct = default)
    {
        var config = await _db.DgiiConfigs.FirstOrDefaultAsync(c => c.IsActive, ct);
        if (config is not null)
        {
            config.SetActive(active);
            await _db.SaveChangesAsync(ct);
        }
    }

    #endregion

    #region INcfSequenceService

    public async Task<IReadOnlyList<NcfSequenceDto>> GetSequencesAsync(CancellationToken ct = default)
    {
        var sequences = await _db.NcfSequences
            .AsNoTracking()
            .OrderBy(s => s.Type)
            .ToListAsync(ct);

        return sequences.Select(MapSequence).ToList();
    }

    public async Task<NcfSequenceDto> CreateSequenceAsync(
        CreateNcfSequenceRequest request,
        CancellationToken ct = default)
    {
        var config = await _db.DgiiConfigs.FirstOrDefaultAsync(c => c.IsActive, ct)
            ?? throw new InvalidOperationException("Configuración DGII no encontrada.");

        var sequence = NcfSequence.Create(config.Id, request.Type, request.Start, request.End, request.ExpirationDate);
        _db.NcfSequences.Add(sequence);
        await _db.SaveChangesAsync(ct);

        _logger.LogInformation("Secuencia NCF creada: Type={Type}, Start={Start}, End={End}", request.Type, request.Start, request.End);
        return MapSequence(sequence);
    }

    public async Task<string> GetNextNcfAsync(NcfType type, CancellationToken ct = default)
    {
        var sequence = await _db.NcfSequences
            .FirstOrDefaultAsync(s => s.Type == type && s.IsActive, ct)
            ?? throw new InvalidOperationException($"No hay secuencia NCF activa para tipo {type}.");

        var ncf = sequence.NextNcf();
        await _db.SaveChangesAsync(ct);
        return ncf;
    }

    public async Task SetSequenceActiveAsync(Guid sequenceId, bool active, CancellationToken ct = default)
    {
        var sequence = await _db.NcfSequences.FirstOrDefaultAsync(s => s.Id == sequenceId, ct);
        if (sequence is not null)
        {
            sequence.SetActive(active);
            await _db.SaveChangesAsync(ct);
        }
    }

    #endregion

    #region IDgiiSubmissionService

    public async Task<IReadOnlyList<DgiiSubmissionDto>> GetSubmissionsAsync(
        Guid? appointmentId = null,
        DgiiStatus? status = null,
        CancellationToken ct = default)
    {
        var query = _db.DgiiSubmissions.AsNoTracking();

        if (appointmentId is not null)
            query = query.Where(s => s.AppointmentId == appointmentId);
        if (status is not null)
            query = query.Where(s => s.Status == status);

        var submissions = await query
            .OrderByDescending(s => s.SentAt)
            .ToListAsync(ct);

        return submissions.Select(MapSubmission).ToList();
    }

    public async Task<DgiiSubmissionDto?> GetByAppointmentIdAsync(Guid appointmentId, CancellationToken ct = default)
    {
        var submission = await _db.DgiiSubmissions
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.AppointmentId == appointmentId, ct);

        return submission is null ? null : MapSubmission(submission);
    }

    public async Task<InvoiceGeneratedResult> GenerateInvoiceAsync(
        GenerateInvoiceRequest request,
        CancellationToken ct = default)
    {
        // Verificar si ya existe
        var existing = await _db.DgiiSubmissions
            .FirstOrDefaultAsync(s => s.AppointmentId == request.AppointmentId, ct);

        if (existing is not null)
            throw new InvalidOperationException($"Ya existe e-CF para la cita {request.AppointmentId}.");

        // Generar XML firmado
        var (xmlSigned, xmlHash, ncf) = await _xmlGenerator.GenerateInvoiceXmlAsync(
            request.AppointmentId, request.Type, ct);

        // Crear submission
        var submission = DgiiSubmission.Create(
            request.AppointmentId,
            request.Type,
            ncf,
            xmlSigned,
            xmlHash);

        _db.DgiiSubmissions.Add(submission);
        await _db.SaveChangesAsync(ct);

        // Generar PDF
        var config = await _db.DgiiConfigs.FirstOrDefaultAsync(c => c.IsActive, ct);
        var pdfBase64 = await _pdfGenerator.GeneratePdfAsync(xmlSigned, ncf, "PENDING", config?.Rnc ?? "", ct);

        _logger.LogInformation("e-CF generado localmente: SubmissionId={SubmissionId}, NCF={Ncf}", submission.Id, ncf);

        return new InvoiceGeneratedResult(submission.Id, ncf, xmlSigned, pdfBase64);
    }

    public async Task DispatchPendingAsync(CancellationToken ct = default)
    {
        // Fetch candidates in memory (CanRetry is not translatable to SQL), then filter
        var candidates = await _db.DgiiSubmissions
            .Where(s => s.Status == DgiiStatus.Pending || s.Status == DgiiStatus.Sent)
            .OrderBy(s => s.SentAt)
            .Take(50)
            .ToListAsync(ct);

        var pending = candidates.Where(s => s.Status == DgiiStatus.Pending || s.CanRetry()).Take(10).ToList();

        foreach (var submission in pending)
        {
            try
            {
                await DispatchSingleAsync(submission, ct);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error despachando e-CF {SubmissionId}", submission.Id);
                submission.MarkRejected(ex.Message);
                await _db.SaveChangesAsync(ct);
            }
        }
    }

    private async Task DispatchSingleAsync(DgiiSubmission submission, CancellationToken ct)
    {
        submission.MarkSent("PENDING"); // TrackId provisional
        await _db.SaveChangesAsync(ct);

        var result = await _dgiiClient.SendInvoiceAsync(submission.XmlSigned, submission.Ncf, ct);

        if (result.Success)
        {
            submission.MarkSent(result.TrackId!);
            await _db.SaveChangesAsync(ct);

            // Consultar estado después de un breve delay
            await Task.Delay(1000, ct);
            await CheckStatusAsync(submission, ct);
        }
        else
        {
            submission.MarkRejected(result.ErrorCode!, result.ResponseXml);
            await _db.SaveChangesAsync(ct);
        }
    }

    private async Task CheckStatusAsync(DgiiSubmission submission, CancellationToken ct)
    {
        if (submission.TrackId is null) return;

        var statusResult = await _dgiiClient.GetStatusAsync(submission.TrackId, ct);

        if (statusResult.Acknowledged)
        {
            submission.MarkAcknowledged(statusResult.ResponseXml);
            
            // Regenerar PDF con TrackId real
            var config = await _db.DgiiConfigs.FirstOrDefaultAsync(c => c.IsActive, ct);
            var pdfBase64 = await _pdfGenerator.GeneratePdfAsync(
                submission.XmlSigned, 
                submission.Ncf, 
                submission.TrackId!, 
                config?.Rnc ?? "", 
                ct);
            
            // Aquí podrías guardar el PDF en storage si fuera necesario
        }
        else
        {
            submission.MarkRejected(statusResult.Estado, statusResult.ResponseXml);
        }

        await _db.SaveChangesAsync(ct);
    }

    #endregion

    #region Mapping

    private static DgiiConfigDto MapConfig(DgiiConfig c) => new(
        c.Rnc, c.RazonSocial, c.NombreComercial, c.Environment, c.WebhookUrl, c.IsActive);

    private static NcfSequenceDto MapSequence(NcfSequence s) => new(
        s.Id, s.Type, s.Current, s.Start, s.End, s.ExpirationDate, s.IsActive);

    private static DgiiSubmissionDto MapSubmission(DgiiSubmission s) => new(
        s.Id, s.AppointmentId, s.Type, s.Ncf, s.Status, s.TrackId, s.ErrorMessage, s.RetryCount, s.SentAt, s.AcknowledgedAt);

    #endregion
}
