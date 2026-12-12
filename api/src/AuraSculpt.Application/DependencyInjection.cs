using AuraSculpt.Application.Common;
using AuraSculpt.Application.Invoicing;
using FluentValidation;
using Microsoft.Extensions.DependencyInjection;

namespace AuraSculpt.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        var assembly = typeof(DependencyInjection).Assembly;

        services.AddMediatR(cfg =>
        {
            cfg.RegisterServicesFromAssembly(assembly);
            cfg.AddOpenBehavior(typeof(ValidationBehavior<,>));
        });
        services.AddValidatorsFromAssembly(assembly, includeInternalTypes: true);
        services.AddSingleton<BusinessMetrics>();

        // Invoicing
        services.AddScoped<IDgiiConfigService, InvoicingService>();
        services.AddScoped<INcfSequenceService, InvoicingService>();
        services.AddScoped<IDgiiSubmissionService, InvoicingService>();
        services.AddScoped<EcfXmlGenerator>();
        services.AddScoped<IDgiiClient, MockDgiiClient>();
        services.AddScoped<IInvoicePdfGenerator, InvoicePdfGenerator>();

        return services;
    }
}
