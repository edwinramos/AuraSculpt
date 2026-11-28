using AuraSculpt.Domain.Common;

namespace AuraSculpt.Domain.BankAccounts;

public enum CurrencyCode
{
    DOP = 1,
    USD = 2
}

public sealed class BankAccount : Entity
{
    private BankAccount() { }

    public string BankName { get; private set; } = default!;
    public string AccountNumber { get; private set; } = default!;
    public string AccountType { get; private set; } = default!; // Corriente / Ahorros
    public string HolderName { get; private set; } = default!;
    public string HolderDocument { get; private set; } = default!; // Cédula o RNC
    public CurrencyCode Currency { get; private set; }
    public bool IsActive { get; private set; } = true;

    public static BankAccount Create(
        string bankName, string accountNumber, string accountType,
        string holderName, string holderDocument, CurrencyCode currency)
    {
        var acc = new BankAccount();
        acc.Update(bankName, accountNumber, accountType, holderName, holderDocument, currency);
        return acc;
    }

    public void Update(
        string bankName, string accountNumber, string accountType,
        string holderName, string holderDocument, CurrencyCode currency)
    {
        BankName = bankName.Trim();
        AccountNumber = accountNumber.Trim();
        AccountType = accountType.Trim();
        HolderName = holderName.Trim();
        HolderDocument = holderDocument.Trim();
        Currency = currency;
        Touch();
    }

    public void SetActive(bool isActive)
    {
        IsActive = isActive;
        Touch();
    }
}
