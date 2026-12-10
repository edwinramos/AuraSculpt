using Microsoft.Extensions.Configuration;

namespace AuraSculpt.Api.Infrastructure;

/// <summary>
/// Falla rápido al arrancar en producción si quedaron secretos o valores de
/// desarrollo, para no desplegar una configuración insegura por omisión.
/// </summary>
public static class ProductionConfigurationValidator
{
    private static readonly string[] DevJwtSecrets =
    [
        "aurasculpt-clinic-jwt-dev-secret-key-min-32-chars"
    ];

    private static readonly string[] DevPatientTokens =
    [
        "aurasculpt-dev-secret-cambiar-en-produccion"
    ];

    private static readonly string[] DevOtpPeppers =
    [
        "dev-only-otp-pepper-0123456789abcdef"
    ];

    public static void Validate(IConfiguration configuration)
    {
        var errors = new List<string>();

        RequireSecret(configuration, "Jwt:Secret", 32, DevJwtSecrets, errors);
        RequireSecret(configuration, "PatientPortal:TokenSecret", 32, DevPatientTokens, errors);
        RequireSecret(configuration, "PatientPortal:Otp:Pepper", 32, DevOtpPeppers, errors);

        if (string.IsNullOrWhiteSpace(configuration["Resend:ApiKey"]))
            errors.Add("Resend:ApiKey es obligatorio en producción.");
        else if (IsPlaceholder(configuration["Resend:ApiKey"]!))
            errors.Add("Resend:ApiKey todavía es un valor de ejemplo; usa una clave real de Resend.");
        if (string.IsNullOrWhiteSpace(configuration["Resend:From"]))
            errors.Add("Resend:From es obligatorio en producción.");
        if (bool.TryParse(configuration["Resend:DevLogOtp"], out var devLogOtp) && devLogOtp)
            errors.Add("Resend:DevLogOtp debe ser false en producción.");

        var bootstrapToken = configuration["Bootstrap:Token"];
        if (!string.IsNullOrWhiteSpace(bootstrapToken) && IsPlaceholder(bootstrapToken!))
            errors.Add("Bootstrap:Token parece un valor de ejemplo; genera uno real o déjalo vacío después del primer arranque.");

        var connectionString = configuration["ConnectionStrings:Postgres"] ?? string.Empty;
        if (connectionString.Contains("Password=aurasculpt_dev;", StringComparison.OrdinalIgnoreCase) ||
            connectionString.Contains("Password=change_me;", StringComparison.OrdinalIgnoreCase) ||
            connectionString.Contains("cambia-esto", StringComparison.OrdinalIgnoreCase))
        {
            errors.Add("La contraseña de PostgreSQL es todavía un valor de desarrollo o ejemplo.");
        }

        var origins = configuration.GetSection("Cors:Origins").Get<string[]>()?
            .Where(o => !string.IsNullOrWhiteSpace(o))
            .Select(o => o.Trim())
            .ToList() ?? [];

        if (origins.Count == 0)
        {
            errors.Add("Cors:Origins debe incluir al menos un origen en producción.");
        }
        else if (origins.Any(o =>
            o.Equals("http://localhost:5173", StringComparison.OrdinalIgnoreCase) ||
            o.Equals("http://localhost:8081", StringComparison.OrdinalIgnoreCase) ||
            o.Equals("https://localhost", StringComparison.OrdinalIgnoreCase)))
        {
            errors.Add("Cors:Origins debe usar los dominios públicos de producción, no localhost.");
        }

        if (errors.Count > 0)
        {
            throw new InvalidOperationException(
                "Configuración de producción inválida:\n- " + string.Join("\n- ", errors));
        }
    }

    private static void RequireSecret(
        IConfiguration configuration,
        string key,
        int minLength,
        string[] devValues,
        List<string> errors)
    {
        var value = configuration[key];
        if (string.IsNullOrWhiteSpace(value))
        {
            errors.Add($"{key} es obligatorio en producción.");
            return;
        }

        if (value.Length < minLength)
            errors.Add($"{key} debe tener al menos {minLength} caracteres.");

        if (devValues.Contains(value, StringComparer.Ordinal))
            errors.Add($"{key} usa un valor de desarrollo; genera un secreto único.");

        if (IsPlaceholder(value))
            errors.Add($"{key} parece un valor de ejemplo; genera un secreto real.");
    }

    private static bool IsPlaceholder(string value)
    {
        return value.Contains("cambia-esto", StringComparison.OrdinalIgnoreCase) ||
               value.Contains("aleatorio", StringComparison.OrdinalIgnoreCase) ||
               value.Contains("placeholder", StringComparison.OrdinalIgnoreCase) ||
               value.Contains("xxxx", StringComparison.OrdinalIgnoreCase) ||
               value.Contains("reAAAA", StringComparison.OrdinalIgnoreCase);
    }
}