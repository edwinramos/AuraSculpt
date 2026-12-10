using AuraSculpt.Domain.Appointments;
using Xunit;

namespace AuraSculpt.Domain.Tests;

public sealed class AppointmentTests
{
    private static Appointment CreateAppointment(decimal total, int depositPercentage = 50) =>
        Appointment.Create(
            "CITA-001",
            Guid.NewGuid(),
            Guid.NewGuid(),
            new DateTimeOffset(2026, 12, 15, 12, 0, 0, TimeSpan.Zero),
            "Cabina 1",
            total,
            "Banco Test",
            "REF-001",
            "https://example.com/vouchers/abono.pdf",
            depositPercentage: depositPercentage);

    [Fact]
    public void Create_50Percent_SplitsDepositAndBalance()
    {
        var appointment = CreateAppointment(10000m);

        Assert.Equal(AppointmentStatus.DepositUnderReview, appointment.Status);
        Assert.Equal(5000m, appointment.DepositAmountDop);
        Assert.Equal(5000m, appointment.BalanceAmountDop);
        Assert.False(appointment.IsDepositVerified);
        Assert.False(appointment.IsBalancePaid);
        Assert.Equal("Cabina 1", appointment.CabinName);
    }

    [Fact]
    public void VerifyDeposit_With100Percent_MarksBalancePaidAndConfirms()
    {
        var appointment = CreateAppointment(10000m, depositPercentage: 100);

        appointment.VerifyDeposit("Banco Test", "REF-001");

        Assert.True(appointment.IsDepositVerified);
        Assert.True(appointment.IsBalancePaid);
        Assert.Equal(AppointmentStatus.Confirmed, appointment.Status);
        Assert.Equal(PaymentMethod.BankTransfer, appointment.BalancePaymentMethod);
    }

    [Fact]
    public void CompleteAndSettleBalance_SetsCompletedAndStoresSupplies()
    {
        var appointment = CreateAppointment(10000m);
        appointment.VerifyDeposit();

        var usage = AppointmentSupplyUsage.Create(
            Guid.NewGuid(), "Insumo Test", "LOT-1", 2m, 10m);
        appointment.CompleteAndSettleBalance(PaymentMethod.Cash, new[] { usage });

        Assert.Equal(AppointmentStatus.Completed, appointment.Status);
        Assert.True(appointment.IsBalancePaid);
        Assert.Equal(PaymentMethod.Cash, appointment.BalancePaymentMethod);
        Assert.Single(appointment.SuppliesUsed);
        Assert.Equal(2m, appointment.SuppliesUsed.Single().QuantityUsed);
    }
}