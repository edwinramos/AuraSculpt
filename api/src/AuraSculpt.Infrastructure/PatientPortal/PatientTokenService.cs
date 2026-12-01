using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using AuraSculpt.Application.PatientPortal;
using Microsoft.Extensions.Configuration;

namespace AuraSculpt.Infrastructure.PatientPortal;

/// <summary>
/// Token opaco firmado con HMAC-SHA256 (base64url). Sin paquetes NuGet extra:
/// la clave viene de PatientPortal:TokenSecret y puede inyectarse por entorno.
/// </summary>
public sealed class PatientTokenService : IPatientTokenService
{
    private readonly byte[] _key;

    public PatientTokenService(IConfiguration config)
    {
        var secret = config["PatientPortal:TokenSecret"];
        if (string.IsNullOrWhiteSpace(secret) || secret.Length < 16)
            throw new InvalidOperationException(
                "Falta PatientPortal:TokenSecret (mínimo 16 caracteres) para el portal del paciente.");
        _key = Encoding.UTF8.GetBytes(secret);
    }

    public string Issue(Guid patientId, TimeSpan lifetime)
    {
        var payload = new TokenPayload(patientId.ToString("N"), DateTimeOffset.UtcNow.Add(lifetime).ToUnixTimeSeconds());
        var body = Encode(JsonSerializer.SerializeToUtf8Bytes(payload));
        return body + "." + Encode(HMACSHA256.HashData(_key, Encoding.UTF8.GetBytes(body)));
    }

    public bool TryValidate(string token, out Guid patientId)
    {
        patientId = Guid.Empty;
        if (string.IsNullOrWhiteSpace(token)) return false;

        var parts = token.Split('.');
        if (parts.Length != 2) return false;

        byte[] json, signature;
        try
        {
            json = Decode(parts[0]);
            signature = Decode(parts[1]);
        }
        catch (FormatException) { return false; }

        var expected = HMACSHA256.HashData(_key, Encoding.UTF8.GetBytes(parts[0]));
        if (!CryptographicOperations.FixedTimeEquals(signature, expected)) return false;

        try
        {
            var payload = JsonSerializer.Deserialize<TokenPayload>(json);
            if (payload is null || !Guid.TryParse(payload.Subject, out var id)) return false;
            if (DateTimeOffset.FromUnixTimeSeconds(payload.ExpiresAtUnix) <= DateTimeOffset.UtcNow) return false;
            patientId = id;
            return true;
        }
        catch (JsonException) { return false; }
        catch (ArgumentOutOfRangeException) { return false; }
    }

    private sealed record TokenPayload(string Subject, long ExpiresAtUnix);

    private static string Encode(byte[] bytes) =>
        Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static byte[] Decode(string value)
    {
        var padded = value.Replace('-', '+').Replace('_', '/');
        padded += (padded.Length % 4) switch { 2 => "==", 3 => "=", 0 => "", _ => throw new FormatException() };
        return Convert.FromBase64String(padded);
    }
}
