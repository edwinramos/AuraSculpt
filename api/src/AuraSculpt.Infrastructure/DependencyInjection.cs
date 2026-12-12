using AuraSculpt.Application.Abstractions;
using AuraSculpt.Application.Finance;
using AuraSculpt.Application.PatientPortal;
using AuraSculpt.Infrastructure.PatientPortal;
using AuraSculpt.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace AuraSculpt.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration config)
    {
        var connectionString = config.GetConnectionString("Postgres")
            ?? throw new InvalidOperationException("Falta ConnectionStrings:Postgres");

        services.AddDbContext<AppDbContext>((sp, o) => o
            .UseNpgsql(connectionString, npgsql => npgsql.MigrationsHistoryTable("__ef_migrations"))
            .UseSnakeCaseNamingConvention()
            .AddInterceptors(sp.GetRequiredService<AuditSaveChangesInterceptor>()));

        services.AddScoped<AuditSaveChangesInterceptor>();
        services.AddScoped<IAuditWriter, AuditWriter>();
        services.AddScoped<IAppDbContext>(sp => sp.GetRequiredService<AppDbContext>());
        services.AddScoped<AuthService>();
        services.AddSingleton<IPatientTokenService, PatientTokenService>();

        var otpPepper = config["PatientPortal:Otp:Pepper"]
            ?? throw new InvalidOperationException("Falta PatientPortal:Otp:Pepper (mínimo 32 caracteres).");
        if (otpPepper.Length < 32)
            throw new InvalidOperationException("PatientPortal:Otp:Pepper debe tener al menos 32 caracteres.");

        services.AddSingleton(new OtpOptions
        {
            Pepper = otpPepper,
            LifetimeMinutes = config.GetValue("PatientPortal:Otp:LifetimeMinutes", 5),
            MaxAttempts = config.GetValue("PatientPortal:Otp:MaxAttempts", 5),
            ResendCooldownSeconds = config.GetValue("PatientPortal:Otp:ResendCooldownSeconds", 60),
            MaxSendPerHour = config.GetValue("PatientPortal:Otp:MaxSendPerHour", 5),
        });

        services.AddHttpClient<IEmailSender, ResendEmailSender>();
        services.AddScoped<EmailOtpService>();

        // Tasa DOP -> USD configurable por entorno (section: Financial:FX, default 60.0).
        // Lee el valor sin depender de extensiones de configuración: busca la clave
        // directamente en el proveedor activo (JSON o variables de entorno).
        var dopToUsdRate = 60.0m;
        foreach (var key in new[] { "Financial:FX:dopToUsdRate", "Financial__FX__dopToUsdRate" })
        {
            var raw = config[key];
            if (raw is not null && decimal.TryParse(raw, out var parsed))
            {
                dopToUsdRate = parsed;
                break;
            }
        }

        services.AddSingleton<FinancialOptions>(sp => new FinancialOptions { DopToUsdRate = dopToUsdRate });
        return services;
    }
}
