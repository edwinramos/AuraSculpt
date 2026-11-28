using AuraSculpt.Application.Abstractions;
using AuraSculpt.Domain.BankAccounts;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AuraSculpt.Application.BankAccounts;

public sealed record BankAccountDto(
    Guid Id,
    string BankName,
    string AccountNumber,
    string AccountType,
    string HolderName,
    string HolderDocument,
    CurrencyCode Currency,
    bool IsActive)
{
    public static BankAccountDto From(BankAccount b) => new(
        b.Id, b.BankName, b.AccountNumber, b.AccountType,
        b.HolderName, b.HolderDocument, b.Currency, b.IsActive);
}

public sealed record ListBankAccountsQuery(bool OnlyActive = true) : IRequest<IReadOnlyList<BankAccountDto>>;

public sealed class ListBankAccountsHandler(IAppDbContext db)
    : IRequestHandler<ListBankAccountsQuery, IReadOnlyList<BankAccountDto>>
{
    public async Task<IReadOnlyList<BankAccountDto>> Handle(ListBankAccountsQuery q, CancellationToken ct)
    {
        var query = db.BankAccounts.AsNoTracking();
        if (q.OnlyActive) query = query.Where(b => b.IsActive);
        var items = await query.OrderBy(b => b.BankName).ToListAsync(ct);
        return items.Select(BankAccountDto.From).ToList();
    }
}

public sealed record CreateBankAccountCommand(
    string BankName,
    string AccountNumber,
    string AccountType,
    string HolderName,
    string HolderDocument,
    CurrencyCode Currency) : IRequest<BankAccountDto>;

public sealed class CreateBankAccountValidator : AbstractValidator<CreateBankAccountCommand>
{
    public CreateBankAccountValidator()
    {
        RuleFor(x => x.BankName).NotEmpty().MaximumLength(100);
        RuleFor(x => x.AccountNumber).NotEmpty().MaximumLength(50);
        RuleFor(x => x.AccountType).NotEmpty().MaximumLength(40);
        RuleFor(x => x.HolderName).NotEmpty().MaximumLength(120);
        RuleFor(x => x.HolderDocument).NotEmpty().MaximumLength(30);
        RuleFor(x => x.Currency).IsInEnum();
    }
}

public sealed class CreateBankAccountHandler(IAppDbContext db)
    : IRequestHandler<CreateBankAccountCommand, BankAccountDto>
{
    public async Task<BankAccountDto> Handle(CreateBankAccountCommand c, CancellationToken ct)
    {
        var account = BankAccount.Create(
            c.BankName, c.AccountNumber, c.AccountType,
            c.HolderName, c.HolderDocument, c.Currency);
        db.BankAccounts.Add(account);
        await db.SaveChangesAsync(ct);
        return BankAccountDto.From(account);
    }
}

public sealed record ToggleBankAccountCommand(Guid Id, bool IsActive) : IRequest<BankAccountDto?>;

public sealed class ToggleBankAccountHandler(IAppDbContext db)
    : IRequestHandler<ToggleBankAccountCommand, BankAccountDto?>
{
    public async Task<BankAccountDto?> Handle(ToggleBankAccountCommand c, CancellationToken ct)
    {
        var acc = await db.BankAccounts.FirstOrDefaultAsync(x => x.Id == c.Id, ct);
        if (acc is null) return null;
        acc.SetActive(c.IsActive);
        await db.SaveChangesAsync(ct);
        return BankAccountDto.From(acc);
    }
}
