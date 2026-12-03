using System.Security.Cryptography;
using System.Text;

namespace AuraSculpt.Domain.Users;

public static class PasswordHasher
{
    public static string Hash(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        var bytes = SaltPbkdf2(password, salt, 100_000);
        var hash = new byte[32];
        Array.Copy(bytes, 0, hash, 0, 32);
        var base64Salt = Convert.ToBase64String(salt);
        var base64Hash = Convert.ToBase64String(hash);
        return $"{base64Salt}${base64Hash}";
    }

    public static bool Verify(string password, string stored)
    {
        var parts = stored.Split('$', 2);
        if (parts.Length != 2) return false;

        var salt = Convert.FromBase64String(parts[0]);
        var expectedHash = Convert.FromBase64String(parts[1]);

        var candidate = SaltPbkdf2(password, salt, 100_000);
        return PBKDF2Equals(candidate, expectedHash);
    }

    private static byte[] SaltPbkdf2(string password, byte[] salt, int iterations)
    {
        return Rfc2898DeriveBytes.Pbkdf2(password, salt, iterations, HashAlgorithmName.SHA256, 32);
    }

    private static bool PBKDF2Equals(byte[] a, byte[] b)
    {
        if (a.Length != b.Length) return false;
        var diff = 0;
        for (var i = 0; i < a.Length; i++)
            diff |= a[i] ^ b[i];
        return diff == 0;
    }
}
