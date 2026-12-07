using System.Security.Cryptography;
using System.Text;
using System.Globalization;

namespace AuraSculpt.Application.PatientPortal;

public static class OtpCodes
{
    public static string Generate()
    {
        var value = RandomNumberGenerator.GetInt32(0, 1_000_000);
        return value.ToString("D6", CultureInfo.InvariantCulture);
    }

    public static string Hash(string code, string pepper)
    {
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(pepper));
        return Convert.ToHexString(hmac.ComputeHash(Encoding.UTF8.GetBytes(code)));
    }

    public static bool Matches(string code, string codeHash, string pepper)
    {
        var candidate = Hash(code, pepper);
        return CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(candidate),
            Encoding.UTF8.GetBytes(codeHash));
    }
}