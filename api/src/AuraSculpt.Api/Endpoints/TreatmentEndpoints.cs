using AuraSculpt.Application.Treatments;
using MediatR;

namespace AuraSculpt.Api.Endpoints;

public static class TreatmentEndpoints
{
    public sealed record CreateTreatmentRequest(
        string Name,
        string? Description,
        string Category,
        int DurationMinutes,
        int AnesthesiaLeadMinutes,
        decimal PriceDop,
        IReadOnlyList<string>? DefaultPreOpLabs = null,
        int DepositPercentage = 50);

    public sealed record ToggleTreatmentActiveRequest(bool IsActive);
    public sealed record CreateCategoryRequest(string Name);

    public static IEndpointRouteBuilder MapTreatmentEndpoints(this IEndpointRouteBuilder routes)
    {
        var group = routes.MapGroup("/treatments").WithTags("Treatments");

        group.MapGet("/", async (bool? onlyActive, ISender sender, CancellationToken ct) =>
            Results.Ok(await sender.Send(new ListTreatmentsQuery(onlyActive ?? true), ct)));

        group.MapPost("/", async (CreateTreatmentRequest r, ISender sender, CancellationToken ct) =>
        {
            var created = await sender.Send(new CreateTreatmentCommand(
                r.Name, r.Description, r.Category,
                r.DurationMinutes, r.AnesthesiaLeadMinutes, r.PriceDop, r.DefaultPreOpLabs, r.DepositPercentage), ct);

            return Results.Created($"/api/treatments/{created.Id}", created);
        });

        group.MapPut("/{id:guid}", async (Guid id, CreateTreatmentRequest r, ISender sender, CancellationToken ct) =>
        {
            var updated = await sender.Send(new UpdateTreatmentCommand(
                id, r.Name, r.Description, r.Category,
                r.DurationMinutes, r.AnesthesiaLeadMinutes, r.PriceDop, r.DefaultPreOpLabs, r.DepositPercentage), ct);
            return updated is null ? Results.NotFound() : Results.Ok(updated);
        });

        group.MapPatch("/{id:guid}/active", async (Guid id, ToggleTreatmentActiveRequest r, ISender sender, CancellationToken ct) =>
        {
            var updated = await sender.Send(new ToggleTreatmentActiveCommand(id, r.IsActive), ct);
            return updated is null ? Results.NotFound() : Results.Ok(updated);
        });

        group.MapDelete("/{id:guid}", async (Guid id, ISender sender, CancellationToken ct) =>
        {
            var res = await sender.Send(new DeleteTreatmentCommand(id), ct);
            return res is null ? Results.NotFound() : Results.Ok(res);
        });

        var catGroup = routes.MapGroup("/treatment-categories").WithTags("TreatmentCategories");

        catGroup.MapGet("/", async (ISender sender, CancellationToken ct) =>
            Results.Ok(await sender.Send(new ListProcedureCategoriesQuery(), ct)));

        catGroup.MapPost("/", async (CreateCategoryRequest r, ISender sender, CancellationToken ct) =>
        {
            var created = await sender.Send(new CreateProcedureCategoryCommand(r.Name), ct);
            return Results.Created($"/api/treatment-categories/{created.Id}", created);
        });

        return routes;
    }
}
