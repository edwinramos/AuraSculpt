namespace AuraSculpt.Application.PatientPortal;

public sealed class OtpOptions
{
    public string Pepper { get; set; } = "";
    public int LifetimeMinutes { get; set; } = 5;
    public int MaxAttempts { get; set; } = 5;
    public int ResendCooldownSeconds { get; set; } = 60;
    public int MaxSendPerHour { get; set; } = 5;
}