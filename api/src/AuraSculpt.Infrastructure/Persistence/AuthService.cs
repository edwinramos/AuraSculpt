using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using AuraSculpt.Application.Abstractions;
using AuraSculpt.Application.Common;
using AuraSculpt.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;

namespace AuraSculpt.Infrastructure.Persistence;

public record UserSession(string Token, DateTime Expires, UserDto User);

public record UserDto(
    Guid Id,
    string DocumentId,
    string FullName,
    string? Email,
    UserRole Role,
    bool IsActive);

public class AuthService(
    IAppDbContext db,
    IConfiguration configuration,
    IAuditWriter audit,
    BusinessMetrics metrics)
{
    private readonly string _secret = configuration["Jwt:Secret"]
        ?? throw new InvalidOperationException("Jwt:Secret is not configured.");
    private readonly int _expiryMinutes = int.Parse(configuration["Jwt:ExpiryMinutes"] ?? "480");

    public async Task<UserSession> LoginAsync(string documentId, string password, CancellationToken ct = default)
    {
        User? user = null;
        try
        {
            if (string.IsNullOrWhiteSpace(documentId))
                throw new UnauthorizedAccessException("Documento o contraseña inválidos.");

            var normalized = documentId.Trim().ToLower();
            user = await db.Users
                .FirstOrDefaultAsync(u => u.DocumentId.ToLower() == normalized && u.IsActive, ct);

            if (user is null || !PasswordHasher.Verify(password, user.PasswordHash))
                throw new UnauthorizedAccessException("Documento o contraseña inválidos.");
        }
        catch (UnauthorizedAccessException)
        {
            metrics.Login("failure");
            try
            {
                await audit.WriteAsync(new AuditRecord(
                    Action: "Auth.LoginFailed",
                    EntityType: "User",
                    EntityId: user?.Id,
                    Outcome: "Failure",
                    Severity: "Warning",
                    ActorId: user?.Id.ToString(),
                    ActorName: user?.FullName,
                    ActorRole: user?.Role.ToString(),
                    MetadataJson: "{\"reason\":\"invalid_credentials\"}"));
            }
            catch
            {
                // El rechazo de credenciales no debe quedar bloqueado por el audit; el evento se pierde y se alerta.
            }

            throw;
        }

        metrics.Login("success");
        await audit.WriteAsync(new AuditRecord(
            Action: "Auth.LoginSucceeded",
            EntityType: "User",
            EntityId: user!.Id,
            Outcome: "Success",
            ActorId: user.Id.ToString(),
            ActorName: user.FullName,
            ActorRole: user.Role.ToString()));

        return CreateSession(user);
    }

    public async Task<UserSession> RegisterAsync(
        string documentId,
        string fullName,
        string? email,
        string password,
        UserRole role,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(password) || password.Length < 10)
            throw new InvalidOperationException("La contraseña debe tener al menos 10 caracteres.");

        var normalized = documentId.Trim().ToLower();
        var existing = await db.Users.FirstOrDefaultAsync(u => u.DocumentId.ToLower() == normalized, ct);
        if (existing is not null)
            throw new InvalidOperationException("Ya existe un usuario con este documento.");

        var user = new User
        {
            DocumentId = documentId.Trim(),
            FullName = fullName.Trim(),
            Email = string.IsNullOrWhiteSpace(email) ? null : email.Trim(),
            PasswordHash = PasswordHasher.Hash(password),
            Role = role,
            IsActive = true
        };

        db.Users.Add(user);
        await db.SaveChangesAsync(ct);

        return CreateSession(user);
    }

    public async Task<bool> AnyUsersAsync(CancellationToken ct = default)
    {
        return await db.Users.AnyAsync(ct);
    }

    public async Task<UserDto?> GetByIdAsync(Guid userId, CancellationToken ct = default)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId && u.IsActive, ct);
        return user is null ? null : ToDto(user);
    }

    public async Task<List<UserDto>> ListUsersAsync(CancellationToken ct = default)
    {
        var users = await db.Users.OrderBy(u => u.FullName).ToListAsync(ct);
        return users.Select(ToDto).ToList();
    }

    public async Task<UserDto?> ToggleActiveAsync(Guid userId, CancellationToken ct = default)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null) return null;
        user.IsActive = !user.IsActive;
        await db.SaveChangesAsync(ct);
        return ToDto(user);
    }

    public async Task<UserSession?> ValidateAsync(string token, CancellationToken ct = default)
    {
        var handler = new JwtSecurityTokenHandler();
        var parameters = new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_secret)),
            ValidateIssuer = false,
            ValidateAudience = false,
            ClockSkew = TimeSpan.Zero
        };

        try
        {
            var principal = handler.ValidateToken(token, parameters, out _);
            var userIdRaw = principal.FindFirst(ClaimTypes.NameIdentifier)?.Value;
            if (!Guid.TryParse(userIdRaw, out var userId)) return null;

            var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId && u.IsActive, ct);
            return user is not null ? CreateSession(user) : null;
        }
        catch
        {
            return null;
        }
    }

    private UserSession CreateSession(User user)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Name, user.FullName),
            new(ClaimTypes.Email, user.Email ?? string.Empty),
            new(ClaimTypes.Role, user.Role.ToString())
        };

        var key = Encoding.UTF8.GetBytes(_secret);
        var credentials = new SigningCredentials(new SymmetricSecurityKey(key), SecurityAlgorithms.HmacSha256);
        var expires = DateTime.UtcNow.AddMinutes(_expiryMinutes);

        var token = new JwtSecurityToken(
            claims: claims,
            notBefore: DateTime.UtcNow,
            expires: expires,
            signingCredentials: credentials
        );

        return new UserSession(
            Token: new JwtSecurityTokenHandler().WriteToken(token),
            Expires: expires,
            User: ToDto(user)
        );
    }

    private static UserDto ToDto(User user) => new(
        user.Id,
        user.DocumentId,
        user.FullName,
        user.Email,
        user.Role,
        user.IsActive);
}
