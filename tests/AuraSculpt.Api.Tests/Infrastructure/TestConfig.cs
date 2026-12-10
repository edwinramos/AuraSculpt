namespace AuraSculpt.Api.Tests.Infrastructure;

internal static class TestConfig
{
    public const string AdminDocument = "000-0000000-0";
    public const string AdminPassword = "TestAdmin#2026";
    public const string BootstrapToken = "test-bootstrap-token-0123456789";
    public const string JwtSecret = "test-integration-jwt-secret-0123456789abcdef";
    public const string PatientTokenSecret = "test-integration-patient-token-0123456789abcdef";
    public const string OtpPepper = "test-integration-otp-pepper-0123456789abcdef0123456789";
    public const string CorsOrigin = "https://tests.local";
}