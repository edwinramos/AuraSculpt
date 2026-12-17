using AuraSculpt.Application.Appointments;
using AuraSculpt.Application.BankAccounts;
using AuraSculpt.Application.Cabins;
using AuraSculpt.Application.Finance;
using AuraSculpt.Application.Inventory;
using AuraSculpt.Application.Purchases;
using AuraSculpt.Application.Settings;
using AuraSculpt.Application.Treatments;
using AuraSculpt.Application.Vouchers;
using AuraSculpt.Domain.Appointments;
using AuraSculpt.Domain.Purchases;
using MediatR;

namespace AuraSculpt.Api.Endpoints;

public static class ClinicEndpoints
{
    public sealed record ToggleActiveRequest(bool IsActive);
    public sealed record VerifyDepositRequest(string? DepositBankName = null, string? DepositReference = null);
    public sealed record RescheduleAppointmentRequest(DateTimeOffset ScheduledAt, string? CabinName = null);
    public sealed record AssignCabinRequest(string CabinName);
    public sealed record SaveCabinRequest(string Name, string? Description);
    public sealed record UpdatePreOpLabsRequest(
        IReadOnlyList<string> RequiredPreOpLabs,
        bool? ApproveNow = null);
    public sealed record CompleteAppointmentRequest(
        PaymentMethod BalancePaymentMethod,
        IReadOnlyList<SupplyConsumptionInput> SuppliesConsumed);

    public static IEndpointRouteBuilder MapBankAccountEndpoints(this IEndpointRouteBuilder routes)
    {
        var group = routes.MapGroup("/bank-accounts").WithTags("BankAccounts");

        group.MapGet("/", async (bool? onlyActive, ISender sender, CancellationToken ct) =>
            Results.Ok(await sender.Send(new ListBankAccountsQuery(onlyActive ?? true), ct)));

        group.MapPost("/", async (CreateBankAccountCommand cmd, ISender sender, CancellationToken ct) =>
        {
            var created = await sender.Send(cmd, ct);
            return Results.Created($"/api/bank-accounts/{created.Id}", created);
        });

        group.MapPatch("/{id:guid}/active", async (Guid id, ToggleActiveRequest req, ISender sender, CancellationToken ct) =>
        {
            var updated = await sender.Send(new ToggleBankAccountCommand(id, req.IsActive), ct);
            return updated is null ? Results.NotFound() : Results.Ok(updated);
        });

        return routes;
    }

    public static IEndpointRouteBuilder MapAppointmentEndpoints(this IEndpointRouteBuilder routes)
    {
        var group = routes.MapGroup("/appointments").WithTags("Appointments");

        group.MapGet("/", async (DateOnly? date, AppointmentStatus? status, ISender sender, CancellationToken ct) =>
            Results.Ok(await sender.Send(new ListAppointmentsQuery(date, status), ct)));

        group.MapPost("/", async (BookAppointmentCommand cmd, ISender sender, CancellationToken ct) =>
        {
            var booked = await sender.Send(cmd, ct);
            return Results.Created($"/api/appointments/{booked.Id}", booked);
        });

        group.MapPost("/{id:guid}/verify-deposit", async (Guid id, HttpRequest httpReq, ISender sender, CancellationToken ct) =>
        {
            VerifyDepositRequest? req = null;
            if (httpReq.ContentLength is > 0)
            {
                req = await httpReq.ReadFromJsonAsync<VerifyDepositRequest>(ct);
            }
            var verified = await sender.Send(
                new VerifyAppointmentDepositCommand(id, req?.DepositBankName, req?.DepositReference), ct);
            return verified is null ? Results.NotFound() : Results.Ok(verified);
        });

        group.MapPut("/{id:guid}/reschedule", async (Guid id, RescheduleAppointmentRequest req, ISender sender, CancellationToken ct) =>
        {
            var updated = await sender.Send(
                new RescheduleAppointmentCommand(id, req.ScheduledAt, req.CabinName), ct);
            return updated is null ? Results.NotFound() : Results.Ok(updated);
        });

        group.MapPut("/{id:guid}/cabin", async (Guid id, AssignCabinRequest req, ISender sender, CancellationToken ct) =>
        {
            var updated = await sender.Send(new AssignAppointmentCabinCommand(id, req.CabinName), ct);
            return updated is null ? Results.NotFound() : Results.Ok(updated);
        });

        group.MapPost("/{id:guid}/start-anesthesia", async (Guid id, ISender sender, CancellationToken ct) =>
        {
            var started = await sender.Send(new StartTopicalAnesthesiaCommand(id), ct);
            return started is null ? Results.NotFound() : Results.Ok(started);
        });

        group.MapPost("/{id:guid}/approve-labs", async (Guid id, ISender sender, CancellationToken ct) =>
        {
            var approved = await sender.Send(new ApprovePreOpLabsCommand(id), ct);
            return approved is null ? Results.NotFound() : Results.Ok(approved);
        });

        group.MapPut("/{id:guid}/preop-labs", async (Guid id, UpdatePreOpLabsRequest req, ISender sender, CancellationToken ct) =>
        {
            var updated = await sender.Send(
                new UpdateAppointmentPreOpLabsCommand(id, req.RequiredPreOpLabs, req.ApproveNow), ct);
            return updated is null ? Results.NotFound() : Results.Ok(updated);
        });

        group.MapPost("/{id:guid}/complete", async (Guid id, CompleteAppointmentRequest req, ISender sender, CancellationToken ct) =>
        {
            var completed = await sender.Send(
                new CompleteAppointmentCommand(id, req.BalancePaymentMethod, req.SuppliesConsumed), ct);
            return completed is null ? Results.NotFound() : Results.Ok(completed);
        });

        // Imagen del comprobante subida desde el portal del paciente.
        group.MapGet("/{id:guid}/voucher", async (Guid id, ISender sender, CancellationToken ct) =>
        {
            var file = await sender.Send(new GetAppointmentVoucherQuery(id), ct);
            return file is null
                ? Results.NotFound()
                : Results.File(file.Data, file.ContentType, file.FileName);
        });

        routes.MapGet("/patients", async (ISender sender, CancellationToken ct) =>
            Results.Ok(await sender.Send(new AuraSculpt.Application.Patients.ListPatientsQuery(), ct)))
            .WithTags("Patients");

        routes.MapPost("/patients", async (AuraSculpt.Application.Patients.UpsertPatientCommand cmd, ISender sender, CancellationToken ct) =>
        {
            var saved = await sender.Send(cmd, ct);
            return Results.Ok(saved);
        }).WithTags("Patients");

        return routes;
    }

    public static IEndpointRouteBuilder MapInventoryEndpoints(this IEndpointRouteBuilder routes)
    {
        var group = routes.MapGroup("/inventory").WithTags("Inventory");

        group.MapGet("/supplies", async (ISender sender, CancellationToken ct) =>
            Results.Ok(await sender.Send(new ListMedicalSuppliesQuery(), ct)));

        group.MapPost("/supplies", async (CreateMedicalSupplyCommand cmd, ISender sender, CancellationToken ct) =>
        {
            var created = await sender.Send(cmd, ct);
            return Results.Created($"/api/inventory/supplies/{created.Id}", created);
        });

        return routes;
    }

    public static IEndpointRouteBuilder MapPurchaseEndpoints(this IEndpointRouteBuilder routes)
    {
        var group = routes.MapGroup("/purchases").WithTags("Purchases");

        group.MapGet("/", async (PurchasePaymentStatus? status, ISender sender, CancellationToken ct) =>
            Results.Ok(await sender.Send(new ListSupplierPurchasesQuery(status), ct)));

        group.MapPost("/", async (RegisterSupplierPurchaseCommand cmd, ISender sender, CancellationToken ct) =>
        {
            var created = await sender.Send(cmd, ct);
            return Results.Created($"/api/purchases/{created.Id}", created);
        });

        group.MapPut("/{id:guid}", async (Guid id, RegisterSupplierPurchaseCommand cmd, ISender sender, CancellationToken ct) =>
        {
            var updated = await sender.Send(new UpdateSupplierPurchaseCommand(
                id, cmd.SupplierName, cmd.InvoiceNumber, cmd.PurchaseDate,
                cmd.PaymentTerm, cmd.DueDate, cmd.Currency, cmd.ApplyItbis,
                cmd.InvoicePhotoUrl, cmd.Items), ct);
            return updated is null ? Results.NotFound() : Results.Ok(updated);
        });

        group.MapPost("/{id:guid}/mark-paid", async (Guid id, ISender sender, CancellationToken ct) =>
        {
            var paid = await sender.Send(new MarkPurchasePaidCommand(id), ct);
            return paid is null ? Results.NotFound() : Results.Ok(paid);
        });

        // OCR endpoint for invoice auto-fill
        group.MapPost("/ocr", async (HttpRequest req, ISender sender, CancellationToken ct) =>
        {
            if (!req.HasFormContentType)
                return Results.BadRequest(new { message = "Se requiere multipart/form-data con archivo 'file'" });

            var form = await req.ReadFormAsync(ct);
            var file = form.Files["file"];
            if (file is null || file.Length == 0)
                return Results.BadRequest(new { message = "Archivo requerido (campo 'file')" });

            // Validate file type
            var allowedTypes = new[] { "image/jpeg", "image/png", "image/webp", "application/pdf" };
            if (!allowedTypes.Contains(file.ContentType))
                return Results.BadRequest(new { message = "Tipo de archivo no permitido. Use JPG, PNG, WebP o PDF." });

            // Validate size (max 10MB)
            if (file.Length > 10 * 1024 * 1024)
                return Results.BadRequest(new { message = "Archivo demasiado grande (máx 10 MB)" });

            var result = await sender.Send(new ProcessInvoiceOcrCommand(file), ct);
            return Results.Ok(result);
        })
        .DisableAntiforgery()
        .WithSummary("Procesa una factura escaneada/foto y extrae datos para auto-llenado")
        .Produces<InvoiceOcrResult>()
        .Produces(StatusCodes.Status400BadRequest);

        return routes;
    }

    public static IEndpointRouteBuilder MapFinanceEndpoints(this IEndpointRouteBuilder routes)
    {
        var group = routes.MapGroup("/finance").WithTags("Finance");

        group.MapGet("/daily-ledger", async (DateOnly? date, ISender sender, CancellationToken ct) =>
            Results.Ok(await sender.Send(new GetDailyFinancialLedgerQuery(date), ct)));

        return routes;
    }

    public static IEndpointRouteBuilder MapCabinEndpoints(this IEndpointRouteBuilder routes)
    {
        var group = routes.MapGroup("/cabins").WithTags("Cabins");

        group.MapGet("/", async (bool? onlyActive, ISender sender, CancellationToken ct) =>
            Results.Ok(await sender.Send(new ListCabinsQuery(onlyActive ?? false), ct)));

        group.MapPost("/", async (SaveCabinRequest r, ISender sender, CancellationToken ct) =>
        {
            var created = await sender.Send(new CreateCabinCommand(r.Name, r.Description), ct);
            return Results.Created($"/api/cabins/{created.Id}", created);
        });

        group.MapPut("/{id:guid}", async (Guid id, SaveCabinRequest r, ISender sender, CancellationToken ct) =>
        {
            var updated = await sender.Send(new UpdateCabinCommand(id, r.Name, r.Description), ct);
            return updated is null ? Results.NotFound() : Results.Ok(updated);
        });

        group.MapPatch("/{id:guid}/active", async (Guid id, ToggleActiveRequest r, ISender sender, CancellationToken ct) =>
        {
            var updated = await sender.Send(new ToggleCabinActiveCommand(id, r.IsActive), ct);
            return updated is null ? Results.NotFound() : Results.Ok(updated);
        });

        group.MapDelete("/{id:guid}", async (Guid id, ISender sender, CancellationToken ct) =>
        {
            var res = await sender.Send(new DeleteCabinCommand(id), ct);
            return res is null ? Results.NotFound() : Results.Ok(res);
        });

        return routes;
    }

    public static IEndpointRouteBuilder MapClinicSettingsEndpoints(this IEndpointRouteBuilder routes)
    {
        var group = routes.MapGroup("/clinic-settings").WithTags("ClinicSettings");

        group.MapGet("/", async (ISender sender, CancellationToken ct) =>
            Results.Ok(await sender.Send(new GetClinicSettingsQuery(), ct)))
            .AllowAnonymous();

        group.MapPut("/", async (UpdateClinicSettingsCommand cmd, ISender sender, CancellationToken ct) =>
            Results.Ok(await sender.Send(cmd, ct)))
            .RequireAuthorization("ClinicAdmin");

        return routes;
    }
}
