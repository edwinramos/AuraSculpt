using System.Security.Claims;
using System.Text.Encodings.Web;
using AuraSculpt.Application.PatientPortal;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace AuraSculpt.Api.Infrastructure;

/// <summary>Esquema Bearer exclusivo del portal del paciente; nunca autoriza endpoints del consultorio.</summary>
public sealed class PatientBearerAuthenticationHandler(
    IPatientTokenService tokens,
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string SchemeName = "PatientBearer";
    public const string PatientIdKey = "PatientPortal.PatientId";

    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var header = Request.Headers.Authorization.ToString();
        if (!header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            return Task.FromResult(AuthenticateResult.NoResult());

        var token = header["Bearer ".Length..].Trim();
        if (!tokens.TryValidate(token, out var patientId))
            return Task.FromResult(AuthenticateResult.Fail("Token del paciente inválido o expirado."));

        Context.Items[PatientIdKey] = patientId;
        var identity = new ClaimsIdentity(
            [new Claim(ClaimTypes.NameIdentifier, patientId.ToString())], SchemeName);
        return Task.FromResult(AuthenticateResult.Success(
            new AuthenticationTicket(new ClaimsPrincipal(identity), SchemeName)));
    }
}
