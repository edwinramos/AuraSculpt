using System.Drawing;
using System.Drawing.Imaging;
using QRCoder;
using AuraSculpt.Application.Abstractions;
using Microsoft.Extensions.Logging;

namespace AuraSculpt.Application.Invoicing;

public sealed class InvoicePdfGenerator : IInvoicePdfGenerator
{
    private readonly ILogger<InvoicePdfGenerator> _logger;

    public InvoicePdfGenerator(ILogger<InvoicePdfGenerator> logger)
    {
        _logger = logger;
    }

    public async Task<string> GeneratePdfAsync(
        string xmlSigned,
        string ncf,
        string trackId,
        string rncEmisor,
        CancellationToken ct = default)
    {
        _logger.LogInformation("Generando PDF para e-CF {Ncf}", ncf);

        // En producción: usar QuestPDF, PdfSharp, o HTML->PDF (Puppeteer/Playwright)
        // Aquí generamos un PDF simple como base64 para mock/dev
        
        var pdfContent = BuildPdfContent(ncf, trackId, rncEmisor, xmlSigned);
        var pdfBytes = await GenerateSimplePdfAsync(pdfContent, ncf, trackId, rncEmisor, ct);
        
        return Convert.ToBase64String(pdfBytes);
    }

    private string BuildPdfContent(string ncf, string trackId, string rncEmisor, string xmlSigned)
    {
        return $"""
            e-CF REPRESENTACIÓN GRÁFICA
            ============================
            
            NCF: {ncf}
            Track ID: {trackId}
            RNC Emisor: {rncEmisor}
            Fecha: {DateTimeOffset.UtcNow:yyyy-MM-dd HH:mm:ss}
            
            Este documento es una representación gráfica del e-CF firmado digitalmente
            y enviado a la DGII. El original electrónico (XML firmado) tiene validez legal.
            
            Código QR para verificación en portal DGII:
            https://ecf.dgii.gov.do/consulta?trackId={trackId}&rncEmisor={rncEmisor}&ncf={ncf}
            
            XML Firmado (truncado):
            {xmlSigned[..Math.Min(500, xmlSigned.Length)]}...
            """;
    }

    private async Task<byte[]> GenerateSimplePdfAsync(
        string content,
        string ncf,
        string trackId,
        string rncEmisor,
        CancellationToken ct)
    {
        // Generar QR code
        var qrUrl = $"https://ecf.dgii.gov.do/consulta?trackId={trackId}&rncEmisor={rncEmisor}&ncf={ncf}";
        using var qrGenerator = new QRCodeGenerator();
        using var qrCodeData = qrGenerator.CreateQrCode(qrUrl, QRCodeGenerator.ECCLevel.Q);
        using var qrCode = new PngByteQRCode(qrCodeData);
        var qrBytes = qrCode.GetGraphic(20);

        // Crear PDF simple usando texto plano (en producción usar QuestPDF)
        var pdfText = $""" 
            %PDF-1.4
            1 0 obj
            << /Type /Catalog /Pages 2 0 R >>
            endobj
            2 0 obj
            << /Type /Pages /Kids [3 0 R] /Count 1 >>
            endobj
            3 0 obj
            << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>
            endobj
            4 0 obj
            << /Length 5 0 R >>
            stream
            BT
            /F1 12 Tf
            50 720 Td
            (e-CF Representación Gráfica) Tj
            0 -20 Td
            (NCF: {ncf}) Tj
            0 -20 Td
            (Track ID: {trackId}) Tj
            0 -20 Td
            (RNC Emisor: {rncEmisor}) Tj
            0 -20 Td
            (Fecha: {DateTimeOffset.UtcNow:yyyy-MM-dd HH:mm:ss}) Tj
            0 -30 Td
            (Este documento es una representación gráfica del e-CF) Tj
            0 -20 Td
            (enviado a la DGII. El XML firmado tiene validez legal.) Tj
            ET
            endstream
            endobj
            5 0 obj
            100
            endobj
            xref
            0 6
            0000000000 65535 f
            0000000010 00000 n
            0000000060 00000 n
            0000000115 00000 n
            0000000210 00000 n
            0000000350 00000 n
            trailer
            << /Size 6 /Root 1 0 R >>
            startxref
            450
            %%EOF
            """;

        // Retornar bytes del PDF simple (en producción usar librería real)
        await Task.CompletedTask;
        return System.Text.Encoding.UTF8.GetBytes(pdfText);
    }
}
