namespace AuraSculpt.Infrastructure.Persistence;

/// <summary>
/// Evento append-only de auditoría: quién, qué, cuándo y sobre qué entidad.
/// No contiene valores de negocio sensibles; el interceptor registra solo nombres de propiedades modificadas.
/// </summary>
public sealed class AuditEvent
{
    public Guid Id { get; set; }
    public DateTimeOffset OccurredAt { get; set; }
    public string ActorId { get; set; } = "system";
    public string? ActorName { get; set; }
    public string? ActorRole { get; set; }
    public string? ClinicId { get; set; }
    public string Action { get; set; } = "";
    public string EntityType { get; set; } = "";
    public Guid? EntityId { get; set; }
    public string Outcome { get; set; } = "Success";
    public string Severity { get; set; } = "Info";
    public string? SourceIp { get; set; }
    public string? UserAgent { get; set; }
    public string? RequestId { get; set; }
    public string? TraceId { get; set; }
    public string? MetadataJson { get; set; }

    public static AuditEvent Create(
        string action,
        string entityType,
        Guid? entityId,
        string outcome,
        string? actorId = null,
        string? actorName = null,
        string? actorRole = null,
        string? severity = null,
        string? metadataJson = null,
        string? sourceIp = null,
        string? userAgent = null,
        string? requestId = null,
        string? traceId = null,
        string? clinicId = null)
    {
        return new AuditEvent
        {
            Id = Guid.CreateVersion7(),
            OccurredAt = DateTimeOffset.UtcNow,
            Action = action,
            EntityType = entityType,
            EntityId = entityId,
            Outcome = outcome,
            Severity = severity ?? (outcome == "Failure" ? "Warning" : "Info"),
            ActorId = actorId ?? "system",
            ActorName = actorName,
            ActorRole = actorRole,
            ClinicId = clinicId,
            MetadataJson = metadataJson,
            SourceIp = sourceIp,
            UserAgent = userAgent,
            RequestId = requestId,
            TraceId = traceId
        };
    }
}