using System.Text;
using System.Text.Json.Serialization;
using AuraSculpt.Api.Endpoints;
using AuraSculpt.Api.Infrastructure;
using AuraSculpt.Domain.Users;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using AuraSculpt.Application;
using AuraSculpt.Infrastructure;
using AuraSculpt.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

// JWT Authentication para personal del consultorio + esquema del portal del paciente
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
.AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = new SymmetricSecurityKey(
            Encoding.UTF8.GetBytes(builder.Configuration["Jwt:Secret"] ?? throw new InvalidOperationException("Jwt:Secret no configurado."))),
        ValidateIssuer = false,
        ValidateAudience = false,
        ClockSkew = TimeSpan.Zero
    };
    options.Events = new JwtBearerEvents
    {
        OnMessageReceived = context =>
        {
            var token = context.HttpContext.Request.Headers.Authorization.ToString();
            if (string.IsNullOrEmpty(token) && context.HttpContext.Request.Query.ContainsKey("token"))
            {
                token = context.HttpContext.Request.Query["token"];
            }
            if (!string.IsNullOrEmpty(token) && token.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            {
                context.Token = token.Substring("Bearer ".Length).Trim();
            }
            return Task.CompletedTask;
        }
    };
})
.AddScheme<AuthenticationSchemeOptions, PatientBearerAuthenticationHandler>(
    PatientBearerAuthenticationHandler.SchemeName, null);

builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("ClinicAdmin", policy => policy.RequireRole("Admin"));
    options.AddPolicy("ClinicStaff", policy => policy.RequireRole("Admin", "Medico", "Recepcionista", "Contador"));
});

builder.Services.ConfigureHttpJsonOptions(o =>
{
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
});

builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);

builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ValidationExceptionHandler>();

// Esquema de portal del paciente registrado arriba junto a JwtBearer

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

    // Seeder de usuario admin por defecto
    var userCount = await db.Users.CountAsync();
    if (userCount == 0)
    {
        var admin = new User
        {
            DocumentId = "000-0000000-0",
            FullName = "Dr. Milton Herrera",
            Email = "milton.herrera@clinica.com",
            PasswordHash = PasswordHasher.Hash("admin123"),
            Role = UserRole.Admin,
            IsActive = true
        };
        db.Users.Add(admin);
        await db.SaveChangesAsync();
    }
}

app.MapHealthChecks("/health");
app.MapGet("/", () => Results.Ok(new
{
    name = "AuraSculpt Clinical Suite API",
    version = "0.1.0",
    specialist = "Dr. Milton Herrera",
    modules = new[] { "Treatments", "BankAccounts", "Appointments", "Inventory", "Purchases", "Finance" }
}));

var api = app.MapGroup("/api").RequireAuthorization();
api.MapAuthEndpoints();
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
