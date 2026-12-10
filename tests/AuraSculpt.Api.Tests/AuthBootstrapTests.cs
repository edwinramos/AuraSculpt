using System.Net;
using System.Net.Http.Json;
using AuraSculpt.Api.Tests.Infrastructure;
using AuraSculpt.Domain.Users;
using Xunit;

namespace AuraSculpt.Api.Tests;

[Collection("ApiTests")]
public sealed class AuthBootstrapTests : ApiTestBase
{
    public AuthBootstrapTests(DatabaseFixture db) : base(db) { }

    [Fact]
    public async Task Bootstrap_RequiresToken_And_CanOnlyRunOnce()
    {
        var body = new
        {
            documentId = "111111111-1",
            fullName = "Admin Bootstrap",
            email = "bootstrap@test.local",
            password = "Bootstrap#2026"
        };

        using (var noToken = new HttpRequestMessage(HttpMethod.Post, "/api/auth/bootstrap") { Content = JsonContent.Create(body) })
        {
            var response = await Client.SendAsync(noToken);
            Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        }

        using (var wrongToken = new HttpRequestMessage(HttpMethod.Post, "/api/auth/bootstrap") { Content = JsonContent.Create(body) })
        {
            wrongToken.Headers.Add("X-Bootstrap-Token", "wrong-token");
            var response = await Client.SendAsync(wrongToken);
            Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        }

        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth/bootstrap") { Content = JsonContent.Create(body) };
        request.Headers.Add("X-Bootstrap-Token", TestConfig.BootstrapToken);
        var created = await Client.SendAsync(request);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        var token = await GetTokenAsync(created);
        Assert.False(string.IsNullOrWhiteSpace(token));

        using var repeat = new HttpRequestMessage(HttpMethod.Post, "/api/auth/bootstrap") { Content = JsonContent.Create(body) };
        repeat.Headers.Add("X-Bootstrap-Token", TestConfig.BootstrapToken);
        var conflict = await Client.SendAsync(repeat);
        Assert.Equal(HttpStatusCode.Conflict, conflict.StatusCode);
    }

    [Fact]
    public async Task Bootstrap_RejectsShortPassword()
    {
        var body = new
        {
            documentId = "111111111-2",
            fullName = "Admin Bootstrap Corto",
            email = "bootstrap2@test.local",
            password = "corta"
        };

        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth/bootstrap") { Content = JsonContent.Create(body) };
        request.Headers.Add("X-Bootstrap-Token", TestConfig.BootstrapToken);

        var response = await Client.SendAsync(request);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Register_Anonymous_CannotCreateAdmin()
    {
        var response = await Client.PostAsJsonAsync("/api/auth/register", new
        {
            documentId = "222222222-1",
            fullName = "Usuario Anónimo",
            email = "anon@test.local",
            password = "Password#2026",
            role = "Admin"
        });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Admin_CanCreateMedico_And_Medico_CannotCreateAdmin()
    {
        await SeedAdminAsync();
        var adminToken = await LoginAsync(TestConfig.AdminDocument, TestConfig.AdminPassword);

        using var createMedicoRequest = new HttpRequestMessage(HttpMethod.Post, "/api/auth/register")
        {
            Content = JsonContent.Create(new
            {
                documentId = "333333333-1",
                fullName = "Médico Test",
                email = "medico@test.local",
                password = "Medico#2026",
                role = "Medico"
            })
        };
        createMedicoRequest.Headers.Authorization = new("Bearer", adminToken);
        var createMedico = await Client.SendAsync(createMedicoRequest);
        Assert.Equal(HttpStatusCode.Created, createMedico.StatusCode);

        var medicoToken = await LoginAsync("333333333-1", "Medico#2026");
        using var medicoRequest = new HttpRequestMessage(HttpMethod.Post, "/api/auth/register")
        {
            Content = JsonContent.Create(new
            {
                documentId = "555555555-1",
                fullName = "Intento Admin desde Médico",
                email = "medico-admin@test.local",
                password = "Intento2#2026",
                role = "Admin"
            })
        };
        medicoRequest.Headers.Authorization = new("Bearer", medicoToken);
        var forbidden = await Client.SendAsync(medicoRequest);
        Assert.Equal(HttpStatusCode.Forbidden, forbidden.StatusCode);
    }

    [Fact]
    public async Task ShortPassword_Register_IsRejected()
    {
        await SeedAdminAsync();
        var adminToken = await LoginAsync(TestConfig.AdminDocument, TestConfig.AdminPassword);

        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth/register")
        {
            Content = JsonContent.Create(new
            {
                documentId = "666666666-1",
                fullName = "Usuario Corto",
                email = "corto@test.local",
                password = "corto",
                role = "Recepcionista"
            })
        };
        request.Headers.Authorization = new("Bearer", adminToken);

        var response = await Client.SendAsync(request);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Login_WrongPassword_Returns401()
    {
        await SeedAdminAsync();

        var response = await Client.PostAsJsonAsync("/api/auth/login", new
        {
            documentId = TestConfig.AdminDocument,
            password = "incorrecta#2026"
        });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Login_RateLimit_Returns429()
    {
        await SeedAdminAsync();

        var statuses = new List<HttpStatusCode>();
        for (var i = 0; i < 6; i++)
        {
            var response = await Client.PostAsJsonAsync("/api/auth/login", new
            {
                documentId = TestConfig.AdminDocument,
                password = $"incorrecta-{i}#2026"
            });
            statuses.Add(response.StatusCode);
            await response.Content.ReadAsStringAsync();
        }

        Assert.Equal(6, statuses.Count);
        Assert.Equal(5, statuses.Take(5).Count(s => s == HttpStatusCode.Unauthorized));
        Assert.Equal(HttpStatusCode.TooManyRequests, statuses[5]);
    }

    [Fact]
    public async Task Cors_AllowsConfiguredOrigin_And_BlocksOther()
    {
        using var allowed = new HttpRequestMessage(HttpMethod.Options, "/api/auth/login");
        allowed.Headers.Add("Origin", TestConfig.CorsOrigin);
        allowed.Headers.Add("Access-Control-Request-Method", "POST");
        allowed.Headers.Add("Access-Control-Request-Headers", "content-type");

        var allowedResponse = await Client.SendAsync(allowed);
        Assert.True(allowedResponse.Headers.Contains("Access-Control-Allow-Origin"));
        Assert.Equal(TestConfig.CorsOrigin, allowedResponse.Headers.GetValues("Access-Control-Allow-Origin").Single());

        using var blocked = new HttpRequestMessage(HttpMethod.Options, "/api/auth/login");
        blocked.Headers.Add("Origin", "https://evil.example");
        blocked.Headers.Add("Access-Control-Request-Method", "POST");

        var blockedResponse = await Client.SendAsync(blocked);
        Assert.True(
            blockedResponse.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.NoContent,
            $"Estado inesperado para el origen no permitido: {blockedResponse.StatusCode}");
        Assert.False(blockedResponse.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Fact]
    public async Task OpenApi_Disabled_And_Health_OK()
    {
        var openApi = await Client.GetAsync("/openapi/v1.json");
        Assert.Equal(HttpStatusCode.NotFound, openApi.StatusCode);

        var health = await Client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, health.StatusCode);
    }
}