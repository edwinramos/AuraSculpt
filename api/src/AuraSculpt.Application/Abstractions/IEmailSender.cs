namespace AuraSculpt.Application.Abstractions;

public sealed record EmailMessage(string To, string Subject, string Html, string Text);

public interface IEmailSender
{
    Task SendAsync(EmailMessage message, CancellationToken ct = default);
}

public sealed class EmailDeliveryException(string message, Exception? inner = null)
    : Exception(message, inner);