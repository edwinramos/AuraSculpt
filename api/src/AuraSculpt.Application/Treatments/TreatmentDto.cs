using AuraSculpt.Domain.Treatments;

namespace AuraSculpt.Application.Treatments;

public sealed record TreatmentDto(
    Guid Id,
    string Name,
    string? Description,
    string Category,
    int DurationMinutes,
    int AnesthesiaLeadMinutes,
    decimal PriceDop,
    int DepositPercentage,
    bool IsActive,
    IReadOnlyList<string> DefaultPreOpLabs)
{
    public static TreatmentDto From(Treatment t) => new(
        t.Id, t.Name, t.Description, t.Category,
        t.DurationMinutes, t.AnesthesiaLeadMinutes, t.PriceDop,
        t.DepositPercentage, t.IsActive, t.GetDefaultLabsList());
}

public sealed record ProcedureCategoryDto(Guid Id, string Name, bool IsActive)
{
    public static ProcedureCategoryDto From(ProcedureCategory c) => new(c.Id, c.Name, c.IsActive);
}
