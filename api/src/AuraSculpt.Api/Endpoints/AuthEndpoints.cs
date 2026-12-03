using System.Security.Claims;
using AuraSculpt.Domain.Users;
using AuraSculpt.Infrastructure.Persistence;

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
        .AllowAnonymous()
        .WithSummary("Registra un nuevo usuario del consultorio")
        .Produces<UserSession>(StatusCodes.Status201Created)
        .Produces(StatusCodes.Status400BadRequest);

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
        .Produces<UserDto>(StatusCodes.Status200OK);
    }

    public record LoginRequest(string DocumentId, string Password);
    public record RegisterRequest(
        string DocumentId,
        string FullName,
        string? Email,
        string Password,
        string Role);
}
