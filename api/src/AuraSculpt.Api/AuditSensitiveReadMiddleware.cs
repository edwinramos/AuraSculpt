using System.Text.Json;
using AuraSculpt.Application.Abstractions;
using AuraSculpt.Application.Common;

namespace AuraSculpt.Api;

/// <summary>
/// Audita lecturas sensibles (vouchers de cita) después de que la respuesta es 200.
/// Si la auditoría falla, la lectura ya se completó: se incrementa un contador y se registra el error
/// en lugar de romper la experiencia del usuario.
/// </summary>
public sealed class AuditSensitiveReadMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(
        HttpContext context,
        ICurrentUser current,
        IAuditWriter audit,
        BusinessMetrics metrics,
        ILogger<AuditSensitiveReadMiddleware> logger)
    {
        var path = context.Request.Path.Value ?? string.Empty;

        var isVoucherRead = context.Request.Method == HttpMethods.Get &&
            path.Contains("/voucher", StringComparison.OrdinalIgnoreCase) &&
            !path.StartsWith("/metrics", StringComparison.OrdinalIgnoreCase);

        await next(context);

        if (!isVoucherRead || context.Response.StatusCode != StatusCodes.Status200OK)
            return;

        var parts = path.Trim('/').Split('/');
        var appointmentsIndex = Array.FindIndex(
            parts,
            p => p.Equals("appointments", StringComparison.OrdinalIgnoreCase));
        if (appointmentsIndex < 0 || appointmentsIndex + 1 >= parts.Length ||
            !Guid.TryParse(parts[appointmentsIndex + 1], out var appointmentId))
            return;

        var channel = path.StartsWith("/api/patient-portal", StringComparison.OrdinalIgnoreCase)
            ? "patient_portal"
            : "staff";

        var metadata = new Dictionary<string, object?>
        {
            ["channel"] = channel,
            ["route"] = path
        };

        try
        {
            await audit.WriteAsync(new AuditRecord(
                Action: "Appointment.VoucherViewed",
                EntityType: "Appointment",
                EntityId: appointmentId,
                Outcome: "Success",
                ActorId: current.ActorId,
                ActorName: current.ActorName,
                ActorRole: current.ActorRole,
                MetadataJson: JsonSerializer.Serialize(metadata)));
        }
        catch (Exception ex)
        {
            metrics.AuditWriteFailure();
            logger.LogError(ex, "No se pudo auditar la lectura del voucher de la cita {AppointmentId}", appointmentId);
        }
    }
}