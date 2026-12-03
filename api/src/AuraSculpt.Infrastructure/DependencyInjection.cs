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

        services.AddDbContext<AppDbContext>(o => o
            .UseNpgsql(connectionString, npgsql => npgsql.MigrationsHistoryTable("__ef_migrations"))
            .UseSnakeCaseNamingConvention());

        services.AddScoped<IAppDbContext>(sp => sp.GetRequiredService<AppDbContext>());
        services.AddScoped<AuthService>();
        services.AddSingleton<IPatientTokenService, PatientTokenService>();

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
