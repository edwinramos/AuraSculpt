using AuraSculpt.Domain.Common;

namespace AuraSculpt.Domain.Patients;

public sealed class Patient : Entity
{
    private Patient() { }

    public string DocumentId { get; private set; } = default!; // Cédula o Pasaporte
    public string FullName { get; private set; } = default!;
    public string WhatsAppPhone { get; private set; } = default!;
    public string? Email { get; private set; }
    public bool AcceptedPrivacyLaw17213 { get; private set; }
    public DateTimeOffset? PrivacyConsentAt { get; private set; }
    public bool AllowsSocialMediaPhotos { get; private set; }

    public static Patient Create(
        string documentId, string fullName, string whatsAppPhone,
        string? email, bool acceptedPrivacyLaw17213, bool allowsSocialMediaPhotos)
    {
        return new Patient
        {
            DocumentId = documentId.Trim(),
            FullName = fullName.Trim(),
            WhatsAppPhone = whatsAppPhone.Trim(),
            Email = email?.Trim(),
            AcceptedPrivacyLaw17213 = acceptedPrivacyLaw17213,
            PrivacyConsentAt = acceptedPrivacyLaw17213 ? DateTimeOffset.UtcNow : null,
            AllowsSocialMediaPhotos = allowsSocialMediaPhotos
        };
    }

    public void UpdateContactAndConsent(
        string fullName, string whatsAppPhone, string? email,
        bool acceptedPrivacyLaw17213, bool allowsSocialMediaPhotos)
    {
        FullName = fullName.Trim();
        WhatsAppPhone = whatsAppPhone.Trim();
        Email = email?.Trim();
        if (acceptedPrivacyLaw17213 && !AcceptedPrivacyLaw17213)
            PrivacyConsentAt = DateTimeOffset.UtcNow;
        AcceptedPrivacyLaw17213 = acceptedPrivacyLaw17213;
        AllowsSocialMediaPhotos = allowsSocialMediaPhotos;
        Touch();
    }
}
