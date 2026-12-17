using System.Text;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using AuraSculpt.Api.Endpoints;
using AuraSculpt.Api.Infrastructure;
using AuraSculpt.Domain.Users;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.IdentityModel.Tokens;
using OpenTelemetry;
using OpenTelemetry.Exporter;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;
using AuraSculpt.Api;
using AuraSculpt.Application;
using AuraSculpt.Application.Abstractions;
using AuraSculpt.Infrastructure;
using AuraSculpt.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddHttpContextAccessor();

if (!builder.Environment.IsDevelopment())
{
    ProductionConfigurationValidator.Validate(builder.Configuration);
}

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
    options.AddPolicy("ClinicAccounting", policy => policy.RequireRole("Admin", "Contador"));
});

builder.Services.ConfigureHttpJsonOptions(o =>
{
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
});

builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddScoped<ICurrentUser, HttpContextCurrentUser>();

builder.Services.AddOpenTelemetry()
    .ConfigureResource(resource => resource.AddService("AuraSculpt.Api"))
    .WithTracing(tracing => tracing
        .AddAspNetCoreInstrumentation(o => o.RecordException = true)
        .AddHttpClientInstrumentation()
        .AddEntityFrameworkCoreInstrumentation())
    .WithMetrics(metrics => metrics
        .AddAspNetCoreInstrumentation()
        .AddHttpClientInstrumentation()
        .AddRuntimeInstrumentation()
        .AddMeter("AuraSculpt")
        .AddPrometheusExporter());

builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ValidationExceptionHandler>();

// CORS: orígenes explícitos desde configuración. La API usa JWT en el header,
// no cookies, por lo que no necesita AllowCredentials.
var allowedOrigins = builder.Configuration
    .GetSection("Cors:Origins")
    .Get<string[]>()?
    .Where(o => !string.IsNullOrWhiteSpace(o))
    .Select(o => o.Trim())
    .Distinct(StringComparer.OrdinalIgnoreCase)
    .ToArray() ?? [];

builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
    .WithOrigins(allowedOrigins)
    .AllowAnyHeader()
    .AllowAnyMethod()));

// Límites por IP para login, registro, bootstrap y OTP del paciente.
// El límite global es una red de seguridad para todo el API.
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

    static RateLimitPartition<string> PartitionByIp(HttpContext context, int permitLimit, TimeSpan window) =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = permitLimit,
                Window = window,
                QueueLimit = 0
            });

    options.AddPolicy("login", context => PartitionByIp(context, 5, TimeSpan.FromMinutes(1)));
    options.AddPolicy("register", context => PartitionByIp(context, 10, TimeSpan.FromMinutes(1)));
    options.AddPolicy("bootstrap", context => PartitionByIp(context, 10, TimeSpan.FromHours(1)));
    options.AddPolicy("otp", context => PartitionByIp(context, 10, TimeSpan.FromMinutes(15)));

    options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 300,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0
            }));
});

builder.Services.AddHealthChecks()
    .AddDbContextCheck<AppDbContext>("postgres");

var app = builder.Build();

// Modo mantenimiento: aplica migraciones y sale. Lo usa el servicio migrate de compose.
if (args.Contains("--migrate"))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.MigrateAsync();
    return;
}

if (app.Environment.IsDevelopment())
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.MigrateAsync();
    await AppDbSeeder.SeedAsync(db);

    // Seeder de usuario admin por defecto: SOLO en Development.
    // La contraseña DEBE tener al menos 10 caracteres (validación del login).
    var admin = await db.Users.FirstOrDefaultAsync(u => u.DocumentId == "000-0000000-0");
    if (admin is null)
    {
        admin = new User
        {
            DocumentId = "000-0000000-0",
            FullName = "Dr. Milton Herrera",
            Email = "milton.herrera@clinica.com",
            Role = UserRole.Admin,
            IsActive = true
        };
        db.Users.Add(admin);
    }
    // En Development siempre fijamos una credencial conocida para el admin sembrado.
    admin.FullName = "Dr. Milton Herrera";
    admin.Email = "milton.herrera@clinica.com";
    admin.Role = UserRole.Admin;
    admin.IsActive = true;
    admin.PasswordHash = PasswordHasher.Hash("AdminAura2026!");
    await db.SaveChangesAsync();
}

if (!app.Environment.IsDevelopment())
{
    // La API debe quedarse detrás del proxy TLS (Caddy). Confía en un solo salto:
    // X-Forwarded-* lo inyecta Caddy. No expongas la API directamente a Internet.
    var forwardedOptions = new ForwardedHeadersOptions
    {
        ForwardedHeaders = ForwardedHeaders.XForwardedFor
            | ForwardedHeaders.XForwardedProto
            | ForwardedHeaders.XForwardedHost
    };
    forwardedOptions.KnownIPNetworks.Clear();
    forwardedOptions.KnownProxies.Clear();

    app.UseForwardedHeaders(forwardedOptions);
    app.UseHsts();
    app.UseHttpsRedirection();
}

app.UseExceptionHandler();
app.UseRateLimiter();
app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.UseMiddleware<AuditSensitiveReadMiddleware>();
app.UseOpenTelemetryPrometheusScrapingEndpoint();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.MapHealthChecks("/health");
app.MapGet("/", () => Results.Ok(new
{
    name = "AuraSculpt Clinical Suite API",
    version = "0.2.0",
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
api.MapInvoicingEndpoints();
api.MapClinicSettingsEndpoints();

app.Run();

public partial class Program;