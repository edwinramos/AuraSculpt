using System.Net;
using System.Net.Http.Json;
using AuraSculpt.Api.Tests.Infrastructure;
using Xunit;

namespace AuraSculpt.Api.Tests;

[Collection("ApiTests")]
public sealed class InvoicingRoleTests : ApiTestBase
{
    public InvoicingRoleTests(DatabaseFixture db) : base(db) { }

    [Fact]
    public async Task Invoicing_Is_Restricted_To_Admin_And_Contador()
    {
        await SeedAdminAsync();
        var adminToken = await LoginAsync(TestConfig.AdminDocument, TestConfig.AdminPassword);

        var contadorToken = await CreateUserAsync("Contador", "777777777-1", "Contador#2026", adminToken);
        var medicoToken = await CreateUserAsync("Medico", "888888888-1", "Medico#2026", adminToken);
        var recepcionistaToken = await CreateUserAsync("Recepcionista", "999999999-1", "Recep#2026", adminToken);

        foreach (var token in new[] { adminToken, contadorToken })
        {
            var config = await GetConfig(token);
            Assert.True(
                config.StatusCode is HttpStatusCode.OK or HttpStatusCode.NotFound,
                $"Rol permitido obtuvo {(int)config.StatusCode}.");
        }

        foreach (var token in new[] { medicoToken, recepcionistaToken })
        {
            var config = await GetConfig(token);
            Assert.Equal(HttpStatusCode.Forbidden, config.StatusCode);

            using var dispatch = new HttpRequestMessage(HttpMethod.Post, "/api/invoicing/dispatch");
            dispatch.Headers.Authorization = new("Bearer", token);
            var forbiddenDispatch = await Client.SendAsync(dispatch);
            Assert.Equal(HttpStatusCode.Forbidden, forbiddenDispatch.StatusCode);
        }
    }

    private async Task<HttpResponseMessage> GetConfig(string token)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/invoicing/config");
        request.Headers.Authorization = new("Bearer", token);
        return await Client.SendAsync(request);
    }

    private async Task<string> CreateUserAsync(
        string role,
        string documentId,
        string password,
        string adminToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth/register")
        {
            Content = JsonContent.Create(new
            {
                documentId,
                fullName = $"{role} Test",
                email = $"{documentId}@test.local",
                password,
                role
            })
        };
        request.Headers.Authorization = new("Bearer", adminToken);

        var response = await Client.SendAsync(request);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        return await LoginAsync(documentId, password);
    }
}