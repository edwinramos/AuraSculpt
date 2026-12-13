import React, { useState } from 'react';
import { api, AppointmentDto, PatientDto } from '../api';
import { CountryPhoneInput } from '../components/CountryPhoneInput';

interface Props {
  patients: PatientDto[];
  appointments: AppointmentDto[];
  selectedPatientId: string | null;
  onSelectPatient: (id: string) => void;
  onRefresh: () => Promise<void>;
  onBookForPatient: (patient: PatientDto) => void;
  onOpenAppointmentInAgenda: (appointmentId: string) => void;
}

export const PatientsView: React.FC<Props> = ({
  patients,
  appointments,
  selectedPatientId,
  onSelectPatient,
  onRefresh,
  onBookForPatient,
  onOpenAppointmentInAgenda,
}) => {
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    documentId: '',
    fullName: '',
    whatsAppPhone: '',
    email: '',
    acceptedPrivacyLaw17213: false,
    allowsSocialMediaPhotos: false,
  });
  const [saving, setSaving] = useState(false);

  const filtered = patients.filter((p) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      p.fullName.toLowerCase().includes(q) ||
      p.documentId.toLowerCase().includes(q) ||
      p.whatsAppPhone.toLowerCase().includes(q)
    );
  });

  const activePatient =
    patients.find((p) => p.id === selectedPatientId) ?? filtered[0] ?? patients[0];

  const patientAppointments = activePatient
    ? appointments.filter((a) => a.patientId === activePatient.id)
    : [];

  const totalSpentDop = patientAppointments.reduce(
    (sum, a) =>
      sum +
      (a.isDepositVerified ? a.depositAmountDop : 0) +
      (a.isBalancePaid ? a.balanceAmountDop : 0),
    0
  );

  const allVialsApplied = patientAppointments.flatMap((a) =>
    a.suppliesUsed.map((u) => ({
      ...u,
      date: a.scheduledAt,
      treatmentName: a.treatmentName,
      appointmentCode: a.code,
    }))
  );

  const openNewPatientModal = () => {
    // Formulario limpio — sin datos dummy precargados
    setForm({
      documentId: '',
      fullName: '',
      whatsAppPhone: '',
      email: '',
      acceptedPrivacyLaw17213: false,
      allowsSocialMediaPhotos: false,
    });
    setShowModal(true);
  };

  const openEditPatientModal = (p: PatientDto) => {
    setForm({
      documentId: p.documentId,
      fullName: p.fullName,
      whatsAppPhone: p.whatsAppPhone,
      email: p.email ?? '',
      acceptedPrivacyLaw17213: p.acceptedPrivacyLaw17213,
      allowsSocialMediaPhotos: p.allowsSocialMediaPhotos,
    });
    setShowModal(true);
  };

  const handleSavePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = await api.upsertPatient(form);
      await onRefresh();
      onSelectPatient(saved.id);
      setShowModal(false);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-primary text-xs font-bold uppercase tracking-wider mb-1">
            <span className="material-symbols-outlined text-sm">clinical_notes</span>
            <span>AuraSculpt Clinical Suite · Historia Clínica & Trazabilidad</span>
          </div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">
            Pacientes & Expedientes Clínicos
          </h1>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Ficha integral por paciente: consentimiento Ley 172-13, lotes de viales inyectados e historial de citas.
          </p>
        </div>

        <button
          onClick={openNewPatientModal}
          className="inline-flex items-center gap-1.5 bg-primary-container hover:bg-primary text-white px-4 py-2 rounded-full text-xs font-bold shadow-sm transition-all"
        >
          <span className="material-symbols-outlined text-base">person_add</span>
          <span>+ Registrar Nuevo Paciente</span>
        </button>
      </div>

      {/* MASTER-DETAIL GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT 4 COLS: DIRECTORIO DE PACIENTES */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-outline-variant/20 shadow-xs p-4 flex flex-col gap-3">
          <div className="relative">
            <span className="material-symbols-outlined text-base text-on-surface-variant absolute left-3 top-2">
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, cédula o teléfono..."
              className="w-full pl-9 pr-3 py-1.5 rounded-full bg-surface-container-low border border-outline-variant/30 text-xs focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-on-surface-variant px-1">
            <span>Directorio Activo</span>
            <span className="mono font-bold">{filtered.length} pacientes</span>
          </div>

          <div className="flex flex-col gap-2 max-h-[600px] overflow-y-auto">
            {filtered.map((p) => {
              const isSelected = activePatient?.id === p.id;
              const pAppts = appointments.filter((a) => a.patientId === p.id);
              return (
                <div
                  key={p.id}
                  onClick={() => onSelectPatient(p.id)}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                    isSelected
                      ? 'bg-primary/5 border-primary shadow-2xs'
                      : 'bg-white border-outline-variant/20 hover:bg-surface-container-low/50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                        isSelected
                          ? 'bg-primary-container text-white'
                          : 'bg-surface-container text-primary'
                      }`}
                    >
                      {p.fullName
                        .split(' ')
                        .slice(0, 2)
                        .map((n) => n[0])
                        .join('')}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-on-surface truncate">{p.fullName}</div>
                      <div className="mono text-[10px] text-on-surface-variant truncate">
                        Céd: {p.documentId}
                      </div>
                    </div>
                  </div>
                  <span className="mono text-[10px] px-2 py-0.5 rounded-full bg-surface-container-low text-on-surface-variant shrink-0">
                    {pAppts.length} citas
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT 8 COLS: FICHA CLÍNICA DEL PACIENTE */}
        {activePatient && (
          <div className="lg:col-span-8 flex flex-col gap-5">
            {/* TARJETA DE CABECERA DEL EXPEDIENTE */}
            <div className="bg-white rounded-2xl border border-outline-variant/20 shadow-xs p-6 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-outline-variant/15 pb-4">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-full bg-primary-container text-white font-bold text-lg flex items-center justify-center shadow-xs">
                    {activePatient.fullName
                      .split(' ')
                      .slice(0, 2)
                      .map((n) => n[0])
                      .join('')}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-on-surface">
                        {activePatient.fullName}
                      </h2>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-bold">
                        Ley 172-13 Firmada ✓
                      </span>
                      {activePatient.allowsSocialMediaPhotos && (
                        <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold">
                          Autoriza Instagram ✓
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-on-surface-variant mt-1 mono">
                      <span>Cédula: {activePatient.documentId}</span>
                      <span>•</span>
                      <a
                        href={`https://wa.me/${activePatient.whatsAppPhone.replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary font-semibold hover:underline flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-xs">chat</span>
                        {activePatient.whatsAppPhone}
                      </a>
                      {activePatient.email && (
                        <>
                          <span>•</span>
                          <span>{activePatient.email}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => openEditPatientModal(activePatient)}
                    className="px-3 py-1.5 rounded-full border border-outline-variant/50 hover:border-primary text-xs font-semibold"
                  >
                    Editar Ficha
                  </button>
                  <button
                    onClick={() => onBookForPatient(activePatient)}
                    className="inline-flex items-center gap-1 bg-primary-container hover:bg-primary text-white px-4 py-2 rounded-full text-xs font-bold shadow-xs"
                  >
                    <span className="material-symbols-outlined text-sm">add</span>
                    <span>+ Nueva Cita</span>
                  </button>
                </div>
              </div>

              {/* 3 RESÚMENES DEL PACIENTE */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-surface-container-low/70 p-3.5 rounded-xl">
                  <span className="text-on-surface-variant text-[11px]">
                    Procedimientos Registrados
                  </span>
                  <div className="text-lg font-bold text-on-surface mt-0.5">
                    {patientAppointments.length} Citas
                  </div>
                </div>
                <div className="bg-surface-container-low/70 p-3.5 rounded-xl">
                  <span className="text-on-surface-variant text-[11px]">
                    Total Abonado / Pagado
                  </span>
                  <div className="text-lg font-bold text-primary mono mt-0.5">
                    RD$ {totalSpentDop.toLocaleString()}
                  </div>
                </div>
                <div className="bg-surface-container-low/70 p-3.5 rounded-xl">
                  <span className="text-on-surface-variant text-[11px]">
                    Trazabilidad de Viales
                  </span>
                  <div className="text-lg font-bold text-on-surface mt-0.5">
                    {allVialsApplied.length} Lotes Aplicados
                  </div>
                </div>
              </div>
            </div>

            {/* KÁRDEX DEL PACIENTE: VIALES Y LOTES INYECTADOS */}
            <div className="bg-white rounded-2xl border border-outline-variant/20 shadow-xs p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary text-lg">vaccines</span>
                  <div>
                    <h3 className="text-sm font-bold">
                      Trazabilidad de Insumos y Lotes Aplicados al Paciente
                    </h3>
                    <p className="text-[11px] text-on-surface-variant">
                      Registro sanitario de cada jeringa, toxina o bioestimulador utilizado en cabina
                    </p>
                  </div>
                </div>
              </div>

              {allVialsApplied.length === 0 ? (
                <div className="text-xs text-on-surface-variant bg-surface-container-low/50 p-4 rounded-xl text-center">
                  Aún no hay viales descontados en procedimientos finalizados para este paciente.
                </div>
              ) : (
                <div className="divide-y divide-outline-variant/15 text-xs">
                  {allVialsApplied.map((v, idx) => (
                    <div key={idx} className="py-2.5 flex items-center justify-between">
                      <div>
                        <span className="font-bold text-on-surface">{v.supplyName}</span>
                        <span className="ml-2 mono text-[11px] bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded font-semibold">
                          Lote: {v.lotNumber}
                        </span>
                        <div className="text-[11px] text-on-surface-variant mt-0.5">
                          {v.treatmentName} · Cita {v.appointmentCode}
                        </div>
                      </div>
                      <div className="text-right mono">
                        <div className="font-bold text-primary">{v.quantityUsed} u.</div>
                        <div className="text-[10px] text-on-surface-variant">
                          {new Date(v.date).toLocaleDateString('es-DO')}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* HISTORIAL CRONOLÓGICO DE CITAS DEL PACIENTE */}
            <div className="bg-white rounded-2xl border border-outline-variant/20 shadow-xs p-5">
              <h3 className="text-sm font-bold mb-3">Historial de Citas y Evolución</h3>
              <div className="flex flex-col gap-3">
                {patientAppointments.map((a) => (
                  <div
                    key={a.id}
                    className="p-4 rounded-xl bg-surface-container-low/60 border border-outline-variant/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="mono font-bold text-primary">{a.code}</span>
                        <span className="font-bold text-sm text-on-surface">{a.treatmentName}</span>
                        <span className="px-2 py-0.5 rounded-full bg-white border text-[10px] font-semibold">
                          {a.cabinName}
                        </span>
                      </div>
                      <div className="text-on-surface-variant mt-1">
                        Fecha: {new Date(a.scheduledAt).toLocaleString('es-DO')} ·{' '}
                        {a.balanceAmountDop === 0 ? 'Pago 100%' : 'Abono 50%'}:{' '}
                        <b>RD$ {a.depositAmountDop.toLocaleString()}</b>
                        {a.depositBankName ? ` (${a.depositBankName})` : ''}{' '}
                        {a.isDepositVerified ? '✅' : '⏳'}
                      </div>
                    </div>

                    <button
                      onClick={() => onOpenAppointmentInAgenda(a.id)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-outline-variant/50 hover:border-primary text-primary font-semibold shrink-0"
                    >
                      Gestionar en Agenda →
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* MODAL PARA CREAR / EDITAR PACIENTE */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePatient}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl flex flex-col gap-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-on-surface">
                Ficha de Paciente (Ley 172-13)
              </h3>
              <button type="button" onClick={() => setShowModal(false)}>
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <div>
                <label className="text-on-surface-variant font-medium">Cédula / Pasaporte</label>
                <input
                  required
                  value={form.documentId}
                  onChange={(e) => setForm({ ...form, documentId: e.target.value })}
                  className="mt-1 w-full border rounded-lg px-3 py-2 mono"
                />
              </div>
              <div>
                <label className="text-on-surface-variant font-medium">Nombre Completo</label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="mt-1 w-full border rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="text-on-surface-variant font-medium">WhatsApp (wa.me)</label>
                <CountryPhoneInput
                  value={form.whatsAppPhone}
                  onChange={(whatsAppPhone) => setForm({ ...form, whatsAppPhone })}
                  required
                />
              </div>
              <div>
                <label className="text-on-surface-variant font-medium">Correo Electrónico</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="mt-1 w-full border rounded-lg px-3 py-2"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.allowsSocialMediaPhotos}
                  onChange={(e) =>
                    setForm({ ...form, allowsSocialMediaPhotos: e.target.checked })
                  }
                />
                <span>Autoriza fotografías Antes/Después en redes sociales</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-lg border"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-primary-container text-white font-bold"
              >
                {saving ? 'Guardando...' : 'Guardar Paciente'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
