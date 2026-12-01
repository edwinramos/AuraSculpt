using AuraSculpt.Application.Abstractions;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AuraSculpt.Application.Vouchers;

/// <summary>Archivo ya validado por el endpoint (multipart), independiente de ASP.NET.</summary>
public sealed record VoucherUpload(string FileName, string ContentType, byte[] Data);

public sealed record VoucherFileDto(string FileName, string ContentType, byte[] Data);

public static class DepositVoucherRules
{
    public const long MaxBytes = 8L * 1024 * 1024;
    public static readonly string[] AllowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];

    public static void Validate(VoucherUpload? upload)
    {
        if (upload is null) return;
        if (!AllowedTypes.Contains(upload.ContentType))
            throw new ValidationException("El comprobante debe ser una imagen JPG, PNG, WebP o GIF.");
        if (upload.Data is null || upload.Data.Length == 0)
            throw new ValidationException("El archivo del comprobante está vacío.");
        if (upload.Data.LongLength > MaxBytes)
            throw new ValidationException("El comprobante no puede superar los 8 MB.");
        if (!HasImageSignature(upload.Data, upload.ContentType))
            throw new ValidationException("El archivo no parece una imagen válida.");
    }

    private static bool HasImageSignature(byte[] d, string contentType) => contentType switch
    {
        "image/jpeg" => d.Length >= 3 && d[0] == 0xFF && d[1] == 0xD8 && d[2] == 0xFF,
        "image/png" => d.Length >= 8 && d[0] == 0x89 && d[1] == 0x50 && d[2] == 0x4E &&
                       d[3] == 0x47 && d[4] == 0x0D && d[5] == 0x0A && d[6] == 0x1A && d[7] == 0x0A,
        "image/gif" => d.Length >= 5 && d[0] == 0x47 && d[1] == 0x49 && d[2] == 0x46 && d[3] == 0x38,
        "image/webp" => d.Length >= 12 && d[0] == 0x52 && d[1] == 0x49 && d[2] == 0x46 && d[3] == 0x46 &&
                        d[8] == 0x57 && d[9] == 0x45 && d[10] == 0x42 && d[11] == 0x50,
        _ => false,
    };
}

public sealed record GetAppointmentVoucherQuery(Guid AppointmentId, Guid? PatientId = null)
    : IRequest<VoucherFileDto?>;

public sealed class GetAppointmentVoucherHandler(IAppDbContext db)
    : IRequestHandler<GetAppointmentVoucherQuery, VoucherFileDto?>
{
    public async Task<VoucherFileDto?> Handle(GetAppointmentVoucherQuery q, CancellationToken ct)
    {
        if (q.PatientId.HasValue)
        {
            var owns = await db.Appointments
                .AnyAsync(a => a.Id == q.AppointmentId && a.PatientId == q.PatientId.Value, ct);
            if (!owns) return null;
        }

        var voucher = await db.AppointmentVouchers
            .AsNoTracking()
            .FirstOrDefaultAsync(v => v.AppointmentId == q.AppointmentId, ct);

        return voucher is null ? null : new VoucherFileDto(voucher.FileName, voucher.ContentType, voucher.Data);
    }
}
