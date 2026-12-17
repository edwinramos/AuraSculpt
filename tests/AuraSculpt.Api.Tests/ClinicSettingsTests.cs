using System.Net;
using System.Net.Http.Json;
using AuraSculpt.Api.Tests.Infrastructure;
using AuraSculpt.Application.Settings;
using Xunit;

namespace AuraSculpt.Api.Tests;

[Collection("ApiTests")]
public sealed class ClinicSettingsTests : ApiTestBase
{
    public ClinicSettingsTests(DatabaseFixture db) : base(db) { }

    [Fact]
    public async Task GetClinicSettings_Is_Public_And_Returns_Neutral_Defaults()
    {
        var response = await Client.GetAsync("/api/clinic-settings");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var dto = await ReadAsync<ClinicSettingsDto>(response);
        Assert.Null(dto.Id);
        Assert.Equal("AuraSculpt", dto.ClinicName);
        Assert.Equal("Suite Clínica", dto.ClinicSubtitle);
        Assert.Equal(string.Empty, dto.DirectorName);
        Assert.Equal("Portal del paciente", dto.PatientPortalSubtitle);
        Assert.DoesNotContain("Milton", dto.DirectorName, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Santiago", dto.CityCountry, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task UpdateClinicSettings_Requires_Admin_Role()
    {
        await SeedAdminAsync();
        var adminToken = await LoginAsync(TestConfig.AdminDocument, TestConfig.AdminPassword);

        using var reg = new HttpRequestMessage(HttpMethod.Post, "/api/auth/register")
        {
            Content = JsonContent.Create(new
            {
                documentId = "555-5555555-1",
                fullName = "Medico Prueba",
                email = "medico@test.local",
                password = "MedicoPassword#2026",
                role = "Medico"
            })
        };
        reg.Headers.Authorization = new("Bearer", adminToken);
        var regRes = await Client.SendAsync(reg);
        Assert.Equal(HttpStatusCode.Created, regRes.StatusCode);
        var medicoToken = await LoginAsync("555-5555555-1", "MedicoPassword#2026");

        var payload = new
        {
            clinicName = "Clínica Estética Caribe",
            clinicSubtitle = "Medicina Estética Avanzada",
            directorName = "Dra. Sofía Méndez",
            specialtyLabel = "Medicina Estética",
            cityCountry = "Santo Domingo, RD",
            address = "Av. Abraham Lincoln 402",
            phone = "18095550100",
            email = "contacto@clinicacaribe.do",
            rnc = "131000001",
            patientPortalSubtitle = "Portal del paciente"
        };

        var anonRes = await Client.PutAsJsonAsync("/api/clinic-settings", payload);
        Assert.Equal(HttpStatusCode.Unauthorized, anonRes.StatusCode);

        using var medicoReq = new HttpRequestMessage(HttpMethod.Put, "/api/clinic-settings")
        {
            Content = JsonContent.Create(payload)
        };
        medicoReq.Headers.Authorization = new("Bearer", medicoToken);
        var medicoRes = await Client.SendAsync(medicoReq);
        Assert.Equal(HttpStatusCode.Forbidden, medicoRes.StatusCode);
    }

    [Fact]
    public async Task UpdateClinicSettings_Persists_And_Rejects_Invalid_Input()
    {
        await SeedAdminAsync();
        var adminToken = await LoginAsync(TestConfig.AdminDocument, TestConfig.AdminPassword);

        using var invalidReq = new HttpRequestMessage(HttpMethod.Put, "/api/clinic-settings")
        {
            Content = JsonContent.Create(new
            {
                clinicName = "",
                clinicSubtitle = "Suite",
                directorName = "",
                specialtyLabel = "",
                cityCountry = "",
                address = (string?)null,
                phone = (string?)null,
                email = "correo-invalido",
                rnc = (string?)null,
                patientPortalSubtitle = "Portal"
            })
        };
        invalidReq.Headers.Authorization = new("Bearer", adminToken);
        var invalidRes = await Client.SendAsync(invalidReq);
        Assert.Equal(HttpStatusCode.BadRequest, invalidRes.StatusCode);

        using var validReq = new HttpRequestMessage(HttpMethod.Put, "/api/clinic-settings")
        {
            Content = JsonContent.Create(new
            {
                clinicName = "Clínica Lumina",
                clinicSubtitle = "Armonización & Láser",
                directorName = "Dra. Elena Almonte",
                specialtyLabel = "Dermocosmética",
                cityCountry = "Santo Domingo, RD",
                address = "Piantini, Torre Azul Piso 4",
                phone = "18095559988",
                email = "hola@clinicalumina.do",
                rnc = "131999888",
                patientPortalSubtitle = "Mi espacio clínico"
            })
        };
        validReq.Headers.Authorization = new("Bearer", adminToken);
        var validRes = await Client.SendAsync(validReq);
        Assert.Equal(HttpStatusCode.OK, validRes.StatusCode);

        var updated = await ReadAsync<ClinicSettingsDto>(validRes);
        Assert.NotNull(updated.Id);
        Assert.Equal("Clínica Lumina", updated.ClinicName);
        Assert.Equal("Dra. Elena Almonte", updated.DirectorName);

        var getRes = await Client.GetAsync("/api/clinic-settings");
        Assert.Equal(HttpStatusCode.OK, getRes.StatusCode);
        var persisted = await ReadAsync<ClinicSettingsDto>(getRes);
        Assert.Equal(updated.Id, persisted.Id);
        Assert.Equal("Clínica Lumina", persisted.ClinicName);
        Assert.Equal("Armonización & Láser", persisted.ClinicSubtitle);
        Assert.Equal("Dra. Elena Almonte", persisted.DirectorName);
        Assert.Equal("Dermocosmética", persisted.SpecialtyLabel);
        Assert.Equal("Santo Domingo, RD", persisted.CityCountry);
        Assert.Equal("Piantini, Torre Azul Piso 4", persisted.Address);
        Assert.Equal("18095559988", persisted.Phone);
        Assert.Equal("hola@clinicalumina.do", persisted.Email);
        Assert.Equal("131999888", persisted.Rnc);
        Assert.Equal("Mi espacio clínico", persisted.PatientPortalSubtitle);
    }
}
