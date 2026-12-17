using AuraSculpt.Domain.Common;

namespace AuraSculpt.Domain.Settings;

public sealed class ClinicSettings : Entity
{
    private ClinicSettings() { }

    public string ClinicName { get; private set; } = "AuraSculpt";
    public string ClinicSubtitle { get; private set; } = "Suite Clínica";
    public string DirectorName { get; private set; } = string.Empty;
    public string SpecialtyLabel { get; private set; } = string.Empty;
    public string CityCountry { get; private set; } = "República Dominicana";
    public string? Address { get; private set; }
    public string? Phone { get; private set; }
    public string? Email { get; private set; }
    public string? Rnc { get; private set; }
    public string PatientPortalSubtitle { get; private set; } = "Portal del paciente";

    public static ClinicSettings Create(
        string clinicName,
        string? clinicSubtitle,
        string? directorName,
        string? specialtyLabel,
        string? cityCountry,
        string? address,
        string? phone,
        string? email,
        string? rnc,
        string? patientPortalSubtitle) => new()
    {
        ClinicName = clinicName.Trim(),
        ClinicSubtitle = string.IsNullOrWhiteSpace(clinicSubtitle) ? "Suite Clínica" : clinicSubtitle.Trim(),
        DirectorName = directorName?.Trim() ?? string.Empty,
        SpecialtyLabel = specialtyLabel?.Trim() ?? string.Empty,
        CityCountry = cityCountry?.Trim() ?? string.Empty,
        Address = NullIfWhiteSpace(address),
        Phone = NullIfWhiteSpace(phone),
        Email = NullIfWhiteSpace(email),
        Rnc = NullIfWhiteSpace(rnc),
        PatientPortalSubtitle = string.IsNullOrWhiteSpace(patientPortalSubtitle)
            ? "Portal del paciente"
            : patientPortalSubtitle.Trim(),
    };

    public void Update(
        string clinicName,
        string? clinicSubtitle,
        string? directorName,
        string? specialtyLabel,
        string? cityCountry,
        string? address,
        string? phone,
        string? email,
        string? rnc,
        string? patientPortalSubtitle)
    {
        ClinicName = clinicName.Trim();
        ClinicSubtitle = string.IsNullOrWhiteSpace(clinicSubtitle) ? "Suite Clínica" : clinicSubtitle.Trim();
        DirectorName = directorName?.Trim() ?? string.Empty;
        SpecialtyLabel = specialtyLabel?.Trim() ?? string.Empty;
        CityCountry = cityCountry?.Trim() ?? string.Empty;
        Address = NullIfWhiteSpace(address);
        Phone = NullIfWhiteSpace(phone);
        Email = NullIfWhiteSpace(email);
        Rnc = NullIfWhiteSpace(rnc);
        PatientPortalSubtitle = string.IsNullOrWhiteSpace(patientPortalSubtitle)
            ? "Portal del paciente"
            : patientPortalSubtitle.Trim();
        Touch();
    }

    private static string? NullIfWhiteSpace(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
