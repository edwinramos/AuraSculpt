using System.Text.Json.Serialization;
using AuraSculpt.Api.Endpoints;
using AuraSculpt.Api.Infrastructure;
using Microsoft.AspNetCore.Authentication;
using AuraSculpt.Application;
using AuraSculpt.Infrastructure;
using AuraSculpt.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.ConfigureHttpJsonOptions(o =>
{
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
});

builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);

builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ValidationExceptionHandler>();

// Esquema propio del portal del paciente: NO es el esquema por defecto,
// por lo que los endpoints del consultorio siguen sin exigir autenticación.
builder.Services
    .AddAuthentication(PatientBearerAuthenticationHandler.SchemeName)
    .AddScheme<AuthenticationSchemeOptions, PatientBearerAuthenticationHandler>(
        PatientBearerAuthenticationHandler.SchemeName, null);
builder.Services.AddAuthorization();

builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
    .SetIsOriginAllowed(_ => true)
    .AllowAnyHeader()
    .AllowAnyMethod()
    .AllowCredentials()));

builder.Services.AddHealthChecks()
    .AddDbContextCheck<AppDbContext>("postgres");

var app = builder.Build();

app.UseExceptionHandler();
app.UseAuthentication();
app.UseAuthorization();
app.UseCors();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();

    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.MigrateAsync();
    await AppDbSeeder.SeedAsync(db);
}

app.MapHealthChecks("/health");
app.MapGet("/", () => Results.Ok(new
{
    name = "AuraSculpt Clinical Suite API",
    version = "0.1.0",
    specialist = "Dr. Milton Herrera",
    modules = new[] { "Treatments", "BankAccounts", "Appointments", "Inventory", "Purchases", "Finance" }
}));

var api = app.MapGroup("/api");
api.MapTreatmentEndpoints();
api.MapBankAccountEndpoints();
api.MapCabinEndpoints();
api.MapAppointmentEndpoints();
api.MapInventoryEndpoints();
api.MapPurchaseEndpoints();
api.MapFinanceEndpoints();
api.MapPatientPortalEndpoints();

app.Run();

public partial class Program;
