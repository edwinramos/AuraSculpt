using System.Diagnostics;
using AuraSculpt.Application.Abstractions;

namespace AuraSculpt.Infrastructure.Persistence;

public sealed class AuditWriter(AppDbContext db, ICurrentUser current) : IAuditWriter
{
    public async Task WriteAsync(AuditRecord record, CancellationToken ct = default)
    {
        var audit = AuditEvent.Create(
            action: record.Action,
            entityType: record.EntityType,
            entityId: record.EntityId,
            outcome: record.Outcome,
            actorId: record.ActorId,
            actorName: record.ActorName,
            actorRole: record.ActorRole,
            severity: record.Severity,
            metadataJson: record.MetadataJson,
            sourceIp: current.SourceIp,
            userAgent: current.UserAgent,
            requestId: current.RequestId,
            traceId: current.TraceId);

        db.AuditEvents.Add(audit);
        await db.SaveChangesAsync(ct);
    }
}