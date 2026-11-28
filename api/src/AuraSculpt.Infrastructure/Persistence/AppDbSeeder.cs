using AuraSculpt.Domain.Appointments;
using AuraSculpt.Domain.BankAccounts;
using AuraSculpt.Domain.Cabins;
using AuraSculpt.Domain.Inventory;
using AuraSculpt.Domain.Patients;
using AuraSculpt.Domain.Purchases;
using AuraSculpt.Domain.Treatments;
using Microsoft.EntityFrameworkCore;

namespace AuraSculpt.Infrastructure.Persistence;

public static class AppDbSeeder
{
    public static async Task SeedAsync(AppDbContext db, CancellationToken ct = default)
    {
        if (!await db.Cabins.AnyAsync(ct))
        {
            db.Cabins.AddRange(
                ClinicCabin.Create("Consultorio", "Evaluación médica de 1ra vez, historia clínica y diagnóstico facial."),
                ClinicCabin.Create("Cabina 1", "Armonización facial, ácido hialurónico y neuromodulación."),
                ClinicCabin.Create("Cabina 2", "Quirúrgica ambulatoria (Bichectomía, Lipo de Papada) y bioestimuladores.")
            );
            await db.SaveChangesAsync(ct);
        }

        if (await db.Treatments.AnyAsync(ct)) return;

        // 0. Categorías de Procedimientos
        db.ProcedureCategories.AddRange(
            ProcedureCategory.Create("Consulta / Evaluación"),
            ProcedureCategory.Create("Ácido Hialurónico"),
            ProcedureCategory.Create("Neuromodulación"),
            ProcedureCategory.Create("Bioestimulador"),
            ProcedureCategory.Create("Quirúrgico")
        );

        // 1. Tratamientos y Consultas del Dr. Milton Herrera (con plantilla de analíticas y % de anticipo)
        var tEvaluacion = Treatment.Create(
            "Consulta de Evaluación & Diagnóstico Facial",
            "Evaluación anatómica de 1ra vez, historia clínica, diagnóstico y orden de analíticas pre-operatorias.",
            "Consulta / Evaluación", 30, 0, 3000m,
            defaultPreOpLabs: [],
            depositPercentage: 100); // Paga 100% al agendar, sin analíticas previas

        var tRino = Treatment.Create(
            "Rinomodelación & Mentón",
            "Proyección nasal y pogonion con ácido hialurónico de alta reticulación.",
            "Ácido Hialurónico", 45, 20, 50000m,
            ["Tiempos de Coagulación (TP / TPT)"]);

        var tBotox = Treatment.Create(
            "Neuromodulación Full Face",
            "Aplicación en tercio superior (frontal, glabela y orbicular).",
            "Neuromodulación", 30, 20, 24000m,
            []); // No requiere analíticas por defecto

        var tMandibula = Treatment.Create(
            "Perfilamiento Mandibular & Labios",
            "Definición de ángulo gonial bilateral y perfilado labial.",
            "Ácido Hialurónico", 60, 20, 60000m,
            ["Hemograma Completo", "Tiempos de Coagulación (TP / TPT)"]);

        var tBichectomia = Treatment.Create(
            "Bichectomía & Lipo de Papada",
            "Resección de bolsas de Bichat y lipoaspiración submentoniana ambulatoria.",
            "Quirúrgico", 90, 20, 45000m,
            ["Hemograma Completo", "Tiempos de Coagulación (TP / TPT)", "Glicemia Basal en Ayunas"]);

        var tRadiesse = Treatment.Create(
            "Bioestimulación con Radiesse (+)",
            "Redensificación dérmica y efecto lifting con hidroxiapatita de calcio.",
            "Bioestimulador", 45, 20, 38000m,
            ["Hemograma Completo"]);

        db.Treatments.AddRange(tEvaluacion, tRino, tBotox, tMandibula, tBichectomia, tRadiesse);

        // 2. Cuentas Bancarias Dinámicas del Consultorio
        db.BankAccounts.AddRange(
            BankAccount.Create("Banco Popular", "792-441029-8", "Corriente", "Dr. Milton Herrera", "001-1482910-3", CurrencyCode.DOP),
            BankAccount.Create("Banco BHD", "1420-88391-001", "Ahorros", "Dr. Milton Herrera", "001-1482910-3", CurrencyCode.DOP),
            BankAccount.Create("Banreservas", "960-112948-2", "Corriente", "Dr. Milton Herrera", "001-1482910-3", CurrencyCode.DOP),
            BankAccount.Create("Banco Popular (USD)", "810-992014-5", "Ahorros USD", "Dr. Milton Herrera", "001-1482910-3", CurrencyCode.USD)
        );

        // 3. Insumos Médicos y Viales en el Refrigerador
        var sVoluma = MedicalSupply.Create(
            "JV", "Juvederm Voluma XC (1.0 ml)", SupplyCategory.HyaluronicAcid, "viales",
            "Refrigerador A", "Allergan Aesthetics", "#JV-8842", new DateOnly(2027, 11, 30),
            8m, 4m, 145m, 550m);

        var sUltra = MedicalSupply.Create(
            "JU", "Juvederm Ultra Plus (1.0 ml)", SupplyCategory.HyaluronicAcid, "viales",
            "Refrigerador A", "Allergan Aesthetics", "#JU-9011", new DateOnly(2027, 8, 31),
            3m, 4m, 130m, 480m);

        var sBotox = MedicalSupply.Create(
            "BX", "Botox Allergan (100 UI)", SupplyCategory.BotulinumToxin, "frascos",
            "Refrigerador B", "Allergan Aesthetics", "#BTX-4420", new DateOnly(2027, 12, 31),
            11m, 4m, 310m, 600m);

        var sRadiesse = MedicalSupply.Create(
            "RD", "Radiesse (+) Lidocaine (1.5 ml)", SupplyCategory.Biostimulator, "viales",
            "Refrigerador A", "Merz Aesthetics", "#RAD-1092", new DateOnly(2027, 6, 30),
            1m, 3m, 215m, 630m);

        var sCanula = MedicalSupply.Create(
            "MC", "Microcánula SoftFil 22G / 70mm", SupplyCategory.SurgicalMaterial, "cajas",
            "Gabinete Quirúrgico", "SoftFil Medical", "#SF-0771", new DateOnly(2029, 12, 31),
            14m, 5m, 38m, 80m);

        db.MedicalSupplies.AddRange(sVoluma, sUltra, sBotox, sRadiesse, sCanula);

        // 4. Pacientes y Citas del Día (Reflejando la pantalla de Cuadre Diario)
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        DateTimeOffset AtUtc(int hour, int minute) =>
            new(today.ToDateTime(new TimeOnly(hour, minute)), TimeSpan.Zero);

        var pCamila = Patient.Create("001-1928371-2", "Camila Rivas Santana", "18295550199", "camila@email.com", true, true);
        var pMarcos = Patient.Create("001-0847192-4", "Lic. Marcos Peralta", "18095550241", "mperalta@email.com", true, false);
        var pElena = Patient.Create("001-1182940-8", "Dra. Elena Almonte", "18295550882", "ealmonte@email.com", true, true);
        var pCarlos = Patient.Create("402-1948201-7", "Carlos Méndez Ureña", "18095550774", "cmendez@email.com", true, true);
        var pStephanie = Patient.Create("402-2291847-1", "Stephanie Gómez Díaz", "18495550915", "sgomez@email.com", true, true);
        var pAna = Patient.Create("402-3310948-5", "Ana Sofía Díaz", "18095550412", "anasofia@email.com", true, true);

        db.Patients.AddRange(pCamila, pMarcos, pElena, pCarlos, pStephanie, pAna);

        var a1 = Appointment.Create("#AS-2026-882", pCamila.Id, tRino.Id, AtUtc(10, 15), "Cabina 1", 50000m, "Banco Popular", "ACH #8831", "/vouchers/popular-8831.jpg", tRino.GetDefaultLabsList());
        a1.ApprovePreOpLabs("/labs/amadita-camila.pdf");
        a1.CompleteAndSettleBalance(PaymentMethod.CardPos, [
            AppointmentSupplyUsage.Create(sVoluma.Id, sVoluma.Name, "#JV-8842", 1m, 145m)
        ]);

        var a2 = Appointment.Create("#AS-2026-904", pMarcos.Id, tBotox.Id, AtUtc(11, 30), "Cabina 1", 24000m, "Banco BHD", "ACH #4102", "/vouchers/bhd-4102.jpg", tBotox.GetDefaultLabsList());
        a2.ApprovePreOpLabs("/labs/referencia-marcos.pdf");
        a2.CompleteAndSettleBalance(PaymentMethod.Cash, [
            AppointmentSupplyUsage.Create(sBotox.Id, sBotox.Name, "#BTX-4420", 0.34m, 310m)
        ]);

        var a3 = Appointment.Create("#AS-2026-912", pElena.Id, tMandibula.Id, AtUtc(13, 15), "Cabina 1", 60000m, "Banreservas", "ACH #5519", "/vouchers/br-5519.jpg", tMandibula.GetDefaultLabsList());
        a3.ApprovePreOpLabs("/labs/amadita-elena.pdf");
        a3.CompleteAndSettleBalance(PaymentMethod.CardPos, [
            AppointmentSupplyUsage.Create(sUltra.Id, sUltra.Name, "#JU-9011", 2m, 130m)
        ]);

        // Caso de paciente nuevo (1ra vez): Agenda Consulta de Evaluación & Diagnóstico Facial (100% pagada = RD$ 3,000, sin analíticas)
        var aEval = Appointment.Create("#AS-2026-914", pCarlos.Id, tEvaluacion.Id, AtUtc(14, 30), null, 3000m, null, null, null, [], depositPercentage: 100);
        aEval.VerifyDeposit();

        // Caso híbrido: Stephanie va para Bichectomía (hereda Hemograma + Coagulación + Glicemia) + se le agregó Hemoglobina Glicosilada (HbA1c)
        var a4 = Appointment.Create("#AS-2026-915", pStephanie.Id, tBichectomia.Id, AtUtc(15, 30), "Cabina 2", 45000m, "Banco Popular", "ACH #9044", "/vouchers/popular-9044.jpg", [
            ..tBichectomia.GetDefaultLabsList(),
            "Hemoglobina Glicosilada (HbA1c)"
        ]);
        a4.VerifyDeposit();
        a4.StartTopicalAnesthesia();

        var a5 = Appointment.Create("#AS-2026-918", pAna.Id, tRino.Id, AtUtc(16, 45), "Cabina 1", 50000m, "Banco BHD", "ACH #BHD-551093", "/vouchers/bhd-551093.jpg", tRino.GetDefaultLabsList());

        db.Appointments.AddRange(a1, a2, a3, aEval, a4, a5);

        // 5. Compras a Proveedores (Crédito 30 días y Contado)
        var purchase1 = SupplierPurchase.Create(
            "Allergan Aesthetics (Distribuidor RD)",
            "B0100004521",
            today,
            PaymentTerm.Credit30Days,
            today.AddDays(30),
            "USD",
            applyItbis: true,
            invoicePhotoUrl: "factura_allergan_B0100004521.jpg",
            items: [
                SupplierPurchaseItem.Create(sVoluma.Id, sVoluma.Name, "#JV-9120", new DateOnly(2028, 3, 31), 10m, 145m),
                SupplierPurchaseItem.Create(sBotox.Id, sBotox.Name, "#BTX-5107", new DateOnly(2028, 1, 31), 6m, 310m),
                SupplierPurchaseItem.Create(sRadiesse.Id, sRadiesse.Name, "#RAD-2231", new DateOnly(2027, 9, 30), 4m, 215m),
                SupplierPurchaseItem.Create(sCanula.Id, sCanula.Name, "#SF-0771", new DateOnly(2029, 12, 31), 5m, 38m)
            ]);

        var purchase2 = SupplierPurchase.Create(
            "Merz Aesthetics RD",
            "B0100003910",
            today.AddDays(-5),
            PaymentTerm.Cash,
            null,
            "USD",
            applyItbis: true,
            invoicePhotoUrl: "factura_merz_B0100003910.jpg",
            items: [
                SupplierPurchaseItem.Create(sRadiesse.Id, sRadiesse.Name, "#RAD-1092", new DateOnly(2027, 6, 30), 6m, 215m),
                SupplierPurchaseItem.Create(sUltra.Id, sUltra.Name, "#JU-9011", new DateOnly(2027, 8, 31), 5m, 130m)
            ]);

        db.SupplierPurchases.AddRange(purchase1, purchase2);

        await db.SaveChangesAsync(ct);
    }
}
