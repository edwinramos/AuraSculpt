using AuraSculpt.Domain.Common;

namespace AuraSculpt.Domain.Patients;

/// <summary>
/// Código de un solo uso enviado por correo para verificar la identidad del paciente.
/// Solo se persiste el hash del código, nunca el código en claro.
/// </summary>
public sealed class EmailOtp : Entity
{
    private EmailOtp() { }

    public Guid PatientId { get; private set; }
    public string Phone { get; private set; } = default!;
    public string Email { get; private set; } = default!;
    public string CodeHash { get; private set; } = default!;
    public DateTimeOffset ExpiresAt { get; private set; }
    public DateTimeOffset? ConsumedAt { get; private set; }
    public int FailedAttempts { get; private set; }

    public static EmailOtp Create(
        Guid patientId,
        string phone,
        string email,
        string codeHash,
        TimeSpan lifetime) => new()
    {
        PatientId = patientId,
        Phone = phone,
        Email = email,
        CodeHash = codeHash,
        ExpiresAt = DateTimeOffset.UtcNow.Add(lifetime),
    };

    public bool IsActive(DateTimeOffset now) =>
        ConsumedAt is null && ExpiresAt > now;

    public void RegisterFailedAttempt()
    {
        FailedAttempts++;
        Touch();
    }

    public void Consume()
    {
        ConsumedAt = DateTimeOffset.UtcNow;
        Touch();
    }
}