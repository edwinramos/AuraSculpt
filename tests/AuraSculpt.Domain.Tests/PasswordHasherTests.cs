using AuraSculpt.Domain.Users;
using Xunit;

namespace AuraSculpt.Domain.Tests;

public sealed class PasswordHasherTests
{
    [Fact]
    public void Hash_And_Verify_Work()
    {
        var hash = PasswordHasher.Hash("Password#2026");

        Assert.NotEqual("Password#2026", hash);
        Assert.True(PasswordHasher.Verify("Password#2026", hash));
        Assert.False(PasswordHasher.Verify("Wrong#2026", hash));
    }

    [Fact]
    public void Hash_IsSalted()
    {
        Assert.NotEqual(PasswordHasher.Hash("Password#2026"), PasswordHasher.Hash("Password#2026"));
    }
}