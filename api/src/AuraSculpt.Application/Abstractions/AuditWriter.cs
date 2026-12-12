using System.Diagnostics;

namespace AuraSculpt.Application.Abstractions;

/// <summary>
/// Evento de auditoría explícito (autenticación, OTP u otros sin cambio de entidad).
/// La escritura se hace fuera del unit of work del negocio; para mutaciones críticas
/// se usa el interceptor transaccional para que la auditoría no quede separada.
/// </summary>
public sealed record AuditRecord(
    string Action,
    string EntityType,
    Guid? EntityId = null,
    string Outcome = "Success",
    string? Severity = null,
    string? ActorId = null,
    string? ActorName = null,
    string? ActorRole = null,
    string? MetadataJson = null);

public interface IAuditWriter
{
    Task WriteAsync(AuditRecord record, CancellationToken ct = default);
}