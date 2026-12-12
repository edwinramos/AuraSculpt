using System.Diagnostics;
using System.Security.Claims;
using AuraSculpt.Application.Abstractions;
using Microsoft.AspNetCore.Http;

namespace AuraSculpt.Api;

public sealed class HttpContextCurrentUser(IHttpContextAccessor http) : ICurrentUser
{
    private HttpContext? Context => http.HttpContext;

    public bool IsHttpContextAvailable => Context is not null;
    public bool IsAuthenticated => Context?.User.Identity?.IsAuthenticated == true;
    public string? ActorId => Context?.User.FindFirstValue(ClaimTypes.NameIdentifier);
    public string? ActorName => Context?.User.FindFirstValue(ClaimTypes.Name);
    public string? ActorRole => Context?.User.FindFirstValue(ClaimTypes.Role);
    public string? SourceIp => Context?.Connection.RemoteIpAddress?.ToString();
    public string? UserAgent => Context?.Request.Headers.UserAgent.ToString();
    public string? RequestId => Context?.TraceIdentifier;
    public string? TraceId => Activity.Current?.Id;
}