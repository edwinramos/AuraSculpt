import React, { useState } from 'react';
import {
  api,
  AppointmentDto,
  BankAccountDto,
  CabinDto,
  PatientDto,
  ProcedureCategoryDto,
  TreatmentDto,
} from '../api';

// =====================================================================
// UTILIDADES DE FECHA/HORA & MODAL DE REPROGRAMACIÓN DE CITAS
// =====================================================================
export function toLocalDateTimeInputs(iso?: string): { date: string; time: string } {
  const d = iso ? new Date(iso) : new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

export function formatAppointmentSlot(iso: string): {
  dateLabel: string;
  timeLabel: string;
  fullLabel: string;
} {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);

  const dateLabel = sameDay(d, now)
    ? 'Hoy'
    : sameDay(d, tomorrow)
    ? 'Mañana'
    : d.toLocaleDateString('es-DO', { day: '2-digit', month: 'short', year: 'numeric' });
  const timeLabel = d.toLocaleTimeString('es-DO', { hour: '2-digit', minute: '2-digit' });
  return { dateLabel, timeLabel, fullLabel: `${dateLabel} · ${timeLabel}` };
}

export const RescheduleAppointmentModal: React.FC<{
  appointment: AppointmentDto;
  cabins?: CabinDto[];
  onClose: () => void;
  onSaved: (updated: AppointmentDto) => Promise<void>;
}> = ({ appointment, cabins = [], onClose, onSaved }) => {
  const initial = toLocalDateTimeInputs(appointment.scheduledAt);
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [cabin, setCabin] = useState(appointment.cabinName || 'Consultorio');
  const [saving, setSaving] = useState(false);

  const availableCabins = Array.from(
    new Set([
      appointment.cabinName || 'Consultorio',
      ...(cabins.length > 0
        ? cabins.filter((c) => c.isActive).map((c) => c.name)
        : ['Consultorio', 'Cabina 1', 'Cabina 2']),
    ])
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || !time) return;
    setSaving(true);
    try {
      const iso = new Date(`${date}T${time}`).toISOString();
      const updated = await api.rescheduleAppointment(appointment.id, iso, cabin);
      await onSaved(updated);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/45 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl flex flex-col gap-4 text-xs"
      >
        <div className="flex items-start justify-between border-b pb-3">
          <div>
            <div className="mono text-[11px] text-primary font-bold">
              REPROGRAMAR CITA · {appointment.code}
            </div>
            <h3 className="text-base font-bold text-on-surface">{appointment.patientName}</h3>
            <div className="text-on-surface-variant">{appointment.treatmentName}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full border flex items-center justify-center font-bold"
          >
            ✕
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-on-surface-variant font-medium">Nueva Fecha</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full border rounded-lg px-3 py-2 mono font-semibold"
            />
          </div>
          <div>
            <label className="text-on-surface-variant font-medium">Nueva Hora</label>
            <input
              type="time"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="mt-1 w-full border rounded-lg px-3 py-2 mono font-semibold"
            />
          </div>
          <div className="col-span-2">
            <label className="text-on-surface-variant font-medium">Cabina / Ubicación</label>
            <select
              value={cabin}
              onChange={(e) => setCabin(e.target.value)}
              className="mt-1 w-full border rounded-lg px-3 py-2 font-semibold"
            >
              {availableCabins.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 rounded-lg border font-medium"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-primary-container hover:bg-primary text-white font-bold shadow-xs"
          >
            {saving ? 'Guardando...' : '✓ Guardar Nueva Fecha y Hora'}
          </button>
        </div>
      </form>
    </div>
  );
};

// =====================================================================
// 1. AGENDAR NUEVA CITA CLÍNICA (Modal / Pantalla)
// =====================================================================
export const BookAppointmentView: React.FC<{
  treatments: TreatmentDto[];
  bankAccounts: BankAccountDto[];
  cabins?: CabinDto[];
  patients: PatientDto[];
  preselectedPatientId?: string | null;
  onBack?: () => void;
  onCreated: () => Promise<void>;
}> = ({ treatments, cabins = [], patients, preselectedPatientId, onBack, onCreated }) => {
  const preselected = patients.find((p) => p.id === preselectedPatientId) ?? null;
  const [mode, setMode] = useState<'existing' | 'new'>(preselected ? 'existing' : 'new');
  const [patientDocumentId, setPatientDocumentId] = useState(
    preselected?.documentId ?? '001-2410982-1'
  );
  const [patientFullName, setPatientFullName] = useState(
    preselected?.fullName ?? 'Valeria Despradel'
  );
  const [patientWhatsAppPhone, setPatientWhatsAppPhone] = useState(
    preselected?.whatsAppPhone ?? '18095550311'
  );
  const [allowsSocialMediaPhotos, setAllowsSocialMediaPhotos] = useState(
    preselected?.allowsSocialMediaPhotos ?? true
  );
  const activeTreatments = treatments.filter((t) => t.isActive);
  const activeCabins =
    cabins.length > 0
      ? cabins.filter((c) => c.isActive).map((c) => c.name)
      : ['Consultorio', 'Cabina 1', 'Cabina 2'];
  const defaultProcedureCabin =
    activeCabins.find((c) => c !== 'Consultorio') ?? activeCabins[0] ?? 'Cabina 1';

  const [treatmentId, setTreatmentId] = useState(activeTreatments[0]?.id ?? '');
  const [scheduledDate, setScheduledDate] = useState(() => toLocalDateTimeInputs().date);
  const [scheduledTime, setScheduledTime] = useState('10:00');
  const [cabinName, setCabinName] = useState(defaultProcedureCabin);
  const [saving, setSaving] = useState(false);

  const selectedTreatment =
    activeTreatments.find((t) => t.id === treatmentId) ?? activeTreatments[0];
  const price = selectedTreatment?.priceDop ?? 40000;
  const depositPct = selectedTreatment?.depositPercentage ?? 50;
  const depositAmount = Math.round(price * (depositPct / 100));

  const handleSelectTreatment = (newTreatmentId: string) => {
    setTreatmentId(newTreatmentId);
  };

  const handleSelectExistingPatient = (docId: string) => {
    const found = patients.find((p) => p.documentId === docId);
    if (!found) return;
    setPatientDocumentId(found.documentId);
    setPatientFullName(found.fullName);
    setPatientWhatsAppPhone(found.whatsAppPhone);
    setAllowsSocialMediaPhotos(found.allowsSocialMediaPhotos);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTreatment) return;
    setSaving(true);
    try {
      const scheduledAtIso = new Date(`${scheduledDate}T${scheduledTime}`).toISOString();
      await api.bookAppointment({
        patientDocumentId,
        patientFullName,
        patientWhatsAppPhone,
        acceptedPrivacyLaw17213: true,
        allowsSocialMediaPhotos,
        treatmentId: selectedTreatment.id,
        scheduledAt: scheduledAtIso,
        cabinName: depositPct === 100 ? undefined : cabinName,
        depositBankName: undefined,
        depositReference: undefined,
      });
      await onCreated();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/45 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-surface rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-outline-variant/30 max-h-[92vh] overflow-y-auto flex flex-col gap-5"
      >
        <div className="flex items-start justify-between border-b border-outline-variant/20 pb-3">
          <div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider mb-0.5">
              Reserva Clínica · Horario y Seguimiento de Pago
            </div>
            <h2 className="text-xl font-bold text-on-surface">Agendar Nueva Cita Clínica</h2>
            <p className="text-xs text-on-surface-variant">
              Selecciona o registra al paciente, elige tratamiento, fecha y hora. El paciente podrá transferir desde el banco de su preferencia.
            </p>
          </div>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="w-8 h-8 rounded-full bg-white border border-outline-variant/40 flex items-center justify-center text-sm font-bold hover:bg-surface-container-low"
            >
              ✕
            </button>
          )}
        </div>

      <div className="bg-white rounded-2xl p-6 shadow-xs border border-outline-variant/20 flex flex-col gap-4 text-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-primary">
            1. Identificación del Paciente (Ley 172-13)
          </h2>
          <div className="inline-flex p-0.5 bg-surface-container rounded-full">
            <button
              type="button"
              onClick={() => {
                setMode('existing');
                if (patients[0]) handleSelectExistingPatient(patients[0].documentId);
              }}
              className={`px-3 py-1 rounded-full font-medium ${
                mode === 'existing' ? 'bg-white text-primary shadow-xs' : 'text-on-surface-variant'
              }`}
            >
              Paciente Registrado ({patients.length})
            </button>
            <button
              type="button"
              onClick={() => setMode('new')}
              className={`px-3 py-1 rounded-full font-medium ${
                mode === 'new' ? 'bg-white text-primary shadow-xs' : 'text-on-surface-variant'
              }`}
            >
              + Nuevo Paciente
            </button>
          </div>
        </div>

        {mode === 'existing' && (
          <div>
            <label className="text-on-surface-variant font-medium">
              Seleccionar Paciente del Expediente
            </label>
            <select
              value={patientDocumentId}
              onChange={(e) => handleSelectExistingPatient(e.target.value)}
              className="mt-1 w-full border rounded-lg px-3 py-2 font-semibold bg-surface-container-low/50"
            >
              {patients.map((p) => (
                <option key={p.id} value={p.documentId}>
                  {p.fullName} — Céd: {p.documentId} ({p.whatsAppPhone})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="text-on-surface-variant font-medium">Cédula / Pasaporte</label>
            <input
              required
              value={patientDocumentId}
              onChange={(e) => setPatientDocumentId(e.target.value)}
              className="mt-1 w-full border rounded-lg px-3 py-2 mono"
            />
          </div>
          <div>
            <label className="text-on-surface-variant font-medium">Nombre Completo</label>
            <input
              required
              value={patientFullName}
              onChange={(e) => setPatientFullName(e.target.value)}
              className="mt-1 w-full border rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="text-on-surface-variant font-medium">WhatsApp (wa.me)</label>
            <input
              required
              value={patientWhatsAppPhone}
              onChange={(e) => setPatientWhatsAppPhone(e.target.value)}
              className="mt-1 w-full border rounded-lg px-3 py-2 mono"
            />
          </div>
        </div>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={allowsSocialMediaPhotos}
            onChange={(e) => setAllowsSocialMediaPhotos(e.target.checked)}
          />
          <span>Paciente autoriza uso de fotografías Antes/Después en Instagram de la clínica</span>
        </label>
      </div>

      <div className="bg-white rounded-2xl p-6 shadow-xs border border-outline-variant/20 flex flex-col gap-4 text-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-primary">
            2. Consulta o Procedimiento, Fecha & Horario
          </h2>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
              depositPct === 100
                ? 'bg-amber-100 text-amber-900'
                : 'bg-primary/10 text-primary'
            }`}
          >
            {depositPct === 100
              ? '🩺 Pago 100% al Confirmar (Sin saldo en cabina)'
              : '💉 Anticipo 50% + Saldo 50% en Cabina'}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <label className="text-on-surface-variant font-medium">
              Tratamiento / Consulta de Evaluación
            </label>
            <select
              value={selectedTreatment?.id ?? ''}
              onChange={(e) => handleSelectTreatment(e.target.value)}
              className="mt-1 w-full border rounded-lg px-3 py-2 font-semibold"
            >
              {activeTreatments.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} — RD$ {t.priceDop.toLocaleString()} (
                  {t.depositPercentage === 100 ? 'Pago 100%' : 'Abono 50%'} · {t.durationMinutes}{' '}
                  min)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-on-surface-variant font-medium">Fecha de la Cita</label>
            <input
              type="date"
              required
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              className="mt-1 w-full border rounded-lg px-3 py-2 mono font-semibold"
            />
          </div>

          <div>
            <label className="text-on-surface-variant font-medium">Hora de la Cita</label>
            <input
              type="time"
              required
              value={scheduledTime}
              onChange={(e) => setScheduledTime(e.target.value)}
              className="mt-1 w-full border rounded-lg px-3 py-2 mono font-semibold"
            />
          </div>

          {depositPct !== 100 ? (
            <div className="sm:col-span-2">
              <label className="text-on-surface-variant font-medium">Cabina Asignada</label>
              <select
                value={cabinName}
                onChange={(e) => setCabinName(e.target.value)}
                className="mt-1 w-full border rounded-lg px-3 py-2 font-semibold"
              >
                {activeCabins.map((cab) => (
                  <option key={cab} value={cab}>
                    {cab}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="sm:col-span-2 bg-surface-container-low rounded-xl px-3.5 py-2.5 flex flex-col justify-center">
              <span className="text-[10px] text-on-surface-variant uppercase font-bold">
                Ubicación Inicial
              </span>
              <span className="font-semibold text-on-surface">
                Consultorio (modificable en Seguimiento o Agenda)
              </span>
            </div>
          )}

          <div className="sm:col-span-2 bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center justify-between">
            <span className="text-[11px] text-emerald-900 uppercase font-bold">
              {depositPct === 100 ? 'Monto Total (100%)' : 'Anticipo 50% Requerido'}
            </span>
            <span className="text-base font-black text-primary mono">
              RD$ {depositAmount.toLocaleString()}
            </span>
          </div>

          <div className="sm:col-span-4 bg-amber-50/70 border border-amber-200/80 rounded-xl px-3.5 py-2.5 text-[11px] text-amber-950 flex items-center gap-2">
            <span className="material-symbols-outlined text-base text-amber-700">info</span>
            <span>
              El paciente es libre de pagar desde el banco de su preferencia. La cita aparecerá en{' '}
              <b>Agenda</b> y en <b>Seguimiento de Citas</b> hasta confirmar que se recibió el pago.
            </span>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-outline-variant/15">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2.5 rounded-full border border-outline-variant/50 text-xs font-semibold"
            >
              Cancelar
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="bg-primary-container hover:bg-primary text-white px-6 py-2.5 rounded-full text-xs font-bold shadow-sm"
          >
            {saving ? 'Agendando...' : 'Agendar Cita'}
          </button>
        </div>
      </div>
      </form>
    </div>
  );
};

// =====================================================================
// 2. CATÁLOGO DE TRATAMIENTOS, CABINAS & CUENTAS BANCARIAS DINÁMICAS
// =====================================================================
export const CatalogAndBanksView: React.FC<{
  treatments: TreatmentDto[];
  categories: ProcedureCategoryDto[];
  bankAccounts: BankAccountDto[];
  cabins?: CabinDto[];
  appointments?: AppointmentDto[];
  onRefresh: () => Promise<void>;
}> = ({ treatments, categories, bankAccounts, cabins = [], appointments = [], onRefresh }) => {
  const [treatmentFilter, setTreatmentFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [deletingTreatment, setDeletingTreatment] = useState<TreatmentDto | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Gestión de Cabinas & Consultorios
  const [showCabinModal, setShowCabinModal] = useState(false);
  const [editingCabin, setEditingCabin] = useState<CabinDto | null>(null);
  const [cName, setCName] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [savingCabin, setSavingCabin] = useState(false);
  const [deletingCabin, setDeletingCabin] = useState<CabinDto | null>(null);
  const [deletingCabinBusy, setDeletingCabinBusy] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4500);
  };

  const [showBankModal, setShowBankModal] = useState(false);
  const [bankName, setBankName] = useState('Scotiabank RD');
  const [accountNumber, setAccountNumber] = useState('440-881920-1');
  const [accountType, setAccountType] = useState('Corriente');
  const [currency, setCurrency] = useState<'DOP' | 'USD'>('DOP');
  const [holderName, setHolderName] = useState('DR. MILTON HERRERA SRL');
  const [holderDocument, setHolderDocument] = useState('131-98211-4');

  // Modal de crear / editar procedimiento
  const [showTreatmentModal, setShowTreatmentModal] = useState(false);
  const [editingTreatment, setEditingTreatment] = useState<TreatmentDto | null>(null);
  const [savingTreatment, setSavingTreatment] = useState(false);
  const [tName, setTName] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [tCategory, setTCategory] = useState<string>(
    categories[0]?.name ?? 'Ácido Hialurónico'
  );
  const [tDuration, setTDuration] = useState(45);
  const [tAnesthesia, setTAnesthesia] = useState(20);
  const [tPrice, setTPrice] = useState(35000);
  const [tDepositPercentage, setTDepositPercentage] = useState<50 | 100>(50);

  // Modal de nueva categoría
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    setSavingCategory(true);
    try {
      const created = await api.createTreatmentCategory(newCategoryName.trim());
      await onRefresh();
      setTCategory(created.name);
      setNewCategoryName('');
      setShowCategoryModal(false);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSavingCategory(false);
    }
  };

  const handleAddBank = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createBankAccount({
      bankName,
      accountNumber,
      accountType,
      holderName,
      holderDocument,
      currency,
    });
    setShowBankModal(false);
    await onRefresh();
  };

  const handleToggleBank = async (b: BankAccountDto) => {
    await api.toggleBankAccount(b.id, !b.isActive);
    await onRefresh();
  };

  const openNewTreatmentModal = () => {
    setEditingTreatment(null);
    setTName('');
    setTDesc('');
    setTCategory(categories[0]?.name ?? 'Ácido Hialurónico');
    setTDuration(45);
    setTAnesthesia(20);
    setTPrice(35000);
    setTDepositPercentage(50);
    setShowTreatmentModal(true);
  };

  const openEditTreatmentModal = (t: TreatmentDto) => {
    setEditingTreatment(t);
    setTName(t.name);
    setTDesc(t.description ?? '');
    setTCategory(t.category);
    setTDuration(t.durationMinutes);
    setTAnesthesia(t.anesthesiaLeadMinutes);
    setTPrice(t.priceDop);
    setTDepositPercentage(t.depositPercentage === 100 ? 100 : 50);
    setShowTreatmentModal(true);
  };

  const handleAddTreatment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tName.trim()) return;

    const payload = {
      name: tName.trim(),
      description: tDesc.trim() || 'Procedimiento estético ambulatorio.',
      category: tCategory,
      durationMinutes: tDuration,
      anesthesiaLeadMinutes: tAnesthesia,
      priceDop: tPrice,
      depositPercentage: tDepositPercentage,
    };

    setSavingTreatment(true);
    try {
      if (editingTreatment) {
        await api.updateTreatment(editingTreatment.id, payload);
        notify(`Procedimiento '${payload.name}' actualizado.`);
      } else {
        await api.createTreatment(payload);
        notify(`Procedimiento '${payload.name}' agregado al catálogo.`);
      }
      setEditingTreatment(null);
      setTName('');
      setTDesc('');
      setShowTreatmentModal(false);
      await onRefresh();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSavingTreatment(false);
    }
  };

  const handleToggleTreatment = async (t: TreatmentDto) => {
    const nextState = !t.isActive;
    await api.toggleTreatment(t.id, nextState);
    await onRefresh();
    notify(
      nextState
        ? `Procedimiento '${t.name}' habilitado nuevamente para nuevas citas.`
        : `Procedimiento '${t.name}' deshabilitado. Ya no aparecerá al agendar nuevas citas.`
    );
  };

  const handleConfirmDeleteTreatment = async () => {
    if (!deletingTreatment) return;
    setDeletingBusy(true);
    try {
      const res = await api.deleteTreatment(deletingTreatment.id);
      setDeletingTreatment(null);
      await onRefresh();
      notify(res.message);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleDisableFromDeleteModal = async () => {
    if (!deletingTreatment) return;
    setDeletingBusy(true);
    try {
      await api.toggleTreatment(deletingTreatment.id, false);
      const name = deletingTreatment.name;
      setDeletingTreatment(null);
      await onRefresh();
      notify(`Procedimiento '${name}' deshabilitado. Ya no aparecerá al agendar nuevas citas.`);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setDeletingBusy(false);
    }
  };

  const openNewCabinModal = () => {
    setEditingCabin(null);
    setCName('');
    setCDesc('');
    setShowCabinModal(true);
  };

  const openEditCabinModal = (c: CabinDto) => {
    setEditingCabin(c);
    setCName(c.name);
    setCDesc(c.description ?? '');
    setShowCabinModal(true);
  };

  const handleSaveCabin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;
    setSavingCabin(true);
    try {
      if (editingCabin) {
        await api.updateCabin(editingCabin.id, { name: cName.trim(), description: cDesc.trim() });
        notify(`Cabina '${cName.trim()}' actualizada.`);
      } else {
        await api.createCabin({ name: cName.trim(), description: cDesc.trim() });
        notify(`Cabina '${cName.trim()}' agregada al consultorio.`);
      }
      setShowCabinModal(false);
      await onRefresh();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSavingCabin(false);
    }
  };

  const handleToggleCabin = async (c: CabinDto) => {
    const nextState = !c.isActive;
    try {
      await api.toggleCabin(c.id, nextState);
      await onRefresh();
      notify(
        nextState
          ? `Cabina '${c.name}' habilitada para nuevas citas.`
          : `Cabina '${c.name}' deshabilitada.`
      );
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleConfirmDeleteCabin = async () => {
    if (!deletingCabin) return;
    setDeletingCabinBusy(true);
    try {
      const res = await api.deleteCabin(deletingCabin.id);
      setDeletingCabin(null);
      await onRefresh();
      notify(res.message);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setDeletingCabinBusy(false);
    }
  };

  const handleDisableCabinFromModal = async () => {
    if (!deletingCabin) return;
    setDeletingCabinBusy(true);
    try {
      await api.toggleCabin(deletingCabin.id, false);
      const name = deletingCabin.name;
      setDeletingCabin(null);
      await onRefresh();
      notify(`Cabina '${name}' deshabilitada para nuevas citas.`);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setDeletingCabinBusy(false);
    }
  };

  const activeTreatmentsCount = treatments.filter((t) => t.isActive).length;
  const inactiveTreatmentsCount = treatments.filter((t) => !t.isActive).length;
  const filteredTreatments = treatments.filter((t) => {
    if (treatmentFilter === 'ACTIVE') return t.isActive;
    if (treatmentFilter === 'INACTIVE') return !t.isActive;
    return true;
  });

  return (
    <div className="flex flex-col gap-8">
      {toast && (
        <div className="bg-primary-container text-white px-4 py-3 rounded-xl shadow-md flex items-center justify-between text-xs font-medium">
          <span>✓ {toast}</span>
          <button type="button" onClick={() => setToast(null)}>
            ✕
          </button>
        </div>
      )}

      <div>
        <h1 className="text-2xl font-bold text-on-surface">
          Catálogo, Cabinas & Cuentas Bancarias Dinámicas
        </h1>
        <p className="text-xs text-on-surface-variant">
          El doctor puede administrar cabinas/consultorios, procedimientos y cuentas bancarias en DOP o USD cuando quiera.
        </p>
      </div>

      {/* CABINAS & CONSULTORIOS CLÍNICOS */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-primary uppercase tracking-wider">
              Cabinas & Consultorios Clínicos ({cabins.length})
            </h2>
            <p className="text-[11px] text-on-surface-variant">
              Espacios disponibles para asignar citas en Seguimiento, Nueva Cita y columnas de Agenda.
            </p>
          </div>
          <button
            type="button"
            onClick={openNewCabinModal}
            className="inline-flex items-center gap-1.5 bg-primary-container hover:bg-primary text-white px-4 py-1.5 rounded-full text-xs font-bold shadow-xs transition-all"
          >
            <span className="material-symbols-outlined text-sm">meeting_room</span>
            <span>+ Nueva Cabina / Consultorio</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {cabins.map((c) => {
            const linkedAppts = appointments.filter((a) => a.cabinName === c.name).length;
            return (
              <div
                key={c.id}
                className={`bg-white rounded-2xl p-5 shadow-xs border border-outline-variant/20 flex flex-col justify-between gap-3 ${
                  !c.isActive ? 'opacity-65 bg-surface-container-low/40' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-sm text-on-surface flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-base text-primary">
                        meeting_room
                      </span>
                      <span>{c.name}</span>
                    </h3>
                    <p className="text-[11px] text-on-surface-variant mt-1">
                      {c.description || 'Espacio clínico habilitado para atención de pacientes.'}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      c.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'
                    }`}
                  >
                    {c.isActive ? '✓ Activa' : '⏸ Inactiva'}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px] pt-2 border-t border-outline-variant/15">
                  <span className="mono text-on-surface-variant font-semibold">
                    {linkedAppts} cita(s) registrada(s)
                  </span>
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditCabinModal(c)}
                      className="px-2 py-1 rounded-md border border-outline-variant/40 hover:border-primary text-primary font-semibold"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleCabin(c)}
                      className={`px-2 py-1 rounded-md border font-semibold ${
                        c.isActive
                          ? 'border-amber-300 bg-amber-50 text-amber-900'
                          : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      {c.isActive ? 'Deshabilitar' : 'Habilitar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingCabin(c)}
                      className="px-2 py-1 rounded-md border border-red-200 text-red-700 hover:bg-red-50 font-semibold"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* CUENTAS BANCARIAS */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-primary uppercase tracking-wider">
            Cuentas Receptoras del Abono 50%
          </h2>
          <button
            type="button"
            onClick={() => setShowBankModal(true)}
            className="inline-flex items-center gap-1.5 bg-primary-container hover:bg-primary text-white px-4 py-1.5 rounded-full text-xs font-bold shadow-xs transition-all"
          >
            <span className="material-symbols-outlined text-sm">add</span>
            <span>+ Agregar Cuenta Bancaria</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {bankAccounts.map((b) => (
            <div
              key={b.id}
              className="bg-white rounded-2xl p-5 shadow-xs border border-outline-variant/20 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-bold text-sm text-on-surface">{b.bankName}</h3>
                  <span className="text-xs text-on-surface-variant">
                    Cuenta {b.accountType} ({b.currency})
                  </span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                    b.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'
                  }`}
                >
                  {b.isActive ? 'Activa en App' : 'Pausada'}
                </span>
              </div>
              <div className="bg-surface-container-low p-3 rounded-xl flex items-center justify-between">
                <span className="mono font-bold text-sm">{b.accountNumber}</span>
                <button
                  type="button"
                  onClick={() => navigator.clipboard.writeText(b.accountNumber)}
                  className="text-xs text-primary font-semibold hover:underline"
                >
                  Copiar
                </button>
              </div>
              <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
                <span>{b.holderName}</span>
                <button
                  onClick={() => handleToggleBank(b)}
                  className="text-primary font-semibold hover:underline"
                >
                  {b.isActive ? 'Desactivar' : 'Activar'}
                </button>
              </div>
            </div>
          ))}

          {/* TARJETA BOTÓN QUE ABRE EL MODAL DE NUEVA CUENTA */}
          <button
            type="button"
            onClick={() => setShowBankModal(true)}
            className="bg-surface-container-low/70 hover:bg-surface-container-high rounded-2xl p-5 border border-dashed border-outline-variant flex flex-col items-center justify-center text-center gap-2 text-xs transition-all min-h-[160px]"
          >
            <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-primary shadow-2xs">
              <span className="material-symbols-outlined text-xl">add</span>
            </div>
            <div className="font-bold text-on-surface">+ Agregar Otra Cuenta Bancaria</div>
            <div className="text-[11px] text-on-surface-variant">
              Popular, BHD, Banreservas o Cuenta en USD
            </div>
          </button>
        </div>
      </section>

      {/* CATÁLOGO DE TRATAMIENTOS */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-bold text-primary uppercase tracking-wider">
              Catálogo de Procedimientos
            </h2>
            <div className="flex items-center bg-surface-container p-1 rounded-full text-[11px] shadow-2xs">
              {(
                [
                  ['ALL', `Todos (${treatments.length})`],
                  ['ACTIVE', `Habilitados (${activeTreatmentsCount})`],
                  ['INACTIVE', `Deshabilitados (${inactiveTreatmentsCount})`],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTreatmentFilter(k)}
                  className={`px-3 py-1 rounded-full font-semibold transition-all ${
                    treatmentFilter === k
                      ? 'bg-primary-container text-white shadow-2xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCategoryModal(true)}
              className="inline-flex items-center gap-1.5 bg-white border border-outline-variant/50 hover:border-primary text-primary px-3.5 py-1.5 rounded-full text-xs font-semibold shadow-2xs transition-all"
            >
              <span className="material-symbols-outlined text-sm">category</span>
              <span>+ Crear Categoría</span>
            </button>
            <button
              type="button"
              onClick={openNewTreatmentModal}
              className="inline-flex items-center gap-1.5 bg-primary-container hover:bg-primary text-white px-4 py-1.5 rounded-full text-xs font-bold shadow-xs transition-all"
            >
              <span className="material-symbols-outlined text-sm">add</span>
              <span>+ Nuevo Procedimiento</span>
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-outline-variant/20 shadow-xs overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low text-on-surface-variant mono text-[10px] uppercase">
                <th className="py-3 px-4">Procedimiento & Categoría</th>
                <th className="py-3 px-4 text-right">Tarifa Total</th>
                <th className="py-3 px-4 text-right">Pago para Agendar</th>
                <th className="py-3 px-4">Duración en Cabina</th>
                <th className="py-3 px-4 text-right">Estado & Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/15">
              {filteredTreatments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-on-surface-variant">
                    No hay procedimientos en este filtro.
                  </td>
                </tr>
              ) : (
                filteredTreatments.map((t) => (
                  <tr
                    key={t.id}
                    className={`hover:bg-surface-container-low/40 transition-opacity ${
                      !t.isActive ? 'opacity-65 bg-surface-container-low/30' : ''
                    }`}
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`font-bold ${
                            t.isActive ? 'text-on-surface' : 'text-on-surface-variant line-through'
                          }`}
                        >
                          {t.name}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-semibold">
                          {t.category}
                        </span>
                        {!t.isActive && (
                          <span className="px-2 py-0.5 rounded-full bg-gray-200 text-gray-700 text-[10px] font-bold">
                            Deshabilitado
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-on-surface-variant mt-0.5">
                        {t.description}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right mono font-bold">
                      RD$ {t.priceDop.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="mono font-bold text-primary">
                        RD${' '}
                        {Math.round(
                          t.priceDop * ((t.depositPercentage ?? 50) / 100)
                        ).toLocaleString()}
                      </div>
                      <span
                        className={`inline-block mt-0.5 px-2 py-0.2 rounded-full text-[9px] font-bold ${
                          t.depositPercentage === 100
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-primary/10 text-primary'
                        }`}
                      >
                        {t.depositPercentage === 100 ? '100% Completo' : '50% Anticipo'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">{t.durationMinutes} min en cabina</td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={t.isActive}
                          aria-label={t.isActive ? `Deshabilitar ${t.name}` : `Habilitar ${t.name}`}
                          title={t.isActive ? 'Habilitado — clic para deshabilitar' : 'Deshabilitado — clic para habilitar'}
                          onClick={() => handleToggleTreatment(t)}
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                            t.isActive ? 'bg-emerald-600' : 'bg-gray-300'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                              t.isActive ? 'translate-x-4' : 'translate-x-0.5'
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditTreatmentModal(t)}
                          className="px-2.5 py-1 rounded-lg border border-outline-variant/40 hover:border-primary text-primary text-[10px] font-bold transition-all"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTreatment(t)}
                          title="Eliminar procedimiento"
                          className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-[10px] font-bold transition-all"
                        >
                          <span className="material-symbols-outlined text-sm">delete</span>
                          <span>Eliminar</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* MODAL PARA CREAR NUEVA CUENTA BANCARIA */}
      {showBankModal && (
        <div className="fixed inset-0 bg-black/45 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddBank}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl flex flex-col gap-4 text-xs"
          >
            <div className="flex items-center justify-between border-b pb-2.5">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">account_balance</span>
                <h3 className="text-base font-bold text-on-surface">
                  + Agregar Cuenta Bancaria
                </h3>
              </div>
              <button type="button" onClick={() => setShowBankModal(false)}>
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="text-on-surface-variant font-medium">Institución Bancaria</label>
                <input
                  required
                  placeholder="Ej. Banco Popular, BHD, Banreservas, Scotiabank..."
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="mt-1 w-full border rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="text-on-surface-variant font-medium">Número de Cuenta</label>
                <input
                  required
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  className="mt-1 w-full border rounded-lg px-3 py-2 mono"
                />
              </div>
              <div>
                <label className="text-on-surface-variant font-medium">Tipo & Moneda</label>
                <div className="mt-1 flex gap-1.5">
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value)}
                    className="flex-1 border rounded-lg px-2 py-2"
                  >
                    <option value="Corriente">Corriente</option>
                    <option value="Ahorros">Ahorros</option>
                  </select>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as 'DOP' | 'USD')}
                    className="border rounded-lg px-2 py-2 font-bold"
                  >
                    <option value="DOP">DOP</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-on-surface-variant font-medium">Titular Registrado</label>
                <input
                  required
                  value={holderName}
                  onChange={(e) => setHolderName(e.target.value)}
                  className="mt-1 w-full border rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="text-on-surface-variant font-medium">Cédula / RNC</label>
                <input
                  required
                  value={holderDocument}
                  onChange={(e) => setHolderDocument(e.target.value)}
                  className="mt-1 w-full border rounded-lg px-3 py-2 mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowBankModal(false)}
                className="px-4 py-2 rounded-lg border"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-primary-container hover:bg-primary text-white font-bold"
              >
                Guardar Cuenta Bancaria
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL PARA CREAR / EDITAR PROCEDIMIENTO */}
      {showTreatmentModal && (
        <div className="fixed inset-0 bg-black/45 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddTreatment}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl flex flex-col gap-4 text-xs max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b pb-2.5">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">medical_services</span>
                <h3 className="text-base font-bold text-on-surface">
                  {editingTreatment
                    ? `Editar Procedimiento · ${editingTreatment.name}`
                    : '+ Nuevo Procedimiento Clínico'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowTreatmentModal(false);
                  setEditingTreatment(null);
                }}
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <div>
                <label className="text-on-surface-variant font-medium">
                  Nombre del Procedimiento
                </label>
                <input
                  required
                  autoFocus
                  placeholder="Ej. Perfilado Labial Russian Lips"
                  value={tName}
                  onChange={(e) => setTName(e.target.value)}
                  className="mt-1 w-full border rounded-lg px-3 py-2"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-on-surface-variant font-medium">Categoría</label>
                  <button
                    type="button"
                    onClick={() => setShowCategoryModal(true)}
                    className="text-[11px] font-bold text-primary hover:underline"
                  >
                    + Crear Nueva Categoría
                  </button>
                </div>
                <select
                  value={tCategory}
                  onChange={(e) => setTCategory(e.target.value)}
                  className="mt-1 w-full border rounded-lg px-3 py-2 font-semibold"
                >
                  {Array.from(
                    new Set([...categories.map((c) => c.name), ...(tCategory ? [tCategory] : [])])
                  ).map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-on-surface-variant font-medium">Descripción Clínica</label>
                <input
                  placeholder="Breve descripción del protocolo..."
                  value={tDesc}
                  onChange={(e) => setTDesc(e.target.value)}
                  className="mt-1 w-full border rounded-lg px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-on-surface-variant font-medium">Tarifa Total (RD$)</label>
                  <input
                    type="number"
                    required
                    value={tPrice}
                    onChange={(e) => setTPrice(Number(e.target.value))}
                    className="mt-1 w-full border rounded-lg px-3 py-2 mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-on-surface-variant font-medium">
                    Duración en Cabina (min)
                  </label>
                  <input
                    type="number"
                    required
                    value={tDuration}
                    onChange={(e) => setTDuration(Number(e.target.value))}
                    className="mt-1 w-full border rounded-lg px-3 py-2 mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-on-surface-variant font-medium">
                  Modalidad de Pago para Agendar
                </label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTDepositPercentage(50)}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      tDepositPercentage === 50
                        ? 'bg-primary-container text-white border-primary-container font-bold'
                        : 'bg-surface-container-low text-on-surface border-outline-variant/30'
                    }`}
                  >
                    <div>💉 Anticipo del 50%</div>
                    <div className="text-[10px] opacity-80">
                      RD$ {(tPrice * 0.5).toLocaleString()} al agendar
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTDepositPercentage(100)}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      tDepositPercentage === 100
                        ? 'bg-primary-container text-white border-primary-container font-bold'
                        : 'bg-surface-container-low text-on-surface border-outline-variant/30'
                    }`}
                  >
                    <div>🩺 Pago Completo 100%</div>
                    <div className="text-[10px] opacity-80">
                      RD$ {tPrice.toLocaleString()} (Consultas)
                    </div>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={savingTreatment}
                onClick={() => {
                  setShowTreatmentModal(false);
                  setEditingTreatment(null);
                }}
                className="px-4 py-2 rounded-lg border"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingTreatment}
                className="px-4 py-2 rounded-lg bg-primary-container hover:bg-primary text-white font-bold"
              >
                {savingTreatment
                  ? 'Guardando...'
                  : editingTreatment
                  ? '✓ Guardar Cambios'
                  : 'Guardar Procedimiento'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL PARA CREAR CATEGORÍAS DE PROCEDIMIENTOS */}
      {showCategoryModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCategory}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl flex flex-col gap-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">category</span>
                <h3 className="text-base font-bold text-on-surface">
                  Categorías de Procedimientos
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCategoryModal(false)}
                className="text-on-surface-variant hover:text-on-surface"
              >
                ✕
              </button>
            </div>

            <div>
              <label className="text-on-surface-variant font-medium">
                Categorías Activas ({categories.length})
              </label>
              <div className="mt-1.5 flex flex-wrap gap-1.5 bg-surface-container-low p-3 rounded-xl">
                {categories.map((c) => (
                  <span
                    key={c.id}
                    className="px-2.5 py-1 rounded-full bg-white border border-outline-variant/40 text-on-surface font-medium text-[11px]"
                  >
                    {c.name}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <label className="text-on-surface-variant font-medium">
                Nombre de la Nueva Categoría
              </label>
              <input
                required
                autoFocus
                placeholder="Ej. Hilos Tensores PDO, Láser & Rejuvenecimiento..."
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                className="mt-1 w-full border border-outline-variant/60 rounded-lg px-3 py-2"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCategoryModal(false)}
                className="px-4 py-2 rounded-lg border border-outline-variant/50 font-medium"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingCategory}
                className="px-4 py-2 rounded-lg bg-primary-container hover:bg-primary text-white font-bold shadow-xs"
              >
                {savingCategory ? 'Guardando...' : '+ Guardar Categoría'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL PARA CONFIRMAR ELIMINACIÓN O DESHABILITACIÓN DE PROCEDIMIENTO */}
      {deletingTreatment && (() => {
        const linkedCount = appointments.filter(
          (a) => a.treatmentId === deletingTreatment.id
        ).length;
        return (
          <div className="fixed inset-0 bg-black/45 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl flex flex-col gap-4 text-xs">
              <div className="flex items-center justify-between border-b pb-2.5">
                <div className="flex items-center gap-2">
                  <span
                    className={`material-symbols-outlined ${
                      linkedCount > 0 ? 'text-amber-600' : 'text-red-600'
                    }`}
                  >
                    {linkedCount > 0 ? 'warning' : 'delete_forever'}
                  </span>
                  <h3 className="text-base font-bold text-on-surface">
                    {linkedCount > 0
                      ? 'Procedimiento con Historial Clínico'
                      : 'Eliminar Procedimiento'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDeletingTreatment(null)}
                  className="text-on-surface-variant hover:text-on-surface"
                >
                  ✕
                </button>
              </div>

              <div className="bg-surface-container-low p-3.5 rounded-xl flex flex-col gap-1">
                <div className="font-bold text-sm text-on-surface">{deletingTreatment.name}</div>
                <div className="text-on-surface-variant">
                  {deletingTreatment.category} · RD${' '}
                  {deletingTreatment.priceDop.toLocaleString()}
                </div>
              </div>

              {linkedCount > 0 ? (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-amber-950 leading-relaxed">
                  Este procedimiento tiene <b>{linkedCount} cita(s) registrada(s)</b> en el
                  historial clínico y contable. Para no alterar expedientes ni cuadres de caja, no
                  puede eliminarse físicamente, pero puedes <b>deshabilitarlo</b> para ocultarlo de
                  inmediato en <b>+ Nueva Cita</b>.
                </div>
              ) : (
                <p className="text-on-surface-variant leading-relaxed">
                  ¿Estás seguro de eliminar permanentemente <b>{deletingTreatment.name}</b>? Esta
                  acción no afecta citas anteriores (tiene 0 citas asociadas) y no se puede
                  deshacer.
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={deletingBusy}
                  onClick={() => setDeletingTreatment(null)}
                  className="px-4 py-2 rounded-lg border border-outline-variant/50 font-medium"
                >
                  {linkedCount > 0 ? 'Cerrar' : 'Cancelar'}
                </button>

                {linkedCount === 0 ? (
                  <button
                    type="button"
                    disabled={deletingBusy}
                    onClick={handleConfirmDeleteTreatment}
                    className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold shadow-xs"
                  >
                    {deletingBusy ? 'Eliminando...' : '🗑️ Eliminar Permanentemente'}
                  </button>
                ) : (
                  deletingTreatment.isActive && (
                    <button
                      type="button"
                      disabled={deletingBusy}
                      onClick={handleDisableFromDeleteModal}
                      className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold shadow-xs"
                    >
                      {deletingBusy ? 'Deshabilitando...' : '⏸ Deshabilitar Procedimiento'}
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL PARA CREAR / EDITAR CABINA O CONSULTORIO */}
      {showCabinModal && (
        <div className="fixed inset-0 bg-black/45 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCabin}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl flex flex-col gap-4 text-xs"
          >
            <div className="flex items-center justify-between border-b pb-2.5">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">meeting_room</span>
                <h3 className="text-base font-bold text-on-surface">
                  {editingCabin ? `Editar ${editingCabin.name}` : '+ Nueva Cabina / Consultorio'}
                </h3>
              </div>
              <button type="button" onClick={() => setShowCabinModal(false)}>
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <div>
                <label className="text-on-surface-variant font-medium">
                  Nombre de la Cabina o Consultorio
                </label>
                <input
                  required
                  autoFocus
                  placeholder="Ej. Cabina 3 · Láser, Sala de Recuperación..."
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  className="mt-1 w-full border rounded-lg px-3 py-2 font-semibold"
                />
              </div>
              <div>
                <label className="text-on-surface-variant font-medium">
                  Descripción / Equipamiento (Opcional)
                </label>
                <input
                  placeholder="Ej. Cabina equipada para armonización e inyectables..."
                  value={cDesc}
                  onChange={(e) => setCDesc(e.target.value)}
                  className="mt-1 w-full border rounded-lg px-3 py-2"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                type="button"
                disabled={savingCabin}
                onClick={() => setShowCabinModal(false)}
                className="px-4 py-2 rounded-lg border font-medium"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingCabin}
                className="px-4 py-2 rounded-lg bg-primary-container hover:bg-primary text-white font-bold shadow-xs"
              >
                {savingCabin
                  ? 'Guardando...'
                  : editingCabin
                  ? '✓ Guardar Cambios'
                  : '+ Crear Cabina'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL PARA CONFIRMAR ELIMINACIÓN O DESHABILITACIÓN DE CABINA */}
      {deletingCabin && (() => {
        const linkedCount = appointments.filter(
          (a) => a.cabinName === deletingCabin.name
        ).length;
        return (
          <div className="fixed inset-0 bg-black/45 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl flex flex-col gap-4 text-xs">
              <div className="flex items-center justify-between border-b pb-2.5">
                <div className="flex items-center gap-2">
                  <span
                    className={`material-symbols-outlined ${
                      linkedCount > 0 ? 'text-amber-600' : 'text-red-600'
                    }`}
                  >
                    {linkedCount > 0 ? 'warning' : 'delete_forever'}
                  </span>
                  <h3 className="text-base font-bold text-on-surface">
                    {linkedCount > 0 ? 'Cabina con Citas Asociadas' : 'Eliminar Cabina'}
                  </h3>
                </div>
                <button type="button" onClick={() => setDeletingCabin(null)}>
                  ✕
                </button>
              </div>

              <div className="bg-surface-container-low p-3.5 rounded-xl">
                <div className="font-bold text-sm text-on-surface">{deletingCabin.name}</div>
                {deletingCabin.description && (
                  <div className="text-on-surface-variant mt-0.5">{deletingCabin.description}</div>
                )}
              </div>

              {linkedCount > 0 ? (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-amber-950 leading-relaxed">
                  <b>{deletingCabin.name}</b> tiene <b>{linkedCount} cita(s) asociada(s)</b>. Para
                  no alterar la trazabilidad histórica, puedes <b>deshabilitarla</b> para que no
                  pueda seleccionarse en nuevas citas.
                </div>
              ) : (
                <p className="text-on-surface-variant leading-relaxed">
                  ¿Estás seguro de eliminar permanentemente <b>{deletingCabin.name}</b>? No tiene
                  citas asociadas.
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={deletingCabinBusy}
                  onClick={() => setDeletingCabin(null)}
                  className="px-4 py-2 rounded-lg border font-medium"
                >
                  {linkedCount > 0 ? 'Cerrar' : 'Cancelar'}
                </button>
                {linkedCount === 0 ? (
                  <button
                    type="button"
                    disabled={deletingCabinBusy}
                    onClick={handleConfirmDeleteCabin}
                    className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold shadow-xs"
                  >
                    {deletingCabinBusy ? 'Eliminando...' : '🗑️ Eliminar Cabina'}
                  </button>
                ) : (
                  deletingCabin.isActive && (
                    <button
                      type="button"
                      disabled={deletingCabinBusy}
                      onClick={handleDisableCabinFromModal}
                      className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold shadow-xs"
                    >
                      {deletingCabinBusy ? 'Deshabilitando...' : '⏸ Deshabilitar Cabina'}
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
