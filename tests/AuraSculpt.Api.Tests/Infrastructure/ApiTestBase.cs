using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using AuraSculpt.Domain.Users;
using AuraSculpt.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace AuraSculpt.Api.Tests.Infrastructure;

public abstract class ApiTestBase : IAsyncLifetime
{
    protected DatabaseFixture Db { get; }

    protected ApiFactory Factory { get; private set; } = default!;
    protected HttpClient Client { get; private set; } = default!;

    protected FakeEmailSender Emails => Factory.EmailSender;

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    protected ApiTestBase(DatabaseFixture db) => Db = db;

    public async Task InitializeAsync()
    {
        Factory = new ApiFactory(Db.ConnectionString);
        Client = Factory.CreateClient();
        await Db.PrepareAsync(Factory.Services);
        await Db.ResetAsync();
        Emails.Clear();
    }

    public async Task DisposeAsync()
    {
        Client.Dispose();
        Factory.Dispose();
    }

    protected async Task SeedAdminAsync()
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        if (await db.Users.AnyAsync()) return;

        db.Users.Add(new User
        {
            DocumentId = TestConfig.AdminDocument,
            FullName = "Admin Test",
            Email = "admin@test.local",
            PasswordHash = PasswordHasher.Hash(TestConfig.AdminPassword),
            Role = UserRole.Admin,
            IsActive = true
        });
        await db.SaveChangesAsync();
    }

    protected async Task<string> LoginAsync(string documentId, string password)
    {
        var response = await Client.PostAsJsonAsync("/api/auth/login", new { documentId, password });
        var body = await response.Content.ReadAsStringAsync();
        response.EnsureSuccessStatusCode();

        using var doc = JsonDocument.Parse(body);
        if (doc.RootElement.TryGetProperty("token", out var token)) return token.GetString()!;
        return doc.RootElement.GetProperty("Token").GetString()!;
    }

    protected static async Task<string> GetTokenAsync(HttpResponseMessage response)
    {
        var payload = await ReadAsync<JsonElement>(response);
        if (payload.TryGetProperty("token", out var token)) return token.GetString()!;
        return payload.GetProperty("Token").GetString()!;
    }

    protected static async Task<T> ReadAsync<T>(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        return JsonSerializer.Deserialize<T>(body, JsonOptions)
            ?? throw new InvalidOperationException($"Respuesta vacía o inválida: {body}");
    }

    
}