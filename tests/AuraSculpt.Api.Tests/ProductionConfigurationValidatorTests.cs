using AuraSculpt.Api.Infrastructure;
using Microsoft.Extensions.Configuration;
using Xunit;

namespace AuraSculpt.Api.Tests;

public sealed class ProductionConfigurationValidatorTests
{
    private static IConfiguration CreateConfig(Action<Dictionary<string, string?>>? customize = null)
    {
        var data = new Dictionary<string, string?>
        {
            ["Jwt:Secret"] = "valid-integration-jwt-secret-0123456789abcdef",
            ["PatientPortal:TokenSecret"] = "valid-patient-token-secret-0123456789abcdef",
            ["PatientPortal:Otp:Pepper"] = "valid-otp-pepper-0123456789abcdef0123456789",
            ["Resend:ApiKey"] = "re_0123456789abcdef0123456789",
            ["Resend:From"] = "AuraSculpt <test@example.com>",
            ["Cors:Origins:0"] = "https://app.aurasculpt.com",
            ["Bootstrap:Token"] = "test-bootstrap-token-0123456789",
            ["ConnectionStrings:Postgres"] = "Host=localhost;Port=5432;Database=aurasculpt;Username=aurasculpt;Password=valid-test-password;"
        };

        customize?.Invoke(data);
        return new ConfigurationBuilder().AddInMemoryCollection(data).Build();
    }

    [Fact]
    public void Valid_ProductionConfiguration_DoesNotThrow()
    {
        var exception = Record.Exception(() => ProductionConfigurationValidator.Validate(CreateConfig()));
        Assert.Null(exception);
    }

    [Fact]
    public void DevJwtSecret_IsRejected()
    {
        var config = CreateConfig(d => d["Jwt:Secret"] = "aurasculpt-clinic-jwt-dev-secret-key-min-32-chars");

        var exception = Assert.Throws<InvalidOperationException>(() => ProductionConfigurationValidator.Validate(config));
        Assert.Contains("Jwt:Secret", exception.Message);
    }

    [Fact]
    public void LocalhostCors_IsRejected()
    {
        var config = CreateConfig(d =>
        {
            d["Cors:Origins:0"] = "http://localhost:5173";
            d["Cors:Origins:1"] = "http://localhost:8081";
        });

        var exception = Assert.Throws<InvalidOperationException>(() => ProductionConfigurationValidator.Validate(config));
        Assert.Contains("localhost", exception.Message);
    }

    [Fact]
    public void PlaceholderResendKey_IsRejected()
    {
        var config = CreateConfig(d => d["Resend:ApiKey"] = "reAAAAaaaaaaaaaaaaaaaaaaaa");

        var exception = Assert.Throws<InvalidOperationException>(() => ProductionConfigurationValidator.Validate(config));
        Assert.Contains("Resend:ApiKey", exception.Message);
    }

    [Fact]
    public void DevConnectionString_IsRejected()
    {
        var config = CreateConfig(d => d["ConnectionStrings:Postgres"] = "Host=localhost;Port=5432;Database=aurasculpt;Username=aurasculpt;Password=cambia-esto;");

        var exception = Assert.Throws<InvalidOperationException>(() => ProductionConfigurationValidator.Validate(config));
        Assert.Contains("PostgreSQL", exception.Message);
    }
}