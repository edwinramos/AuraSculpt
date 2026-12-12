using AuraSculpt.Api.Infrastructure;
using AuraSculpt.Application.PatientPortal;
using AuraSculpt.Application.Vouchers;
using FluentValidation;
using MediatR;
using System.Globalization;

namespace AuraSculpt.Api.Endpoints;

/// <summary>
/// Portal del paciente. Todas las consultas se filtran por el PatientId del token,
/// nunca por un id enviado por el cliente (aislamiento entre pacientes).
/// </summary>
public static class PatientPortalEndpoints
{
    public sealed record LoginOtpRequest(string Phone, string Email);
    public sealed record RegisterOtpRequest(
        string FullName,
        string Phone,
        string? DocumentId,
        string Email,
        bool AcceptedPrivacyLaw17213,
        bool AllowsSocialMediaPhotos,
        Guid TreatmentId,
        DateTimeOffset ScheduledAt,
        string? DepositBankName,
        bool HasVoucher = false);
    public sealed record VerifyOtpRequest(string Phone, string Email, string Code);

    private static async Task<VoucherUpload?> ReadVoucher(IFormFile? file, CancellationToken ct)
    {
        if (file is null || file.Length == 0) return null;
        using var buffer = new MemoryStream();
        await file.CopyToAsync(buffer, ct);
        return new VoucherUpload(file.FileName, file.ContentType, buffer.ToArray());
    }

    public static IEndpointRouteBuilder MapPatientPortalEndpoints(this IEndpointRouteBuilder routes)
    {
        var group = routes.MapGroup("/patient-portal").WithTags("PatientPortal");

        // Acceso por correo: se solicita un código y solo se emite sesión tras verificarlo.
        group.MapPost("/auth/login/otp/request", async (
            LoginOtpRequest req, ISender sender, CancellationToken ct) =>
            Results.Ok(await sender.Send(new RequestLoginOtpCommand(req.Phone, req.Email), ct)))
            .AllowAnonymous()
            .DisableAntiforgery();

        group.MapPost("/auth/register/otp/request", async (
            RegisterOtpRequest req, ISender sender, CancellationToken ct) =>
            Results.Ok(await sender.Send(new RequestRegistrationOtpCommand(
                req.FullName,
                req.Phone,
                req.DocumentId,
                req.Email,
                req.AcceptedPrivacyLaw17213,
                req.AllowsSocialMediaPhotos,
                req.TreatmentId,
                req.ScheduledAt,
                req.DepositBankName,
                req.HasVoucher), ct)))
            .AllowAnonymous()
            .DisableAntiforgery();

        group.MapPost("/auth/otp/verify", async (
            VerifyOtpRequest req, ISender sender, CancellationToken ct) =>
            Results.Ok(await sender.Send(new VerifyOtpCommand(req.Phone, req.Email, req.Code), ct)))
            .AllowAnonymous()
            .DisableAntiforgery();

        group.MapPost("/auth/register/verify", async (
            HttpContext ctx, ISender sender, CancellationToken ct) =>
        {
            var form = await ctx.Request.ReadFormAsync(ct);
            if (!Guid.TryParse(form["treatmentId"], out var treatmentId))
                throw new ValidationException("Selecciona un tratamiento válido.");
            if (!DateTimeOffset.TryParse(form["scheduledAt"], CultureInfo.InvariantCulture,
                    DateTimeStyles.RoundtripKind, out var scheduledAt))
                throw new ValidationException("La fecha de la cita no es válida.");

            var acceptedPrivacy = bool.TryParse(form["acceptedPrivacyLaw17213"], out var priv) && priv;
            var allowsPhotos = bool.TryParse(form["allowsSocialMediaPhotos"], out var photos) && photos;
            var documentId = form["documentId"].ToString();
            var depositBankName = form["depositBankName"].ToString();
            var voucher = await ReadVoucher(form.Files.GetFile("voucher"), ct);

            var result = await sender.Send(new VerifyRegistrationOtpCommand(
                form["fullName"].ToString(),
                form["phone"].ToString(),
                string.IsNullOrWhiteSpace(documentId) ? null : documentId,
                form["email"].ToString(),
                acceptedPrivacy,
                allowsPhotos,
                form["code"].ToString(),
                treatmentId,
                scheduledAt,
                string.IsNullOrWhiteSpace(depositBankName) ? null : depositBankName,
                voucher), ct);

            return Results.Created($"/api/patient-portal/appointments/{result.Appointment.Id}", result);
        }).AllowAnonymous().DisableAntiforgery();

        group.MapGet("/me", async (HttpContext ctx, ISender sender, CancellationToken ct) =>
        {
            var result = await sender.Send(new GetPatientProfileQuery(PatientId(ctx)), ct);
            return result is null ? Results.NotFound() : Results.Ok(result);
        }).RequireAuthorization(p => p.AddAuthenticationSchemes(PatientBearerAuthenticationHandler.SchemeName).RequireAuthenticatedUser());

        group.MapGet("/appointments", async (HttpContext ctx, ISender sender, CancellationToken ct) =>
            Results.Ok(await sender.Send(new ListMyAppointmentsQuery(PatientId(ctx)), ct)))
            .RequireAuthorization(p => p.AddAuthenticationSchemes(PatientBearerAuthenticationHandler.SchemeName).RequireAuthenticatedUser());

        group.MapGet("/treatments", async (ISender sender, CancellationToken ct) =>
            Results.Ok(await sender.Send(new ListPortalTreatmentsQuery(), ct)))
            .AllowAnonymous();

        group.MapGet("/availability", async (DateOnly date, ISender sender, CancellationToken ct) =>
            Results.Ok(await sender.Send(new GetAvailableSlotsQuery(date), ct)))
            .AllowAnonymous();

        group.MapGet("/deposit-accounts", async (ISender sender, CancellationToken ct) =>
            Results.Ok(await sender.Send(new ListDepositAccountsQuery(), ct)))
            .AllowAnonymous();

        group.MapPost("/appointments", async (HttpContext ctx, ISender sender, CancellationToken ct) =>
        {
            var form = await ctx.Request.ReadFormAsync(ct);
            if (!Guid.TryParse(form["treatmentId"], out var treatmentId))
                throw new ValidationException("Selecciona un tratamiento válido.");
            if (!DateTimeOffset.TryParse(form["scheduledAt"], CultureInfo.InvariantCulture,
                    DateTimeStyles.RoundtripKind, out var scheduledAt))
                throw new ValidationException("La fecha de la cita no es válida.");

            var bank = form["depositBankName"].ToString();
            var voucher = await ReadVoucher(form.Files.GetFile("voucher"), ct);
            var created = await sender.Send(new BookPortalAppointmentCommand(
                PatientId(ctx), treatmentId, scheduledAt,
                string.IsNullOrWhiteSpace(bank) ? null : bank, voucher), ct);
            return Results.Created($"/api/patient-portal/appointments/{created.Id}", created);
        }).RequireAuthorization(p => p.AddAuthenticationSchemes(PatientBearerAuthenticationHandler.SchemeName).RequireAuthenticatedUser()).DisableAntiforgery();

        group.MapPost("/appointments/{id:guid}/voucher", async (
            HttpContext ctx, Guid id, ISender sender, CancellationToken ct) =>
        {
            var form = await ctx.Request.ReadFormAsync(ct);
            var upload = await ReadVoucher(form.Files.GetFile("file"), ct)
                ?? throw new ValidationException("Selecciona una imagen de comprobante.");
            var updated = await sender.Send(new UploadPatientVoucherCommand(PatientId(ctx), id, upload), ct);
            return Results.Ok(updated);
        }).RequireAuthorization(p => p.AddAuthenticationSchemes(PatientBearerAuthenticationHandler.SchemeName).RequireAuthenticatedUser()).DisableAntiforgery();

        group.MapGet("/appointments/{id:guid}/voucher", async (
            HttpContext ctx, Guid id, ISender sender, CancellationToken ct) =>
        {
            var file = await sender.Send(new GetAppointmentVoucherQuery(id, PatientId(ctx)), ct);
            return file is null
                ? Results.NotFound()
                : Results.File(file.Data, file.ContentType, file.FileName);
        }).RequireAuthorization(p => p.AddAuthenticationSchemes(PatientBearerAuthenticationHandler.SchemeName).RequireAuthenticatedUser());

        return routes;
    }

    private static Guid PatientId(HttpContext ctx) =>
        ctx.Items.TryGetValue(PatientBearerAuthenticationHandler.PatientIdKey, out var value) && value is Guid id
            ? id
            : throw new UnauthorizedAccessException("Sesión de paciente no válida.");
}
