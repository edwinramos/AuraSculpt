using System.Net;
using System.Net.Http.Json;
using AuraSculpt.Api.Tests.Infrastructure;
using AuraSculpt.Application.Inventory;
using AuraSculpt.Application.Purchases;
using AuraSculpt.Domain.Inventory;
using AuraSculpt.Domain.Purchases;
using AuraSculpt.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace AuraSculpt.Api.Tests;

[Collection("ApiTests")]
public sealed class PurchaseTests : ApiTestBase
{
    public PurchaseTests(DatabaseFixture db) : base(db) { }

    [Fact]
    public async Task Purchase_AddsStock_MarkPaid_And_IsImmutable()
    {
        await SeedAdminAsync();
        var token = await LoginAsync(TestConfig.AdminDocument, TestConfig.AdminPassword);
        Client.DefaultRequestHeaders.Authorization = new("Bearer", token);

        var supplyId = await CreateSupplyWithStockZeroAsync();

        var create = await Client.PostAsJsonAsync("/api/purchases", new
        {
            supplierName = "Proveedor Test",
            invoiceNumber = "INV-001",
            purchaseDate = "2026-12-15",
            paymentTerm = "Credit30Days",
            dueDate = (DateOnly?)null,
            currency = "DOP",
            applyItbis = true,
            invoicePhotoUrl = (string?)null,
            items = new[]
            {
                new
                {
                    medicalSupplyId = supplyId,
                    lotNumber = "LOT-NEW",
                    expiryDate = "2027-12-31",
                    quantity = 4,
                    unitCost = 10m
                }
            }
        });
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);

        var purchase = await ReadAsync<SupplierPurchaseDto>(create);
        Assert.Equal(PurchasePaymentStatus.Pending, purchase.PaymentStatus);
        Assert.Equal(40m, purchase.Subtotal);
        Assert.Equal(7.20m, purchase.TaxItbis);
        Assert.Equal(47.20m, purchase.Total);
        Assert.Equal(4m, purchase.Items.Single().Quantity);

        var supplies = await ReadAsync<List<MedicalSupplyDto>>(await Client.GetAsync("/api/inventory/supplies"));
        Assert.Equal(4m, supplies.Single(s => s.Id == supplyId).StockQuantity);

        var paid = await Client.PostAsync($"/api/purchases/{purchase.Id}/mark-paid", null);
        Assert.Equal(HttpStatusCode.OK, paid.StatusCode);
        var paidDto = await ReadAsync<SupplierPurchaseDto>(paid);
        Assert.Equal(PurchasePaymentStatus.Paid, paidDto.PaymentStatus);
        Assert.NotNull(paidDto.PaidAt);

        var again = await Client.PostAsync($"/api/purchases/{purchase.Id}/mark-paid", null);
        Assert.Equal(HttpStatusCode.BadRequest, again.StatusCode);
    }

    private async Task<Guid> CreateSupplyWithStockZeroAsync()
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var supply = MedicalSupply.Create(
            "TEST02",
            "Insumo Compra",
            SupplyCategory.HyaluronicAcid,
            "vial",
            "Refrigerador B",
            null,
            "LOT-0",
            new DateOnly(2027, 12, 31),
            0,
            1,
            10m,
            20m);

        db.MedicalSupplies.Add(supply);
        await db.SaveChangesAsync();
        return supply.Id;
    }
}