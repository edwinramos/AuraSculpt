using AuraSculpt.Domain.Common;

namespace AuraSculpt.Domain.Invoicing;

public sealed class DgiiSubmission : Entity
{
    private DgiiSubmission() { }

    public Guid AppointmentId { get; private set; }
    public NcfType Type { get; private set; }
    public string Ncf { get; private set; } = default!;
    public string XmlSigned { get; private set; } = default!;
    public string XmlHash { get; private set; } = default!;
    public string? TrackId { get; private set; }
    public DgiiStatus Status { get; private set; } = DgiiStatus.Pending;
    public string? ResponseXml { get; private set; }
    public string? ErrorMessage { get; private set; }
    public int RetryCount { get; private set; }
    public DateTimeOffset SentAt { get; private set; }
    public DateTimeOffset? AcknowledgedAt { get; private set; }

    public static DgiiSubmission Create(
        Guid appointmentId,
        NcfType type,
        string ncf,
        string xmlSigned,
        string xmlHash) => new()
    {
        AppointmentId = appointmentId,
        Type = type,
        Ncf = ncf,
        XmlSigned = xmlSigned,
        XmlHash = xmlHash,
        Status = DgiiStatus.Pending,
        RetryCount = 0,
        SentAt = DateTimeOffset.UtcNow
    };

    public void MarkSent(string trackId)
    {
        Status = DgiiStatus.Sent;
        TrackId = trackId;
        SentAt = DateTimeOffset.UtcNow;
        Touch();
    }

    public void MarkAcknowledged(string responseXml)
    {
        Status = DgiiStatus.Acknowledged;
        ResponseXml = responseXml;
        AcknowledgedAt = DateTimeOffset.UtcNow;
        Touch();
    }

    public void MarkRejected(string errorMessage, string? responseXml = null)
    {
        Status = DgiiStatus.Rejected;
        ErrorMessage = errorMessage;
        ResponseXml = responseXml;
        RetryCount++;
        Touch();
    }

    public void MarkCancelled(string reason)
    {
        Status = DgiiStatus.Cancelled;
        ErrorMessage = reason;
        Touch();
    }

    public void IncrementRetry()
    {
        RetryCount++;
        Touch();
    }

    public bool CanRetry(int maxRetries = 5) =>
        Status == DgiiStatus.Sent && RetryCount < maxRetries;
}
