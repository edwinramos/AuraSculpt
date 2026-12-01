import React, { useEffect, useState } from 'react';
import { api, AppointmentDto, CabinDto } from '../api';
import {
  formatAppointmentSlot,
  RescheduleAppointmentModal,
} from './ClinicViews';

interface Props {
  appointments: AppointmentDto[];
  cabins?: CabinDto[];
  onRefresh: () => Promise<void>;
  onOpenNewAppointment: () => void;
  onOpenPatientRecord: (patientId: string) => void;
}

export const AppointmentTrackingView: React.FC<Props> = ({
  appointments,
  cabins = [],
  onRefresh,
  onOpenNewAppointment,
  onOpenPatientRecord,
}) => {
  // Citas activas pendientes de validar su pago/abono inicial
  const unconfirmed = appointments.filter(
    (a) => a.status !== 'Cancelled' && !a.isDepositVerified
  );

  const [requirementFilter, setRequirementFilter] = useState<
    'ALL' | 'DEPOSIT_50' | 'FULL_100'
  >('ALL');
  const [cabinFilter, setCabinFilter] = useState<string>('ALL');

  const activeCabinNames = Array.from(
    new Set([
      ...(cabins.length > 0
        ? cabins.filter((c) => c.isActive).map((c) => c.name)
        : ['Consultorio', 'Cabina 1', 'Cabina 2']),
    ])
  );
  const filterCabinNames = Array.from(
    new Set([...activeCabinNames, ...appointments.map((a) => a.cabinName).filter(Boolean)])
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectingApptId, setInspectingApptId] = useState<string | null>(null);
  const [reschedulingAppt, setReschedulingAppt] = useState<AppointmentDto | null>(null);
  const [noteBank, setNoteBank] = useState('');
  const [noteReference, setNoteReference] = useState('');
  const [voucherPreview, setVoucherPreview] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // La imagen se descarga con fetch (no <img src>) para no exponer la sesión en la URL.
  useEffect(() => {
    if (!inspectingApptId) { setVoucherPreview(null); return; }
    const appt = appointments.find((a) => a.id === inspectingApptId);
    if (!appt?.hasUploadedVoucher) { setVoucherPreview(null); return; }

    let objectUrl: string | null = null;
    let cancelled = false;
    fetch(`/api/appointments/${appt.id}/voucher`)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('Sin comprobante'))))
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setVoucherPreview(objectUrl);
      })
      .catch(() => { if (!cancelled) setVoucherPreview(null); });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [inspectingApptId, appointments]);

  const openInspectModal = (a: AppointmentDto) => {
    setInspectingApptId(a.id);
    setNoteBank(a.depositBankName ?? '');
    setNoteReference(a.depositReference ?? '');
  };

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4500);
  };

  const handleAssignCabin = async (a: AppointmentDto, newCabin: string) => {
    if (!newCabin || newCabin === a.cabinName) return;
    try {
      await api.assignAppointmentCabin(a.id, newCabin);
    } catch {
      await api.rescheduleAppointment(a.id, a.scheduledAt, newCabin);
    }
    await onRefresh();
    notify(`Cita ${a.code} de ${a.patientName} asignada a ${newCabin}.`);
  };

  const pendingDeposit50Count = unconfirmed.filter((a) => a.balanceAmountDop > 0).length;
  const pendingFull100Count = unconfirmed.filter((a) => a.balanceAmountDop === 0).length;

  const filtered = unconfirmed.filter((a) => {
    if (requirementFilter === 'DEPOSIT_50' && a.balanceAmountDop <= 0) return false;
    if (requirementFilter === 'FULL_100' && a.balanceAmountDop > 0) return false;
    if (cabinFilter !== 'ALL' && a.cabinName !== cabinFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      a.patientName.toLowerCase().includes(q) ||
      a.patientDocumentId.toLowerCase().includes(q) ||
      a.code.toLowerCase().includes(q) ||
      a.treatmentName.toLowerCase().includes(q) ||
      a.depositBankName.toLowerCase().includes(q)
    );
  });

  const inspectingAppt = unconfirmed.find((a) => a.id === inspectingApptId) ?? null;

  const handleVerifyDeposit = async (
    a: AppointmentDto,
    customBank?: string,
    customRef?: string
  ) => {
    const bankTrim = customBank?.trim();
    const refTrim = customRef?.trim();
    await api.verifyDeposit(
      a.id,
      bankTrim || refTrim
        ? { depositBankName: bankTrim || undefined, depositReference: refTrim || undefined }
        : undefined
    );
    setInspectingApptId(null);
    await onRefresh();
    if (a.balanceAmountDop === 0) {
      notify(`Pago del 100% de ${a.patientName} confirmado. ¡Cita lista para atención en cabina!`);
    } else {
      notify(`Abono 50% de ${a.patientName} validado. ¡Cita lista para atención en cabina!`);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {toast && (
        <div className="bg-primary-container text-white px-4 py-3 rounded-xl shadow-md flex items-center justify-between text-xs font-medium">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-base">check_circle</span>
            <span>{toast}</span>
          </div>
          <button onClick={() => setToast(null)}>✕</button>
        </div>
      )}

      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-primary text-xs font-bold uppercase tracking-wider mb-1">
            <span className="material-symbols-outlined text-sm">pending_actions</span>
            <span>AuraSculpt Clinical Suite · Admisión y Validación Pre-Operatoria</span>
          </div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">
            Seguimiento de Citas (No Confirmadas)
          </h1>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Citas pendientes de validar su pago inicial (abono del 50% o pago completo 100%) para quedar listas para atención en cabina.
          </p>
        </div>

        <button
          onClick={onOpenNewAppointment}
          className="inline-flex items-center gap-1.5 bg-primary-container hover:bg-primary text-white px-4 py-2 rounded-full text-xs font-bold shadow-sm transition-all"
        >
          <span className="material-symbols-outlined text-base">add</span>
          <span>Nueva Cita en Seguimiento</span>
        </button>
      </div>

      {/* 3 KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          onClick={() => setRequirementFilter('ALL')}
          className={`bg-white p-4 rounded-2xl border shadow-xs cursor-pointer transition-all ${
            requirementFilter === 'ALL'
              ? 'border-primary ring-1 ring-primary/30'
              : 'border-outline-variant/20'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>Total en Seguimiento</span>
            <span className="material-symbols-outlined text-base text-primary">
              pending_actions
            </span>
          </div>
          <div className="text-2xl font-bold text-on-surface mt-1">
            {unconfirmed.length} Citas por Validar
          </div>
          <div className="text-[11px] text-on-surface-variant mt-0.5">
            Pendientes de validar pago inicial
          </div>
        </div>

        <div
          onClick={() =>
            setRequirementFilter(
              requirementFilter === 'DEPOSIT_50' ? 'ALL' : 'DEPOSIT_50'
            )
          }
          className={`bg-white p-4 rounded-2xl border shadow-xs cursor-pointer transition-all ${
            requirementFilter === 'DEPOSIT_50'
              ? 'border-secondary ring-1 ring-secondary/30'
              : 'border-outline-variant/20'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>Anticipos del 50%</span>
            <span className="material-symbols-outlined text-base text-secondary">
              account_balance_wallet
            </span>
          </div>
          <div className="text-2xl font-bold text-secondary mt-1">
            {pendingDeposit50Count} Procedimientos
          </div>
          <div className="text-[11px] text-on-surface-variant mt-0.5">
            Transferencias o pagos por verificar
          </div>
        </div>

        <div
          onClick={() =>
            setRequirementFilter(
              requirementFilter === 'FULL_100' ? 'ALL' : 'FULL_100'
            )
          }
          className={`bg-white p-4 rounded-2xl border shadow-xs cursor-pointer transition-all ${
            requirementFilter === 'FULL_100'
              ? 'border-primary ring-1 ring-primary/30'
              : 'border-outline-variant/20'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>Pagos Completos (100%)</span>
            <span className="material-symbols-outlined text-base text-primary">payments</span>
          </div>
          <div className="text-2xl font-bold text-primary mt-1">
            {pendingFull100Count} Consultas
          </div>
          <div className="text-[11px] text-on-surface-variant mt-0.5">
            Evaluaciones o citas de pago único
          </div>
        </div>
      </div>

      {/* BARRA DE FILTROS Y BUSCADOR */}
      <div className="bg-white p-3.5 rounded-2xl border border-outline-variant/20 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
        <div className="relative flex-1 max-w-md">
          <span className="material-symbols-outlined text-base text-on-surface-variant absolute left-3 top-2">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por paciente, cédula, código, procedimiento o banco..."
            className="w-full pl-9 pr-3 py-1.5 rounded-full bg-surface-container-low border border-outline-variant/30 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-surface-container-low p-1 rounded-full">
            {(
              [
                ['ALL', `Todas (${unconfirmed.length})`],
                ['DEPOSIT_50', `Abono 50% (${pendingDeposit50Count})`],
                ['FULL_100', `Pago 100% (${pendingFull100Count})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setRequirementFilter(k)}
                className={`px-3 py-1 rounded-full font-medium transition-all ${
                  requirementFilter === k
                    ? 'bg-primary-container text-white shadow-2xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={cabinFilter}
            onChange={(e) => setCabinFilter(e.target.value)}
            className="border border-outline-variant/40 rounded-full px-3 py-1.5 bg-surface-container-low font-medium"
          >
            <option value="ALL">Todas las Cabinas</option>
            {filterCabinNames.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* TABLA DE SEGUIMIENTO DE CITAS */}
      <div className="bg-white rounded-2xl border border-outline-variant/20 shadow-xs overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center flex flex-col items-center gap-2">
            <span className="material-symbols-outlined text-3xl text-emerald-600">
              verified
            </span>
            <div className="text-sm font-bold text-on-surface">
              No hay citas pendientes con estos filtros
            </div>
            <p className="text-xs text-on-surface-variant">
              Todas las citas aprobadas ya se encuentran disponibles en Agenda & Citas.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-container-low text-on-surface-variant mono text-[10px] uppercase tracking-wider">
                  <th className="py-3.5 px-4">Cita & Horario</th>
                  <th className="py-3.5 px-4">Paciente</th>
                  <th className="py-3.5 px-4">Procedimiento & Tarifa</th>
                  <th className="py-3.5 px-4">Pago / Anticipo Requerido</th>
                  <th className="py-3.5 px-4 text-right">Gestión</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/15">
                {filtered.map((a) => {
                  const slotLabel = formatAppointmentSlot(a.scheduledAt).fullLabel;
                  return (
                    <tr key={a.id} className="hover:bg-surface-container-low/40 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="mono font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
                            {a.code}
                          </span>
                          {a.status !== 'Completed' && a.status !== 'Cancelled' ? (
                            <select
                              value={a.cabinName}
                              onChange={(e) => handleAssignCabin(a, e.target.value)}
                              title="Asignar cabina o consultorio"
                              className="px-2 py-0.5 rounded bg-surface-container border border-outline-variant/30 text-[10px] font-semibold cursor-pointer hover:border-primary"
                            >
                              {Array.from(new Set([a.cabinName, ...activeCabinNames])).map(
                                (cab) => (
                                  <option key={cab} value={cab}>
                                    🚪 {cab}
                                  </option>
                                )
                              )}
                            </select>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-surface-container text-[10px] font-semibold">
                              {a.cabinName}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="mono text-[11px] text-on-surface-variant">
                            {slotLabel}
                          </span>
                          {a.status !== 'Completed' && a.status !== 'Cancelled' && (
                            <button
                              type="button"
                              onClick={() => setReschedulingAppt(a)}
                              className="text-[10px] font-bold text-primary hover:underline"
                            >
                              📅 Cambiar
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => onOpenPatientRecord(a.patientId)}
                          className="font-bold text-on-surface hover:text-primary hover:underline text-left"
                        >
                          {a.patientName}
                        </button>
                        <div className="mono text-[10px] text-on-surface-variant mt-0.5">
                          Céd: {a.patientDocumentId}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-on-surface">{a.treatmentName}</div>
                        <div className="mono text-[11px] text-on-surface-variant mt-0.5">
                          Total: RD$ {a.totalPriceDop.toLocaleString()}
                        </div>
                      </td>

                      {/* REQUISITO 1: ABONO 50% O PAGO 100% */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-1.5">
                            <span className="mono font-bold text-on-surface">
                              RD$ {a.depositAmountDop.toLocaleString()}
                            </span>
                            <span className="px-1.5 py-0.2 rounded bg-surface-container text-[9px] font-bold">
                              {a.balanceAmountDop === 0 ? '100%' : '50%'}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                a.isDepositVerified
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              {a.isDepositVerified ? '✓ Verificado' : '⏳ Pendiente'}
                            </span>
                          </div>
                          <div className="mono text-[10px] text-on-surface-variant">
                            {a.depositBankName
                              ? `${a.depositBankName}${
                                  a.depositReference ? ` · ${a.depositReference}` : ''
                                }`
                              : a.isDepositVerified
                              ? 'Pago confirmado en recepción'
                              : 'Pendiente de recibir pago'}
                          </div>
                          {!a.isDepositVerified && (
                            <button
                              type="button"
                              onClick={() => handleVerifyDeposit(a)}
                              className="w-fit mt-0.5 px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold"
                            >
                              {a.balanceAmountDop === 0
                                ? '✓ Confirmar Pago Recibido'
                                : '✓ Validar Abono 50%'}
                            </button>
                          )}
                        </div>
                      </td>

                      {/* ACCIONES */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {a.hasUploadedVoucher && (
                            <span
                              title="Comprobante adjunto por el paciente"
                              className="material-symbols-outlined text-sm text-primary"
                            >
                              image
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => openInspectModal(a)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-outline-variant/50 hover:border-primary text-primary font-semibold"
                          >
                            <span className="material-symbols-outlined text-sm">visibility</span>
                            <span>Revisar</span>
                          </button>
                          <a
                            href={a.whatsAppDirectUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-semibold"
                          >
                            <span className="material-symbols-outlined text-sm">chat</span>
                            <span>wa.me</span>
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL DE REVISIÓN INTEGRAL (VOUCHER + ANALÍTICAS AMADITA) */}
      {inspectingAppt && (
        <div className="fixed inset-0 bg-black/45 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl flex flex-col gap-5 text-xs max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b pb-3">
              <div>
                <div className="mono text-[11px] text-primary font-bold">
                  SEGUIMIENTO PRE-CITA · {inspectingAppt.code} · {inspectingAppt.cabinName}
                </div>
                <h3 className="text-lg font-bold text-on-surface">
                  {inspectingAppt.patientName} — {inspectingAppt.treatmentName}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {inspectingAppt.status !== 'Completed' &&
                  inspectingAppt.status !== 'Cancelled' && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-on-surface-variant font-semibold">
                        Cabina:
                      </span>
                      <select
                        value={inspectingAppt.cabinName}
                        onChange={(e) => handleAssignCabin(inspectingAppt, e.target.value)}
                        className="border border-outline-variant/50 rounded-lg px-2.5 py-1 font-bold text-primary bg-surface-container-low"
                      >
                        {Array.from(
                          new Set([inspectingAppt.cabinName, ...activeCabinNames])
                        ).map((cab) => (
                          <option key={cab} value={cab}>
                            {cab}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                <button
                  type="button"
                  onClick={() => setInspectingApptId(null)}
                  className="w-8 h-8 rounded-full border flex items-center justify-center font-bold"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* SECCIÓN 1: CONFIRMACIÓN DE PAGO / ANTICIPO */}
            <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/20 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm text-on-surface">
                  {inspectingAppt.balanceAmountDop === 0
                    ? '1. Confirmación de Pago Completo (100%)'
                    : '1. Confirmación de Anticipo del 50%'}
                  {inspectingAppt.depositBankName ? ` · ${inspectingAppt.depositBankName}` : ''}
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                    inspectingAppt.isDepositVerified
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {inspectingAppt.isDepositVerified ? '✓ Verificado' : 'Pendiente de Validar'}
                </span>
              </div>
              <div className="text-on-surface-variant">
                {inspectingAppt.balanceAmountDop === 0 ? (
                  <>
                    Monto total a recibir:{' '}
                    <b>RD$ {inspectingAppt.depositAmountDop.toLocaleString()}</b> (Pago 100%
                    requerido para pasar a Agenda).
                  </>
                ) : (
                  <>
                    Monto requerido: <b>RD$ {inspectingAppt.depositAmountDop.toLocaleString()}</b>{' '}
                    (50% de RD$ {inspectingAppt.totalPriceDop.toLocaleString()}).
                    {inspectingAppt.depositReference ? (
                      <>
                        {' '}
                        · Referencia:{' '}
                        <span className="mono font-semibold">
                          {inspectingAppt.depositReference}
                        </span>
                      </>
                    ) : null}
                  </>
                )}
              </div>
              {!inspectingAppt.isDepositVerified && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <div>
                    <label className="text-[11px] text-on-surface-variant font-medium">
                      Banco de origen / Medio (Opcional)
                    </label>
                    <input
                      type="text"
                      value={noteBank}
                      onChange={(e) => setNoteBank(e.target.value)}
                      placeholder="Ej. Popular, BHD, Banreservas, Qik, Efectivo..."
                      className="mt-1 w-full bg-white border rounded-lg px-3 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-on-surface-variant font-medium">
                      No. Referencia / Comprobante (Opcional)
                    </label>
                    <input
                      type="text"
                      value={noteReference}
                      onChange={(e) => setNoteReference(e.target.value)}
                      placeholder="Ej. TF-9981 o S/R"
                      className="mt-1 w-full bg-white border rounded-lg px-3 py-1.5 mono"
                    />
                  </div>
                </div>
              )}
            </div>

            {inspectingAppt.hasUploadedVoucher && (
              <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/20 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="font-bold text-sm text-on-surface">
                    2. Comprobante enviado por el paciente
                  </div>
                  {voucherPreview && (
                    <a
                      href={voucherPreview}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-primary font-semibold hover:underline"
                    >
                      <span className="material-symbols-outlined text-sm">open_in_new</span>
                      Abrir imagen
                    </a>
                  )}
                </div>
                {voucherPreview ? (
                  <img
                    src={voucherPreview}
                    alt={`Comprobante de ${inspectingAppt.patientName}`}
                    className="mt-1 max-h-64 w-full object-contain rounded-lg border border-outline-variant/40 bg-white"
                  />
                ) : (
                  <div className="mt-1 text-[11px] text-on-surface-variant">Cargando comprobante…</div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t">
              <button
                type="button"
                onClick={() => setInspectingApptId(null)}
                className="px-4 py-2 rounded-lg border font-medium"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => handleVerifyDeposit(inspectingAppt, noteBank, noteReference)}
                className="bg-primary-container hover:bg-primary text-white px-5 py-2.5 rounded-xl font-bold shadow-sm"
              >
                {inspectingAppt.balanceAmountDop === 0
                  ? '✓ Confirmar Pago (100%) y Dejar Lista para Cabina'
                  : '✓ Validar Abono (50%) y Dejar Lista para Cabina'}
              </button>
            </div>
          </div>
        </div>
      )}

      {reschedulingAppt && (
        <RescheduleAppointmentModal
          appointment={reschedulingAppt}
          cabins={cabins}
          onClose={() => setReschedulingAppt(null)}
          onSaved={async (updated) => {
            setReschedulingAppt(null);
            await onRefresh();
            notify(
              `Cita ${updated.code} reprogramada para ${
                formatAppointmentSlot(updated.scheduledAt).fullLabel
              } (${updated.cabinName}).`
            );
          }}
        />
      )}
    </div>
  );
};
