using AuraSculpt.Application.Abstractions;
using MediatR;
using Microsoft.AspNetCore.Http;

namespace AuraSculpt.Application.Purchases;

public sealed record InvoiceOcrResult(
    string? SupplierName,
    string? InvoiceNumber,
    DateOnly? PurchaseDate,
    string? Currency,
    decimal? Subtotal,
    decimal? TaxItbis,
    decimal? Total,
    List<InvoiceOcrLine> Lines);

public sealed record InvoiceOcrLine(
    string? SupplyName,
    string? LotNumber,
    DateOnly? ExpiryDate,
    decimal? Quantity,
    decimal? UnitCost);

public sealed record ProcessInvoiceOcrCommand(IFormFile File) : IRequest<InvoiceOcrResult>;

public sealed class ProcessInvoiceOcrHandler : IRequestHandler<ProcessInvoiceOcrCommand, InvoiceOcrResult>
{
    public Task<InvoiceOcrResult> Handle(ProcessInvoiceOcrCommand request, CancellationToken ct)
    {
        // TODO: Replace with real OCR (Tesseract, Azure Form Recognizer, Google Vision, etc.)
        // For now, return mock data that simulates a typical invoice from known suppliers
        
        var fileName = request.File.FileName.ToLowerInvariant();
        var mock = GetMockOcrResult(fileName);
        
        return Task.FromResult(mock);
    }
    
    private InvoiceOcrResult GetMockOcrResult(string fileName)
    {
        // Simulate different results based on filename keywords
        if (fileName.Contains("allergan") || fileName.Contains("allrgan"))
        {
            return new InvoiceOcrResult(
                SupplierName: "Allergan Aesthetics (Distribuidor RD)",
                InvoiceNumber: "B0100004521",
                PurchaseDate: DateOnly.FromDateTime(DateTime.Now.AddDays(-1)),
                Currency: "USD",
                Subtotal: 3250m,
                TaxItbis: 585m,
                Total: 3835m,
                Lines: new List<InvoiceOcrLine>
                {
                    new("Juvederm Voluma XC (1.0 ml)", "JV-9120", DateOnly.FromDateTime(DateTime.Now.AddMonths(18)), 10m, 145m),
                    new("Botox Allergan (100 UI)", "BTX-5107", DateOnly.FromDateTime(DateTime.Now.AddMonths(12)), 6m, 310m),
                    new("Radiesse (+) Lidocaine (1.5 ml)", "RAD-2231", DateOnly.FromDateTime(DateTime.Now.AddMonths(9)), 4m, 215m),
                    new("Microcánula SoftFil 22G / 70mm", "SF-0771", DateOnly.FromDateTime(DateTime.Now.AddMonths(36)), 5m, 38m),
                });
        }
        
        if (fileName.Contains("merz"))
        {
            return new InvoiceOcrResult(
                SupplierName: "Merz Aesthetics RD",
                InvoiceNumber: "B0100003910",
                PurchaseDate: DateOnly.FromDateTime(DateTime.Now.AddDays(-5)),
                Currency: "USD",
                Subtotal: 1940m,
                TaxItbis: 349.2m,
                Total: 2289.2m,
                Lines: new List<InvoiceOcrLine>
                {
                    new("Radiesse (+) Lidocaine (1.5 ml)", "RAD-1092", DateOnly.FromDateTime(DateTime.Now.AddMonths(6)), 6m, 215m),
                    new("Juvederm Ultra Plus (1.0 ml)", "JU-9011", DateOnly.FromDateTime(DateTime.Now.AddMonths(8)), 5m, 130m),
                });
        }
        
        if (fileName.Contains("galderma"))
        {
            return new InvoiceOcrResult(
                SupplierName: "Galderma Dominicana",
                InvoiceNumber: "B0100005555",
                PurchaseDate: DateOnly.FromDateTime(DateTime.Now.AddDays(-2)),
                Currency: "USD",
                Subtotal: 1200m,
                TaxItbis: 216m,
                Total: 1416m,
                Lines: new List<InvoiceOcrLine>
                {
                    new("Restylane Lyft (1.0 ml)", "RL-1122", DateOnly.FromDateTime(DateTime.Now.AddMonths(14)), 8m, 150m),
                });
        }
        
        // Default mock
        return new InvoiceOcrResult(
            SupplierName: "Proveedor Detectado",
            InvoiceNumber: "AUTO-" + DateTime.Now.ToString("yyyyMMddHHmm"),
            PurchaseDate: DateOnly.FromDateTime(DateTime.Now),
            Currency: "USD",
            Subtotal: 0m,
            TaxItbis: 0m,
            Total: 0m,
            Lines: new List<InvoiceOcrLine>());
    }
}
