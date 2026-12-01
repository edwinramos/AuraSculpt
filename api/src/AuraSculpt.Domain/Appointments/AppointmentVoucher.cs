using AuraSculpt.Domain.Common;

namespace AuraSculpt.Domain.Appointments;

/// <summary>Imagen del comprobante de abono, almacenada aparte de la cita para no cargarla en las listas.</summary>
public sealed class AppointmentVoucher : Entity
{
    private AppointmentVoucher() { }

    public Guid AppointmentId { get; private set; }
    public string FileName { get; private set; } = default!;
    public string ContentType { get; private set; } = default!;
    public byte[] Data { get; private set; } = default!;
    public long SizeBytes { get; private set; }
    public DateTimeOffset UploadedAt { get; private set; }

    public static AppointmentVoucher Create(
        Guid appointmentId, string fileName, string contentType, byte[] data) => new()
    {
        AppointmentId = appointmentId,
        FileName = Sanitize(fileName),
        ContentType = contentType,
        Data = data,
        SizeBytes = data.LongLength,
        UploadedAt = DateTimeOffset.UtcNow,
    };

    public void Replace(string fileName, string contentType, byte[] data)
    {
        FileName = Sanitize(fileName);
        ContentType = contentType;
        Data = data;
        SizeBytes = data.LongLength;
        UploadedAt = DateTimeOffset.UtcNow;
        Touch();
    }

    private static string Sanitize(string fileName)
    {
        var name = Path.GetFileName((fileName ?? string.Empty).Replace('\\', '/'));
        return string.IsNullOrWhiteSpace(name) ? "comprobante" : name;
    }
}
