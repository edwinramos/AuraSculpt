using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using AuraSculpt.Application.Abstractions;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace AuraSculpt.Api.Tests.Infrastructure;

public sealed class ApiFactory(string connectionString) : WebApplicationFactory<Program>
{
    private readonly FakeEmailSender _emailSender = new();

    public FakeEmailSender EmailSender => _emailSender;

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Production");
        builder.UseSetting("ConnectionStrings:Postgres", connectionString);
        builder.UseSetting("Jwt:Secret", TestConfig.JwtSecret);
        builder.UseSetting("Jwt:ExpiryMinutes", "480");
        builder.UseSetting("PatientPortal:TokenSecret", TestConfig.PatientTokenSecret);
        builder.UseSetting("PatientPortal:Otp:Pepper", TestConfig.OtpPepper);
        builder.UseSetting("Resend:ApiKey", "test_resend_key_0123456789");
        builder.UseSetting("Resend:From", "AuraSculpt <test@example.com>");
        builder.UseSetting("Cors:Origins:0", TestConfig.CorsOrigin);
        builder.UseSetting("Cors:Origins:1", TestConfig.CorsOrigin);
        builder.UseSetting("Bootstrap:Token", TestConfig.BootstrapToken);

        builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IEmailSender>();
            services.AddSingleton<IEmailSender>(_emailSender);
        });
    }
}