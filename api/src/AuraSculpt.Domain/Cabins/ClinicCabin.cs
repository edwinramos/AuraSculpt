using AuraSculpt.Domain.Common;

namespace AuraSculpt.Domain.Cabins;

public sealed class ClinicCabin : Entity
{
    private ClinicCabin() { }

    public string Name { get; private set; } = default!;
    public string? Description { get; private set; }
    public bool IsActive { get; private set; } = true;

    public static ClinicCabin Create(string name, string? description = null) => new()
    {
        Name = name.Trim(),
        Description = string.IsNullOrWhiteSpace(description) ? null : description.Trim(),
        IsActive = true
    };

    public void Update(string name, string? description)
    {
        Name = name.Trim();
        Description = string.IsNullOrWhiteSpace(description) ? null : description.Trim();
        Touch();
    }

    public void SetActive(bool active)
    {
        IsActive = active;
        Touch();
    }
}
