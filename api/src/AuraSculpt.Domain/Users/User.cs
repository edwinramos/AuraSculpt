using AuraSculpt.Domain.Common;

namespace AuraSculpt.Domain.Users;

public enum UserRole
{
    Admin,
    Medico,
    Recepcionista,
    Contador
}

public class User : Entity
{
    public string DocumentId { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string? Email { get; set; }
    public string PasswordHash { get; set; } = string.Empty;
    public UserRole Role { get; set; } = UserRole.Admin;
    public bool IsActive { get; set; } = true;
}
