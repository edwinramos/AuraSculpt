using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using AuraSculpt.Application.Abstractions;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace AuraSculpt.Infrastructure.PatientPortal;

public sealed class ResendEmailSender(
    HttpClient http,
    IConfiguration config,
    ILogger<ResendEmailSender> logger)
    : IEmailSender
{
    private const string Endpoint = "https://api.resend.com/emails";

    public async Task SendAsync(EmailMessage message, CancellationToken ct = default)
    {
        var apiKey = config["Resend:ApiKey"];
        var from = config["Resend:From"];

        if (string.IsNullOrWhiteSpace(apiKey) || string.IsNullOrWhiteSpace(from))
        {
            if (bool.TryParse(config["Resend:DevLogOtp"], out var devLog) && devLog)
            {
                logger.LogWarning(
                    "Resend no está configurado. DevLogOtp activo: código enviado solo a la consola para {Email}",
                    message.To);
                logger.LogWarning("{EmailBody}", message.Text);
                return;
            }

            throw new EmailDeliveryException(
                "Resend no está configurado. Define Resend:ApiKey y Resend:From.");
        }

        using var request = new HttpRequestMessage(HttpMethod.Post, Endpoint)
        {
            Content = JsonContent.Create(
                new
                {
                    from,
                    to = new[] { message.To },
                    subject = message.Subject,
                    html = message.Html,
                    text = message.Text,
                },
                options: new JsonSerializerOptions(JsonSerializerDefaults.Web)),
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);

        using var response = await http.SendAsync(request, ct);
        if (response.IsSuccessStatusCode)
            return;

        var body = await response.Content.ReadAsStringAsync(ct);
        string? requestId = null;
        if (response.Headers.TryGetValues("X-Request-Id", out var requestIds))
            requestId = requestIds.FirstOrDefault();

        logger.LogError(
            "Resend rechazó el envío. Status={Status} RequestId={RequestId} Body={Body}",
            (int)response.StatusCode,
            requestId,
            Truncate(body, 1000));

        throw new EmailDeliveryException(
            $"Resend devolvió el status {(int)response.StatusCode}.");
    }

    private static string Truncate(string value, int max) =>
        value.Length <= max ? value : value[..max];
}