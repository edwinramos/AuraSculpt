using System.Collections.Concurrent;
using System.Text.RegularExpressions;
using AuraSculpt.Application.Abstractions;

namespace AuraSculpt.Api.Tests.Infrastructure;

public sealed class FakeEmailSender : IEmailSender
{
    private ConcurrentQueue<EmailMessage> _messages = new();

    public IReadOnlyCollection<EmailMessage> Messages => _messages;

    public Task SendAsync(EmailMessage message, CancellationToken ct = default)
    {
        _messages.Enqueue(message);
        return Task.CompletedTask;
    }

    public void Clear() => _messages = new ConcurrentQueue<EmailMessage>();

    public string? LatestCode()
    {
        foreach (var message in _messages.Reverse())
        {
            var match = Regex.Match(message.Text, @"\b(\d{6})\b");
            if (match.Success) return match.Groups[1].Value;
        }

        return null;
    }
}