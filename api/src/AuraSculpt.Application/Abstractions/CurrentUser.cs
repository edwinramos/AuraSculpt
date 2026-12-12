namespace AuraSculpt.Application.Abstractions;

/// <summary>
/// Contexto de request para auditoría. La implementación HTTP vive en el API;
/// la infraestructura no depende de ASP.NET Core.
/// </summary>
public interface ICurrentUser
{
    bool IsHttpContextAvailable { get; }
    bool IsAuthenticated { get; }
    string? ActorId { get; }
    string? ActorName { get; }
    string? ActorRole { get; }
    string? SourceIp { get; }
    string? UserAgent { get; }
    string? RequestId { get; }
    string? TraceId { get; }
}