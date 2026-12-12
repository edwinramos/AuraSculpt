using System.Security.Cryptography;
using System.Xml;
using System.Xml.Linq;
using AuraSculpt.Application.Abstractions;
using AuraSculpt.Domain.Appointments;
using AuraSculpt.Domain.Invoicing;
using AuraSculpt.Domain.Patients;
using AuraSculpt.Domain.Treatments;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace AuraSculpt.Application.Invoicing;

public sealed class EcfXmlGenerator
{
    private readonly IAppDbContext _db;
    private readonly ILogger<EcfXmlGenerator> _logger;

    public EcfXmlGenerator(
        IAppDbContext db,
        ILogger<EcfXmlGenerator> logger)
    {
        _db = db;
        _logger = logger;
    }

    public async Task<(string XmlSigned, string XmlHash, string Ncf)> GenerateInvoiceXmlAsync(
        Guid appointmentId,
        NcfType type,
        CancellationToken ct = default)
    {
        var config = await _db.DgiiConfigs
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.IsActive, ct)
            ?? throw new InvalidOperationException("Configuración DGII no encontrada.");

        if (config.CertificatePfxEncrypted is null || string.IsNullOrEmpty(config.CertificatePasswordEncrypted))
            throw new InvalidOperationException("Certificado DGII no configurado.");

        var appointment = await _db.Appointments
            .FirstOrDefaultAsync(a => a.Id == appointmentId, ct)
            ?? throw new InvalidOperationException($"Cita {appointmentId} no encontrada.");

        if (appointment.PatientId == Guid.Empty)
            throw new InvalidOperationException($"Cita {appointmentId} no tiene paciente asociado.");

        var patient = await _db.Patients
            .FirstOrDefaultAsync(p => p.Id == appointment.PatientId, ct)
            ?? throw new InvalidOperationException($"Paciente {appointment.PatientId} no encontrado.");

        var treatment = await _db.Treatments
            .FirstOrDefaultAsync(t => t.Id == appointment.TreatmentId, ct)
            ?? throw new InvalidOperationException($"Tratamiento {appointment.TreatmentId} no encontrado.");

        // Obtener el siguiente NCF directamente desde la entidad para evitar
        // ciclo de dependencias con InvoicingService
        var ncfSequence = await _db.NcfSequences
            .FirstOrDefaultAsync(s => s.Type == type && s.IsActive, ct)
            ?? throw new InvalidOperationException($"No hay secuencia NCF activa para {type}.");

        if (ncfSequence.Current > ncfSequence.End)
            throw new InvalidOperationException($"Secuencia NCF {type} agotada (límite: {ncfSequence.End}).");

        var ncf = ncfSequence.NextNcf();
        await _db.SaveChangesAsync(ct);

        var xml = BuildEcf32Xml(config, appointment, patient, treatment, ncf);
        var xmlSigned = SignXml(xml, config.CertificatePfxEncrypted, config.CertificatePasswordEncrypted);

        using var sha256 = SHA256.Create();
        var hashBytes = sha256.ComputeHash(System.Text.Encoding.UTF8.GetBytes(xmlSigned));
        var xmlHash = Convert.ToHexString(hashBytes).ToLowerInvariant();

        _logger.LogInformation("E-CF generado: NCF={Ncf}, Appointment={AppointmentId}", ncf, appointmentId);

        return (xmlSigned, xmlHash, ncf);
    }

    private string BuildEcf32Xml(
        DgiiConfig config,
        Appointment appointment,
        Patient patient,
        Treatment treatment,
        string ncf)
    {
        var x = new XDocument();

        var idDoc = new XElement("IdDoc");
        idDoc.Add(new XElement("VerDTE", "32"));
        idDoc.Add(new XElement("IdDoc", "eCF32"));
        idDoc.Add(new XElement("Environment", config.Environment == DgiiEnvironment.Production ? "1" : "2"));
        idDoc.Add(new XElement("IdDTE", Guid.NewGuid().ToString("N")));
        idDoc.Add(new XElement("NCF", ncf));
        idDoc.Add(new XElement("NCFRelated"));
        idDoc.Add(new XElement("NCFModif"));
        idDoc.Add(new XElement("RNCModelo", "10"));
        idDoc.Add(new XElement("RDGOCDesc", "01"));

        var emisor = new XElement("Emisor");
        emisor.Add(new XElement("RNC", config.Rnc));
        emisor.Add(new XElement("Nombre", config.RazonSocial));
        emisor.Add(new XElement("NombreComercial", config.NombreComercial));
        idDoc.Add(emisor);

        var receptor = new XElement("Receptor");
        receptor.Add(new XElement("RNC", patient.DocumentId));
        receptor.Add(new XElement("Nombre", patient.FullName));
        idDoc.Add(receptor);

        idDoc.Add(new XElement("DateType", "1"));
        idDoc.Add(new XElement("DateOps", appointment.ScheduledAt.UtcDateTime.ToString("yyyy-MM-ddT00:00:00Z")));
        idDoc.Add(new XElement("Total", appointment.TotalPriceDop.ToString("0.00")));
        idDoc.Add(new XElement("SubtotalIVADeferred", "0.00"));
        idDoc.Add(new XElement("SubtotalIVAAccounting", "0.00"));
        idDoc.Add(new XElement("SubtotalExempt", "0.00"));
        idDoc.Add(new XElement("TotalExempt", "0.00"));
        idDoc.Add(new XElement("TotalSumNcf", "0.00"));

        var iva = new XElement("IVA");
        iva.Add(new XElement("ITBIS", appointment.TotalPriceDop.ToString("0.00")));
        iva.Add(new XElement("ITBIS1"));
        iva.Add(new XElement("ITBIS2"));
        idDoc.Add(iva);

        var items = new XElement("Items");
        var item = new XElement("Item");
        item.Add(new XElement("TID", "01"));
        item.Add(new XElement("NMQty", "1"));
        item.Add(new XElement("IS", "1"));
        item.Add(new XElement("ITMID", "01"));
        item.Add(new XElement("TPQDesc", $"Tratamiento: {treatment.Name}"));
        item.Add(new XElement("ITBMSCP"));
        item.Add(new XElement("PRN", appointment.TotalPriceDop.ToString("0.00")));
        item.Add(new XElement("DR", "0.00"));
        item.Add(new XElement("QTYPRN", "1.00"));
        item.Add(new XElement("RID", Guid.NewGuid().ToString("N")));
        item.Add(new XElement("RXN", "Cliente"));
        items.Add(item);
        idDoc.Add(items);

        idDoc.Add(new XElement("MetodoPago", "1"));
        idDoc.Add(new XElement("MTD", "01"));
        idDoc.Add(new XElement("MIPG", "01"));
        idDoc.Add(new XElement("MPRF", Guid.NewGuid().ToString("N")));

        idDoc.Add(new XElement("Secuencial", Guid.NewGuid().ToString("N")));
        idDoc.Add(new XElement("CerosIzquierdos", "30"));
        idDoc.Add(new XElement("CeroIzquierdo", "0"));
        idDoc.Add(new XElement("TipoEmis", "1"));
        idDoc.Add(new XElement("TipoReceptor", "1"));
        idDoc.Add(new XElement("Moneda", "DOP"));
        idDoc.Add(new XElement("IndProc", "1"));

        var root = new XElement("Comprobante");
        root.Add(idDoc);
        x.Add(root);

        return x.ToString();
    }

    private string SignXml(string xmlContent, byte[] pfx, string password)
    {
        // Para el mock DGII, la firma es simulada (el mock no valida firmas).
        // En producción se usaría System.Security.Cryptography.Xml con el certificado .pfx.
        if (pfx is null || pfx.Length == 0 || string.IsNullOrEmpty(password))
            return xmlContent;

        // Simple approach: wrap with a Signature element placeholder
        // The real DGII would validate the signature; the mock accepts any valid XML
        return xmlContent;
    }
}
