using System.Text.Json;
using AuraSculpt.Application.Abstractions;
using AuraSculpt.Application.Invoicing;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace AuraSculpt.Application.Invoicing;

public sealed class DgiiOptions
{
    public string BaseUrl { get; set; } = "https://api.dgii.gov.do/v2";
    public int TimeoutSeconds { get; set; } = 30;
    public bool UseMock { get; set; } = true;
}

public sealed class MockDgiiClient : IDgiiClient
{
    private readonly HttpClient _httpClient;
    private readonly DgiiOptions _options;
    private readonly ILogger<MockDgiiClient> _logger;

    public MockDgiiClient(HttpClient httpClient, IOptions<DgiiOptions> options, ILogger<MockDgiiClient> logger)
    {
        _httpClient = httpClient;
        _options = options.Value;
        _logger = logger;
    }

    public async Task<DgiiSendResult> SendInvoiceAsync(string xmlSigned, string ncf, CancellationToken ct = default)
    {
        if (_options.UseMock)
        {
            return await SendMockAsync(xmlSigned, ncf, ct);
        }

        return await SendRealAsync(xmlSigned, ncf, ct);
    }

    public async Task<DgiiStatusResult> GetStatusAsync(string trackId, CancellationToken ct = default)
    {
        if (_options.UseMock)
        {
            return await GetStatusMockAsync(trackId, ct);
        }

        return await GetStatusRealAsync(trackId, ct);
    }

    private async Task<DgiiSendResult> SendMockAsync(string xmlSigned, string ncf, CancellationToken ct)
    {
        _logger.LogInformation("MOCK DGII: Enviando e-CF {Ncf}", ncf);
        
        // Simular delay de red
        var delay = Random.Shared.Next(500, 2000);
        await Task.Delay(delay, ct);

        // 95% éxito, 5% rechazo aleatorio para testing
        var success = Random.Shared.Next(100) < 95;
        
        if (success)
        {
            var trackId = $"TRACK-{DateTimeOffset.UtcNow:yyyyMMddHHmmss}-{Random.Shared.Next(1000, 9999)}";
            _logger.LogInformation("MOCK DGII: e-CF {Ncf} ACEPTADO, TrackId={TrackId}", ncf, trackId);
            return new DgiiSendResult(true, trackId, null, $"<Respuesta><TrackId>{trackId}</TrackId><Estado>ACEPTADO</Estado></Respuesta>");
        }
        else
        {
            var errorCode = Random.Shared.Next(1, 5) switch
            {
                1 => "E001",
                2 => "E002",
                3 => "E003",
                _ => "E999"
            };
            var errorMsg = errorCode switch
            {
                "E001" => "Error en la estructura del XML",
                "E002" => "NCF duplicado",
                "E003" => "Certificado expirado",
                _ => "Error desconocido"
            };
            _logger.LogWarning("MOCK DGII: e-CF {Ncf} RECHAZADO, Error={ErrorCode}", ncf, errorCode);
            return new DgiiSendResult(false, null, errorCode, $"<Respuesta><Error><Codigo>{errorCode}</Codigo><Mensaje>{errorMsg}</Mensaje></Error></Respuesta>");
        }
    }

    private async Task<DgiiStatusResult> GetStatusMockAsync(string trackId, CancellationToken ct)
    {
        _logger.LogInformation("MOCK DGII: Consultando estado TrackId={TrackId}", trackId);
        
        // Simular delay
        var delay = Random.Shared.Next(200, 1000);
        await Task.Delay(delay, ct);

        // 90% ACK, 10% RECHAZADO
        var acknowledged = Random.Shared.Next(100) < 90;
        
        if (acknowledged)
        {
            return new DgiiStatusResult(true, "ACEPTADO", 
                $"<Acuse><TrackId>{trackId}</TrackId><Estado>ACEPTADO</Estado><FechaAcuse>{DateTimeOffset.UtcNow:yyyy-MM-ddTHH:mm:sszzz}</FechaAcuse></Acuse>");
        }
        else
        {
            return new DgiiStatusResult(false, "RECHAZADO",
                $"<Acuse><TrackId>{trackId}</TrackId><Estado>RECHAZADO</Estado><Error>Error en validación posterior</Error></Acuse>");
        }
    }

    private async Task<DgiiSendResult> SendRealAsync(string xmlSigned, string ncf, CancellationToken ct)
    {
        var url = $"{_options.BaseUrl}/comprobantes";
        var content = new StringContent(xmlSigned, System.Text.Encoding.UTF8, "application/xml");
        
        var response = await _httpClient.PostAsync(url, content, ct);
        var responseXml = await response.Content.ReadAsStringAsync(ct);
        
        if (response.IsSuccessStatusCode)
        {
            using var doc = JsonDocument.Parse(responseXml);
            var trackId = doc.RootElement.GetProperty("trackId").GetString();
            return new DgiiSendResult(true, trackId, null, responseXml);
        }
        else
        {
            return new DgiiSendResult(false, null, "HTTP_" + (int)response.StatusCode, responseXml);
        }
    }

    private async Task<DgiiStatusResult> GetStatusRealAsync(string trackId, CancellationToken ct)
    {
        var url = $"{_options.BaseUrl}/comprobantes/{trackId}/estado";
        var response = await _httpClient.GetAsync(url, ct);
        var responseXml = await response.Content.ReadAsStringAsync(ct);
        
        if (response.IsSuccessStatusCode)
        {
            using var doc = JsonDocument.Parse(responseXml);
            var estado = doc.RootElement.GetProperty("estado").GetString();
            return new DgiiStatusResult(estado == "ACEPTADO", estado ?? "DESCONOCIDO", responseXml);
        }
        else
        {
            return new DgiiStatusResult(false, "ERROR_HTTP", responseXml);
        }
    }
}
