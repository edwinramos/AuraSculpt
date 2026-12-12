using AuraSculpt.Application.Abstractions;
using System.Text.Json;
using AuraSculpt.Domain.Common;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace AuraSculpt.Infrastructure.Persistence;

/// <summary>
/// Audita cambios de entidades de negocio dentro de la misma SaveChanges que los persiste.
/// Solo actúa en requests HTTP; sembrar/migrar sin HttpContext no genera eventos de auditoría.
/// </summary>
public sealed class AuditSaveChangesInterceptor : SaveChangesInterceptor
{
    private readonly ICurrentUser _current;
    private bool _addingAudit;

    public AuditSaveChangesInterceptor(ICurrentUser current) => _current = current;

    public override InterceptionResult<int> SavingChanges(
        DbContextEventData eventData,
        InterceptionResult<int> result)
    {
        if (!_addingAudit)
        {
            _addingAudit = true;
            try
            {
                AddAudits(eventData.Context);
                return base.SavingChanges(eventData, result);
            }
            finally
            {
                _addingAudit = false;
            }
        }

        return base.SavingChanges(eventData, result);
    }

    public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData,
        InterceptionResult<int> result,
        CancellationToken cancellationToken = default)
    {
        if (!_addingAudit)
        {
            _addingAudit = true;
            try
            {
                AddAudits(eventData.Context);
                return await base.SavingChangesAsync(eventData, result, cancellationToken);
            }
            finally
            {
                _addingAudit = false;
            }
        }

        return await base.SavingChangesAsync(eventData, result, cancellationToken);
    }

    private void AddAudits(DbContext? context)
    {
        if (context is not AppDbContext db)
            return;

        var http = _current.IsHttpContextAvailable ? _current : null;
        if (http is null)
            return;

        var actorId = _current.ActorId ?? "system";
        var actorName = _current.ActorName;
        var actorRole = _current.ActorRole;
        var sourceIp = _current.SourceIp;
        var userAgent = _current.UserAgent;
        var requestId = _current.RequestId;
        var traceId = _current.TraceId;

        var entries = db.ChangeTracker.Entries().ToList();
        foreach (var entry in entries)
        {
            if (entry.Entity is not Entity entity)
                continue;

            if (entry.State is not (EntityState.Added or EntityState.Modified or EntityState.Deleted))
                continue;

            var metadata = new Dictionary<string, object?>();
            if (entry.State == EntityState.Modified)
            {
                metadata["changedProperties"] = entry.Properties
                    .Where(p => p.IsModified)
                    .Select(p => p.Metadata.Name)
                    .ToArray();
            }

            var action = entry.State switch
            {
                EntityState.Added => $"{entity.GetType().Name}.Created",
                EntityState.Modified => $"{entity.GetType().Name}.Updated",
                _ => $"{entity.GetType().Name}.Deleted"
            };

            db.AuditEvents.Add(AuditEvent.Create(
                action: action,
                entityType: entity.GetType().Name,
                entityId: entity.Id,
                outcome: "Success",
                actorId: actorId,
                actorName: actorName,
                actorRole: actorRole,
                severity: entry.State == EntityState.Deleted ? "Warning" : "Info",
                metadataJson: metadata.Count == 0 ? null : JsonSerializer.Serialize(metadata),
                sourceIp: sourceIp,
                userAgent: userAgent,
                requestId: requestId,
                traceId: traceId));
        }
    }
}