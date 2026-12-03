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
    public sealed record LoginRequest(string Phone);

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

        // acceso público: intercambia un número de teléfono registrado por una sesión firmada
        group.MapPost("/auth/login", async (LoginRequest req, ISender sender, CancellationToken ct) =>
            Results.Ok(await sender.Send(new PatientLoginCommand(req.Phone), ct)))
            .AllowAnonymous();

        // registro del paciente (nuevo o actualización de datos básicos)
        group.MapPost("/auth/register", async (PatientRegistrationRequest req, ISender sender, CancellationToken ct) =>
        {
            var command = new RegisterPatientCommand(
                req.FullName,
                PatientPhone.Normalize(req.Phone),
                req.DocumentId,
                req.Email,
                req.AcceptedPrivacyLaw17213,
                req.AllowsSocialMediaPhotos);
            var session = await sender.Send(command, ct);
            return Results.Ok(session);
        })
        .AllowAnonymous()
        .DisableAntiforgery();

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
