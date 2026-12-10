using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using AuraSculpt.Domain.Users;
using AuraSculpt.Infrastructure.Persistence;
using Microsoft.AspNetCore.RateLimiting;

namespace AuraSculpt.Api.Endpoints;

public static class AuthEndpoints
{
    public static void MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/auth").WithTags("Auth");

        group.MapPost("/login", async (LoginRequest req, AuthService authService, CancellationToken ct) =>
        {
            try
            {
                var session = await authService.LoginAsync(req.DocumentId, req.Password, ct);
                return Results.Ok(session);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Results.Json(new { message = ex.Message }, statusCode: StatusCodes.Status401Unauthorized);
            }
        })
        .AllowAnonymous()
        .RequireRateLimiting("login")
        .WithSummary("Inicia sesión en el consultorio")
        .Produces<UserSession>(StatusCodes.Status200OK)
        .Produces(StatusCodes.Status401Unauthorized);

        group.MapPost("/register", async (RegisterRequest req, AuthService authService, CancellationToken ct) =>
        {
            if (!Enum.TryParse<UserRole>(req.Role, ignoreCase: true, out var role))
                return Results.BadRequest(new { message = "Rol inválido. Valores permitidos: Admin, Medico, Recepcionista, Contador." });

            try
            {
                var session = await authService.RegisterAsync(
                    req.DocumentId,
                    req.FullName,
                    req.Email,
                    req.Password,
                    role,
                    ct);
                return Results.Created("/api/auth/register", session);
            }
            catch (InvalidOperationException ex)
            {
                return Results.BadRequest(new { message = ex.Message });
            }
        })
        .RequireAuthorization("ClinicAdmin")
        .RequireRateLimiting("register")
        .WithSummary("Crea un nuevo usuario del consultorio (solo Admin)")
        .Produces<UserSession>(StatusCodes.Status201Created)
        .Produces(StatusCodes.Status400BadRequest)
        .Produces(StatusCodes.Status403Forbidden);

        // Bootstrap de primer arranque: solo funciona con cero usuarios y un
        // token de configuración. Una vez creado el Admin, deja de funcionar.
        group.MapPost("/bootstrap", async (
            BootstrapRequest req,
            HttpContext ctx,
            AuthService authService,
            IConfiguration configuration,
            CancellationToken ct) =>
        {
            var expectedToken = configuration["Bootstrap:Token"];
            if (string.IsNullOrWhiteSpace(expectedToken))
                return Results.NotFound();

            var providedToken = ctx.Request.Headers["X-Bootstrap-Token"].ToString();
            if (string.IsNullOrWhiteSpace(providedToken) ||
                !CryptographicOperations.FixedTimeEquals(
                    Encoding.UTF8.GetBytes(expectedToken),
                    Encoding.UTF8.GetBytes(providedToken)))
                return Results.Unauthorized();

            if (await authService.AnyUsersAsync(ct))
                return Results.Conflict("Ya existe al menos un usuario; el bootstrap está deshabilitado.");

            if (string.IsNullOrWhiteSpace(req.DocumentId) ||
                string.IsNullOrWhiteSpace(req.FullName) ||
                string.IsNullOrWhiteSpace(req.Password))
                return Results.BadRequest(new { message = "Documento, nombre completo y contraseña son obligatorios." });

            if (req.Password.Length < 10)
                return Results.BadRequest(new { message = "La contraseña debe tener al menos 10 caracteres." });

            try
            {
                var session = await authService.RegisterAsync(
                    req.DocumentId.Trim(),
                    req.FullName.Trim(),
                    req.Email,
                    req.Password,
                    UserRole.Admin,
                    ct);
                return Results.Created("/api/auth/bootstrap", session);
            }
            catch (InvalidOperationException ex)
            {
                return Results.BadRequest(new { message = ex.Message });
            }
        })
        .AllowAnonymous()
        .RequireRateLimiting("bootstrap")
        .WithSummary("Crea el primer administrador (solo sin usuarios y con token)")
        .Produces<UserSession>(StatusCodes.Status201Created)
        .Produces(StatusCodes.Status400BadRequest)
        .Produces(StatusCodes.Status401Unauthorized)
        .Produces(StatusCodes.Status409Conflict);

        group.MapGet("/me", async (ClaimsPrincipal principal, AuthService authService, CancellationToken ct) =>
        {
            var userIdRaw = principal.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!Guid.TryParse(userIdRaw, out var userId))
                return Results.Unauthorized();

            var user = await authService.GetByIdAsync(userId, ct);
            return user is not null ? Results.Ok(user) : Results.Unauthorized();
        })
        .RequireAuthorization()
        .WithSummary("Obtiene el usuario autenticado actualmente")
        .Produces<UserDto>(StatusCodes.Status200OK)
        .Produces(StatusCodes.Status401Unauthorized);

        group.MapGet("/users", async (AuthService authService, CancellationToken ct) =>
            Results.Ok(await authService.ListUsersAsync(ct)))
        .RequireAuthorization("ClinicAdmin")
        .WithSummary("Lista el personal del consultorio")
        .Produces<List<UserDto>>(StatusCodes.Status200OK);

        group.MapPatch("/users/{id:guid}/toggle-active", async (Guid id, AuthService authService, CancellationToken ct) =>
        {
            var updated = await authService.ToggleActiveAsync(id, ct);
            return updated is not null ? Results.Ok(updated) : Results.NotFound();
        })
        .RequireAuthorization("ClinicAdmin")
        .WithSummary("Activa o desactiva un usuario del consultorio")
        .Produces<UserDto>(StatusCodes.Status200OK)
        .Produces(StatusCodes.Status404NotFound);
    }

    public sealed record LoginRequest(string DocumentId, string Password);
    public sealed record RegisterRequest(
        string DocumentId,
        string FullName,
        string? Email,
        string Password,
        string Role);

    public sealed record BootstrapRequest(
        string DocumentId,
        string FullName,
        string? Email,
        string Password);
}