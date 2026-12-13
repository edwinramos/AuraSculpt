using AuraSculpt.Application.Abstractions;
using AuraSculpt.Application.Invoicing;
using AuraSculpt.Domain.Invoicing;
using FluentValidation;
using MediatR;
using Microsoft.AspNetCore.Mvc;

namespace AuraSculpt.Api.Endpoints;

public static class InvoicingEndpoints
{
    public static IEndpointRouteBuilder MapInvoicingEndpoints(this IEndpointRouteBuilder routes)
    {
        var group = routes.MapGroup("/invoicing").WithTags("Invoicing").RequireAuthorization("ClinicAccounting");

        // DGII Config
        group.MapGet("/config", async (IDgiiConfigService service, CancellationToken ct) =>
        {
            var config = await service.GetConfigAsync(ct);
            return config is null ? Results.NotFound() : Results.Ok(config);
        });

        group.MapPost("/config", async (
            CreateDgiiConfigRequest request,
            IDgiiConfigService service,
            CancellationToken ct) =>
        {
            var config = await service.CreateOrUpdateConfigAsync(request, ct);
            return Results.Ok(config);
        });

        group.MapPost("/config/active", async (
            [FromBody] bool active,
            IDgiiConfigService service,
            CancellationToken ct) =>
        {
            await service.SetConfigActiveAsync(active, ct);
            return Results.Ok();
        });

        // NCF Sequences
        group.MapGet("/sequences", async (INcfSequenceService service, CancellationToken ct) =>
        {
            var sequences = await service.GetSequencesAsync(ct);
            return Results.Ok(sequences);
        });

        group.MapPost("/sequences", async (
            CreateNcfSequenceRequest request,
            INcfSequenceService service,
            CancellationToken ct) =>
        {
            var sequence = await service.CreateSequenceAsync(request, ct);
            return Results.Created($"/api/invoicing/sequences/{sequence.Id}", sequence);
        });

        group.MapPost("/sequences/{sequenceId:guid}/active", async (
            Guid sequenceId,
            [FromBody] bool active,
            INcfSequenceService service,
            CancellationToken ct) =>
        {
            await service.SetSequenceActiveAsync(sequenceId, active, ct);
            return Results.Ok();
        });

        group.MapPost("/sequences/next/{type:int}", async (
            int type,
            INcfSequenceService service,
            CancellationToken ct) =>
        {
            var ncf = await service.GetNextNcfAsync((NcfType)type, ct);
            return Results.Ok(new { ncf });
        });

        // DGII Submissions
        group.MapGet("/submissions", async (
            Guid? appointmentId,
            int? status,
            IDgiiSubmissionService service,
            CancellationToken ct) =>
        {
            var submissions = await service.GetSubmissionsAsync(
                appointmentId,
                status.HasValue ? (DgiiStatus)status.Value : null,
                ct);
            return Results.Ok(submissions);
        });

        group.MapGet("/submissions/appointment/{appointmentId:guid}", async (
            Guid appointmentId,
            IDgiiSubmissionService service,
            CancellationToken ct) =>
        {
            var submission = await service.GetByAppointmentIdAsync(appointmentId, ct);
            return submission is null ? Results.NotFound() : Results.Ok(submission);
        });

        group.MapPost("/generate", async (
            GenerateInvoiceRequest request,
            IDgiiSubmissionService service,
            CancellationToken ct) =>
        {
            try
            {
                var result = await service.GenerateInvoiceAsync(request, ct);
                return Results.Created($"/api/invoicing/submissions/{result.SubmissionId}", result);
            }
            catch (InvalidOperationException ex) when (ex.Message.StartsWith("Ya existe e-CF"))
            {
                return Results.Conflict(new { message = "Esta cita ya tiene un e-CF emitido." });
            }
        });

        group.MapPost("/dispatch", async (
            IDgiiSubmissionService service,
            CancellationToken ct) =>
        {
            await service.DispatchPendingAsync(ct);
            return Results.Ok(new { message = "Despacho completado" });
        });

        return routes;
    }
}
