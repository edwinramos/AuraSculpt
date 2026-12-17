import React, { useEffect, useState } from 'react';
import { api, AppointmentDto, CabinDto, ClinicSettingsDto, DEFAULT_CLINIC_SETTINGS, MedicalSupplyDto } from '../api';
import {
  formatAppointmentSlot,
  RescheduleAppointmentModal,
  toLocalDateTimeInputs,
} from './ClinicViews';

export interface AgendaCalendarViewProps {
  appointments: AppointmentDto[];
  supplies: MedicalSupplyDto[];
  cabins?: CabinDto[];
  clinicSettings?: ClinicSettingsDto;
  focusedAppointmentId?: string | null;
  onRefresh: () => Promise<void>;
  onOpenNewAppointment: () => void;
  onOpenPatientRecord: (patientId: string) => void;
  onScheduleProcedureForPatient?: (patientId: string) => void;
  onGoToSeguimiento?: () => void;
}

type ViewMode = 'dia' | 'semana' | 'mes' | 'lista';
type CabinFilter = string;
type PaymentStage = 'scheduled' | 'deposit50' | 'paid100';
type PaymentFilter = 'all' | 'confirmed' | 'deposit50' | 'paid100';

function getPaymentStage(a: AppointmentDto): PaymentStage {
  if (a.isBalancePaid || (a.isDepositVerified && a.balanceAmountDop <= 0)) return 'paid100';
  if (a.isDepositVerified) return 'deposit50';
  return 'scheduled';
}

function hasPaymentConfirmed(a: AppointmentDto): boolean {
  return getPaymentStage(a) !== 'scheduled';
}

const DEFAULT_CABIN_NAMES = ['Consultorio', 'Cabina 1', 'Cabina 2'];
const WEEKDAY_LABELS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function parseLocalDate(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function toYmd(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addDays(ymd: string, delta: number): string {
  const d = parseLocalDate(ymd);
  d.setDate(d.getDate() + delta);
  return toYmd(d);
}

function addMonths(ymd: string, delta: number): string {
  const d = parseLocalDate(ymd);
  d.setMonth(d.getMonth() + delta);
  return toYmd(d);
}

function getWeekDays(anchorYmd: string): Date[] {
  const anchor = parseLocalDate(anchorYmd);
  const mondayOffset = (anchor.getDay() + 6) % 7;
  const monday = new Date(anchor);
  monday.setDate(anchor.getDate() - mondayOffset);
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    return day;
  });
}

function getMonthCells(anchorYmd: string): { date: Date; ymd: string; inMonth: boolean }[] {
  const anchor = parseLocalDate(anchorYmd);
  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, month, 1 - startOffset);
  const lastDay = new Date(year, month + 1, 0);
  const totalCells = startOffset + lastDay.getDate() > 35 ? 42 : 35;

  return Array.from({ length: totalCells }, (_, i) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + i);
    return {
      date,
      ymd: toYmd(date),
      inMonth: date.getMonth() === month,
    };
  });
}

function formatHourLabel(hour: number): string {
  const suffix = hour >= 12 ? 'p. m.' : 'a. m.';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${String(h12).padStart(2, '0')}:00 ${suffix}`;
}

export const AgendaCalendarView: React.FC<AgendaCalendarViewProps> = ({
  appointments,
  supplies,
  cabins = [],
  clinicSettings = DEFAULT_CLINIC_SETTINGS,
  focusedAppointmentId,
  onRefresh,
  onOpenNewAppointment,
  onOpenPatientRecord,
  onScheduleProcedureForPatient,
  onGoToSeguimiento,
}) => {
  const activeAppointments = appointments.filter((a) => a.status !== 'Cancelled');

  const todayYmd = toLocalDateTimeInputs().date;

  const focusedAppt = focusedAppointmentId
    ? activeAppointments.find((a) => a.id === focusedAppointmentId)
    : undefined;

  const [selectedDate, setSelectedDate] = useState<string>(
    focusedAppt ? toLocalDateTimeInputs(focusedAppt.scheduledAt).date : todayYmd
  );
  const [viewMode, setViewMode] = useState<ViewMode>('dia');
  const [showAllDates, setShowAllDates] = useState<boolean>(false);
  const [cabinFilter, setCabinFilter] = useState<CabinFilter>('all');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('confirmed');
  const [managedApptId, setManagedApptId] = useState<string | null>(
    focusedAppointmentId ?? null
  );
  const [completingAppt, setCompletingAppt] = useState<AppointmentDto | null>(null);
  const [reschedulingAppt, setReschedulingAppt] = useState<AppointmentDto | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'CardPos' | 'Cash' | 'BankTransfer'>('CardPos');
  const [supplyLines, setSupplyLines] = useState<
    { key: string; medicalSupplyId: string; quantityUsed: number }[]
  >([]);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!focusedAppointmentId) return;
    setManagedApptId(focusedAppointmentId);
    const target = activeAppointments.find((a) => a.id === focusedAppointmentId);
    if (target) {
      setSelectedDate(toLocalDateTimeInputs(target.scheduledAt).date);
      setShowAllDates(false);
    }
  }, [focusedAppointmentId]);

  const weekDays = getWeekDays(selectedDate);
  const weekYmds = new Set(weekDays.map(toYmd));
  const selectedAnchor = parseLocalDate(selectedDate);
  const selectedYear = selectedAnchor.getFullYear();
  const selectedMonth = selectedAnchor.getMonth();

  // Filtrado por período seleccionado (por defecto: solo citas de Hoy)
  const periodAppointments = activeAppointments
    .filter((a) => {
      if (showAllDates) return true;
      const ymd = toLocalDateTimeInputs(a.scheduledAt).date;
      if (viewMode === 'dia' || viewMode === 'lista') {
        return ymd === selectedDate;
      }
      if (viewMode === 'semana') {
        return weekYmds.has(ymd);
      }
      const d = new Date(a.scheduledAt);
      return d.getFullYear() === selectedYear && d.getMonth() === selectedMonth;
    })
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());

  const periodByCabin = periodAppointments.filter(
    (a) => cabinFilter === 'all' || a.cabinName === cabinFilter
  );

  const filtered = periodByCabin
    .filter(hasPaymentConfirmed)
    .filter((a) => paymentFilter === 'all' || paymentFilter === 'confirmed' || getPaymentStage(a) === paymentFilter);

  const managedAppt = activeAppointments.find((a) => a.id === managedApptId) ?? null;

  const confirmedCount = periodByCabin.filter(hasPaymentConfirmed).length;
  const scheduledCount = periodByCabin.filter((a) => getPaymentStage(a) === 'scheduled').length;
  const deposit50Count = periodByCabin.filter((a) => getPaymentStage(a) === 'deposit50').length;
  const paid100Count = periodByCabin.filter((a) => getPaymentStage(a) === 'paid100').length;
  const inCabinCount = periodByCabin.filter((a) => a.status === 'InAnesthesia').length;
  const completedCount = periodByCabin.filter((a) => a.status === 'Completed').length;

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const handleStartAnesthesia = async (id: string) => {
    await api.startAnesthesia(id);
    await onRefresh();
    notify('Paciente pasó a estado: En Preparación en cabina.');
  };

  const handleVerifyDeposit = async (id: string) => {
    await api.verifyDeposit(id);
    await onRefresh();
    notify('Pago verificado y cita confirmada.');
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingAppt) return;

    const suppliesToConsume = supplyLines
      .filter((l) => l.medicalSupplyId && l.quantityUsed > 0)
      .map((l) => ({ medicalSupplyId: l.medicalSupplyId, quantityUsed: l.quantityUsed }));

    if (suppliesToConsume.length === 0) {
      notify('Selecciona al menos un insumo aplicado.');
      return;
    }

    await api.completeAppointment(
      completingAppt.id,
      paymentMethod,
      suppliesToConsume
    );
    setCompletingAppt(null);
    setSupplyLines([]);
    await onRefresh();
    notify('Procedimiento completado, saldo liquidado y vial descontado del refrigerador.');
  };

  const addSupplyLine = () => {
    setSupplyLines((prev) => [
      ...prev,
      {
        key: `${Date.now()}-${prev.length}`,
        medicalSupplyId: supplies[0]?.id ?? '',
        quantityUsed: 1,
      },
    ]);
  };

  const removeSupplyLine = (key: string) => {
    setSupplyLines((prev) => prev.filter((l) => l.key !== key));
  };

  const updateSupplyLine = (key: string, patch: Partial<{ medicalSupplyId: string; quantityUsed: number }>) => {
    setSupplyLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const handleFinishEvaluationAndScheduleProcedure = async (a: AppointmentDto) => {
    await api.completeAppointment(a.id, 'BankTransfer', []);
    await onRefresh();
    notify(`Evaluación de ${a.patientName} completada. Abriendo modal para agendar su procedimiento...`);
    onScheduleProcedureForPatient?.(a.patientId);
  };

  const handleAssignCabin = async (a: AppointmentDto, newCabin: string) => {
    if (!newCabin || newCabin === a.cabinName) return;
    try {
      await api.assignAppointmentCabin(a.id, newCabin);
    } catch {
      await api.rescheduleAppointment(a.id, a.scheduledAt, newCabin);
    }
    await onRefresh();
    notify(`Cita ${a.code} asignada a ${newCabin}.`);
  };

  const activeCabinNames =
    cabins.length > 0
      ? cabins.filter((c) => c.isActive).map((c) => c.name)
      : [...DEFAULT_CABIN_NAMES];
  const dynamicCabins = Array.from(
    new Set([
      ...activeCabinNames,
      ...periodAppointments.map((a) => a.cabinName).filter(Boolean),
    ])
  );

  const handleStepPeriod = (direction: -1 | 1) => {
    setShowAllDates(false);
    if (viewMode === 'semana') {
      setSelectedDate(addDays(selectedDate, 7 * direction));
    } else if (viewMode === 'mes') {
      setSelectedDate(addMonths(selectedDate, direction));
    } else {
      setSelectedDate(addDays(selectedDate, direction));
    }
  };

  const periodLabel = (() => {
    if (showAllDates) return 'Todas las fechas agendadas';
    if (viewMode === 'semana') {
      const start = weekDays[0].toLocaleDateString('es-DO', { day: 'numeric', month: 'short' });
      const end = weekDays[6].toLocaleDateString('es-DO', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      return `Semana del ${start} al ${end}`;
    }
    if (viewMode === 'mes') {
      const m = selectedAnchor.toLocaleDateString('es-DO', { month: 'long', year: 'numeric' });
      return m.charAt(0).toUpperCase() + m.slice(1);
    }
    const dayStr = selectedAnchor.toLocaleDateString('es-DO', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    return dayStr.charAt(0).toUpperCase() + dayStr.slice(1);
  })();

  const dayColumns = cabinFilter === 'all' ? dynamicCabins : [cabinFilter];
  const dayHours = Array.from(
    new Set([
      8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
      ...filtered.map((a) => new Date(a.scheduledAt).getHours()),
    ])
  ).sort((a, b) => a - b);

  const monthCells = getMonthCells(selectedDate);

  const renderStatusBorder = (a: AppointmentDto) => {
    if (a.status === 'Completed') return 'border-l-emerald-600 bg-emerald-50/60';
    if (a.status === 'InAnesthesia') return 'border-l-amber-500 bg-amber-50/80';
    const stage = getPaymentStage(a);
    if (stage === 'scheduled') return 'border-l-amber-600 bg-amber-50/45';
    if (stage === 'deposit50') return 'border-l-sky-600 bg-sky-50/55';
    return 'border-l-primary bg-primary/5';
  };

  const renderPaymentBadge = (a: AppointmentDto) => {
    const stage = getPaymentStage(a);
    if (stage === 'scheduled') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 text-amber-900">
          ⏳ Agendada · Sin Pago
        </span>
      );
    }
    if (stage === 'deposit50') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-sky-100 text-sky-900">
          💳 Abonada 50%
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-800">
        ✓ Pago 100%
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {toast && (
        <div className="bg-primary-container text-white px-4 py-3 rounded-xl shadow-md flex items-center justify-between text-xs font-medium">
          <span>✓ {toast}</span>
          <button type="button" onClick={() => setToast(null)}>
            ✕
          </button>
        </div>
      )}

      {/* HEADER */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex flex-col gap-1 max-w-2xl">
          <div className="flex items-center gap-1.5 text-primary mono text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-primary animate-ping"></span>
            <span className="tracking-widest uppercase">
              Calendario Operativo · {clinicSettings.clinicName}{clinicSettings.directorName ? ` · ${clinicSettings.directorName}` : ''}
            </span>
          </div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">Agenda</h1>
          <p className="text-xs text-on-surface-variant">
            Calendario operativo con citas agendadas (pendientes de pago), abonadas al 50% y con pago completo (100%). Por defecto muestra la agenda de hoy.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenNewAppointment}
            className="flex items-center gap-1.5 bg-primary-container hover:bg-primary text-white px-4 py-2 rounded-full text-xs font-semibold shadow-sm transition-all"
          >
            <span className="material-symbols-outlined text-base">add</span>
            <span>Nueva Cita</span>
          </button>
        </div>
      </section>

      {/* BARRA DE NAVEGACIÓN DE CALENDARIO & FILTROS DE FECHA */}
      <section className="bg-white rounded-2xl p-4 border border-outline-variant/20 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSelectedDate(todayYmd);
              if (showAllDates) setViewMode('dia');
              setShowAllDates(false);
            }}
            className={`px-3 py-1.5 rounded-full font-semibold border transition-all ${
              !showAllDates && selectedDate === todayYmd
                ? 'bg-primary/10 text-primary border-primary/30'
                : 'bg-surface-container-low text-on-surface-variant border-outline-variant/30 hover:text-on-surface hover:border-primary/40'
            }`}
          >
            Hoy
          </button>

          <div className="inline-flex items-center bg-surface-container-low rounded-full border border-outline-variant/30 p-0.5">
            <button
              type="button"
              onClick={() => handleStepPeriod(-1)}
              title="Período anterior"
              className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white text-on-surface font-bold"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={() => handleStepPeriod(1)}
              title="Período siguiente"
              className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white text-on-surface font-bold"
            >
              ▶
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-on-surface">{periodLabel}</span>
            {!showAllDates && viewMode !== 'mes' && viewMode !== 'semana' && selectedDate === todayYmd && (
              <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary mono text-[10px] font-bold">
                HOY
              </span>
            )}
          </div>

          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              if (!e.target.value) return;
              setSelectedDate(e.target.value);
              if (showAllDates) setViewMode('dia');
              setShowAllDates(false);
            }}
            className="border border-outline-variant/40 rounded-full px-3 py-1 mono text-xs bg-surface-container-low/60 font-semibold"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 bg-surface-container-low p-1 rounded-full">
            {(
              [
                ['dia', 'Día'],
                ['semana', 'Semana'],
                ['mes', 'Mes'],
                ['lista', 'Lista'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setShowAllDates(false);
                  setViewMode(k);
                }}
                className={`px-3 py-1 rounded-full font-semibold transition-all ${
                  !showAllDates && viewMode === k
                    ? 'bg-primary-container text-white shadow-2xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setShowAllDates(true);
                setViewMode('lista');
              }}
              className={`px-3 py-1 rounded-full font-semibold transition-all ${
                showAllDates
                  ? 'bg-primary-container text-white shadow-2xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Todas ({confirmedCount})
            </button>
          </div>

          <div className="flex items-center bg-surface-container p-1 rounded-full flex-wrap">
            <span
              className="material-symbols-outlined text-sm text-on-surface-variant pl-2 pr-1"
              title="Filtrar por cabina"
            >
              meeting_room
            </span>
            {(['all', ...dynamicCabins] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCabinFilter(c)}
                className={`px-2.5 py-1 rounded-full font-medium transition-all ${
                  cabinFilter === c
                    ? 'bg-white text-primary shadow-xs font-bold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {c === 'all' ? 'Todas' : c}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 4 KPI CARDS (FILTROS: TOTAL CON PAGO CONFIRMADO / SEGUIMIENTO / 50% / 100%) */}
      <section className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div
          onClick={() => setPaymentFilter('confirmed')}
          className={`bg-white rounded-xl p-4 shadow-xs border flex flex-col justify-between gap-2 cursor-pointer transition-all ${
            paymentFilter === 'all' || paymentFilter === 'confirmed'
              ? 'border-primary ring-1 ring-primary/30'
              : 'border-outline-variant/20 hover:border-primary'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="mono text-[10px] uppercase tracking-wider text-on-surface-variant">
              Total con Pago Confirmado
            </span>
            <span className="material-symbols-outlined text-primary text-lg">event_available</span>
          </div>
          <div>
            <span className="text-2xl font-bold text-on-surface">
              {confirmedCount} En Agenda
            </span>
            <div className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-medium">
              <span>
                {inCabinCount > 0
                  ? `${inCabinCount} en preparación · ${completedCount} completadas`
                  : `${completedCount} completadas`}
              </span>
            </div>
          </div>
        </div>

        <div
          onClick={onGoToSeguimiento}
          className="bg-white rounded-xl p-4 shadow-xs border flex flex-col justify-between gap-2 cursor-pointer transition-all border-outline-variant/20 hover:border-amber-500"
          title="Ir a Seguimiento de Citas"
        >
          <div className="flex items-center justify-between">
            <span className="mono text-[10px] uppercase tracking-wider text-on-surface-variant">
              En Seguimiento (Sin Pago)
            </span>
            <span className="material-symbols-outlined text-amber-600 text-lg">pending_actions</span>
          </div>
          <div>
            <span className="text-2xl font-bold text-amber-800">{scheduledCount} Sin Abono</span>
            <div className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[11px] font-medium">
              <span>⏳ Validar pago inicial</span>
            </div>
          </div>
        </div>

        <div
          onClick={() => setPaymentFilter(paymentFilter === 'deposit50' ? 'all' : 'deposit50')}
          className={`bg-white rounded-xl p-4 shadow-xs border flex flex-col justify-between gap-2 cursor-pointer transition-all ${
            paymentFilter === 'deposit50'
              ? 'border-sky-600 ring-1 ring-sky-500/30'
              : 'border-outline-variant/20 hover:border-sky-500'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="mono text-[10px] uppercase tracking-wider text-on-surface-variant">
              Abonadas (50%)
            </span>
            <span className="material-symbols-outlined text-sky-700 text-lg">payments</span>
          </div>
          <div>
            <span className="text-2xl font-bold text-sky-900">
              {deposit50Count} Abonadas 50%
            </span>
            <div className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-800 text-[11px] font-medium">
              <span>💳 Anticipo OK · Saldo en cabina</span>
            </div>
          </div>
        </div>

        <div
          onClick={() => setPaymentFilter(paymentFilter === 'paid100' ? 'all' : 'paid100')}
          className={`bg-white rounded-xl p-4 shadow-xs border flex flex-col justify-between gap-2 cursor-pointer transition-all ${
            paymentFilter === 'paid100'
              ? 'border-emerald-600 ring-1 ring-emerald-500/30'
              : 'border-outline-variant/20 hover:border-emerald-500'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="mono text-[10px] uppercase tracking-wider text-on-surface-variant">
              Pago Completo (100%)
            </span>
            <span className="material-symbols-outlined text-emerald-700 text-lg">task_alt</span>
          </div>
          <div>
            <span className="text-2xl font-bold text-emerald-800">
              {paid100Count} Pago Completo
            </span>
            <div className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium">
              <span>✓ 100% cubierto / liquidado</span>
            </div>
          </div>
        </div>
      </section>

      {/* AVISO AMIGABLE CUANDO NO HAY CITAS PARA LA FECHA */}
      {filtered.length === 0 && (
        <div className="bg-white rounded-2xl p-6 border border-outline-variant/20 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-3xl text-primary/70">event_busy</span>
            <div>
              <div className="font-bold text-sm text-on-surface">
                No hay citas en agenda para {showAllDates ? 'este filtro' : periodLabel}
              </div>
              <p className="text-on-surface-variant mt-0.5">
                {activeAppointments.length > 0
                  ? `Tienes ${activeAppointments.length} cita(s) agendada(s) en otras fechas o estados. Puedes ver el calendario mensual o mostrar todas.`
                  : 'Crea una nueva cita con el botón Nueva Cita para comenzar la agenda.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeAppointments.length > 0 && !showAllDates && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setShowAllDates(false);
                    setViewMode('mes');
                  }}
                  className="px-3.5 py-2 rounded-full border border-outline-variant/50 hover:border-primary text-primary font-bold"
                >
                  Ver Calendario del Mes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAllDates(true);
                    setViewMode('lista');
                  }}
                  className="px-3.5 py-2 rounded-full bg-surface-container hover:bg-primary hover:text-white font-bold transition-all"
                >
                  Ver Todas ({activeAppointments.length})
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onOpenNewAppointment}
              className="px-4 py-2 rounded-full bg-primary-container text-white font-bold"
            >
              + Nueva Cita
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODO 1: CALENDARIO HORARIO DEL DÍA (CONSULTORIO / CABINA 1 / 2)   */}
      {/* ================================================================= */}
      {viewMode === 'dia' && (
        <div className="bg-white rounded-2xl border border-outline-variant/20 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs min-w-[760px]">
              <thead>
                <tr className="bg-surface-container-low text-on-surface-variant mono text-[10px] uppercase border-b border-outline-variant/20">
                  <th className="py-3 px-4 w-28 text-left">Horario</th>
                  {dayColumns.map((col) => (
                    <th key={col} className="py-3 px-4 text-left border-l border-outline-variant/15">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-primary">{col}</span>
                        <span className="px-2 py-0.5 rounded-full bg-white border border-outline-variant/20 text-[10px]">
                          {filtered.filter((a) => a.cabinName === col).length} citas
                        </span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/15">
                {dayHours.map((hour) => {
                  const hourAppointments = filtered.filter(
                    (a) => new Date(a.scheduledAt).getHours() === hour
                  );
                  return (
                    <tr
                      key={hour}
                      className={hourAppointments.length > 0 ? 'bg-white' : 'bg-surface-container-low/20'}
                    >
                      <td className="py-3 px-4 align-top mono text-[11px] font-bold text-on-surface-variant whitespace-nowrap">
                        {formatHourLabel(hour)}
                      </td>
                      {dayColumns.map((col) => {
                        const slotItems = hourAppointments.filter((a) => a.cabinName === col);
                        return (
                          <td
                            key={col}
                            className="py-2 px-3 align-top border-l border-outline-variant/15 min-w-[220px]"
                          >
                            {slotItems.length === 0 ? (
                              <div className="h-7 flex items-center text-[10px] text-on-surface-variant/40">
                                —
                              </div>
                            ) : (
                              <div className="flex flex-col gap-2">
                                {slotItems.map((a) => {
                                  const timeLabel = new Date(a.scheduledAt).toLocaleTimeString(
                                    'es-DO',
                                    { hour: '2-digit', minute: '2-digit' }
                                  );
                                  return (
                                    <div
                                      key={a.id}
                                      onClick={() => setManagedApptId(a.id)}
                                      className={`p-3 rounded-xl border border-outline-variant/25 border-l-4 cursor-pointer hover:shadow-sm transition-all flex flex-col gap-1.5 ${renderStatusBorder(
                                        a
                                      )}`}
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                                        <span className="mono font-bold text-primary text-[11px]">
                                          {timeLabel} · {a.code}
                                        </span>
                                        <div className="flex flex-wrap items-center gap-1">
                                          {renderPaymentBadge(a)}
                                          {a.status === 'InAnesthesia' && (
                                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 text-amber-900">
                                              ⏱ En Preparación
                                            </span>
                                          )}
                                          {a.status === 'Completed' && (
                                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-800">
                                              ✓ Completada
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      <div>
                                        <div className="font-bold text-sm text-on-surface">
                                          {a.patientName}
                                        </div>
                                        <div className="text-[11px] text-on-surface-variant">
                                          {a.treatmentName}
                                        </div>
                                      </div>

                                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-outline-variant/15">
                                        <span className="mono font-bold text-[11px] text-on-surface">
                                          RD$ {a.totalPriceDop.toLocaleString()}
                                        </span>
                                        <div
                                          className="flex flex-wrap items-center gap-1"
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          {!a.isDepositVerified && (
                                            <button
                                              type="button"
                                              onClick={() => handleVerifyDeposit(a.id)}
                                              className="px-2 py-1 rounded bg-amber-600 text-white text-[10px] font-bold"
                                            >
                                              Validar Pago
                                            </button>
                                          )}
                                          {a.isDepositVerified &&
                                            a.status === 'Confirmed' &&
                                            a.balanceAmountDop > 0 && (
                                              <button
                                                type="button"
                                                onClick={() => handleStartAnesthesia(a.id)}
                                                className="px-2 py-1 rounded bg-primary-container text-white text-[10px] font-bold"
                                              >
                                                Preparar
                                              </button>
                                            )}
                                          {a.isDepositVerified &&
                                            a.status !== 'Completed' &&
                                            a.balanceAmountDop === 0 && (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  handleFinishEvaluationAndScheduleProcedure(a)
                                                }
                                                className="px-2 py-1 rounded bg-primary text-white text-[10px] font-bold"
                                              >
                                                Agendar Proc.
                                              </button>
                                            )}
                                          {a.isDepositVerified &&
                                            a.status !== 'Completed' &&
                                            a.balanceAmountDop > 0 && (
                                              <button
                                                type="button"
                                               onClick={() => {
                                                 setCompletingAppt(a);
                                                 setSupplyLines([
                                                   {
                                                     key: `${Date.now()}-0`,
                                                     medicalSupplyId: supplies[0]?.id ?? '',
                                                     quantityUsed: 1,
                                                   },
                                                 ]);
                                               }}
                                                className="px-2 py-1 rounded bg-primary text-white text-[10px] font-bold"
                                              >
                                                Cobrar
                                              </button>
                                            )}
                                          {a.status !== 'Completed' && a.status !== 'Cancelled' && (
                                            <button
                                              type="button"
                                              onClick={() => setReschedulingAppt(a)}
                                              className="px-2 py-1 rounded border border-outline-variant/50 bg-white text-[10px] font-semibold hover:border-primary"
                                            >
                                              📅 Hora
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODO 2: CALENDARIO SEMANAL (7 COLUMNAS LUNES - DOMINGO)           */}
      {/* ================================================================= */}
      {viewMode === 'semana' && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays.map((day, idx) => {
            const ymd = toYmd(day);
            const isToday = ymd === todayYmd;
            const dayItems = filtered.filter(
              (a) => toLocalDateTimeInputs(a.scheduledAt).date === ymd
            );
            return (
              <div
                key={ymd}
                className={`bg-white rounded-2xl border shadow-xs flex flex-col min-h-[260px] overflow-hidden ${
                  isToday ? 'border-primary ring-1 ring-primary/30' : 'border-outline-variant/20'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate(ymd);
                    setShowAllDates(false);
                    setViewMode('dia');
                  }}
                  className={`p-3 border-b text-left flex items-center justify-between transition-colors ${
                    isToday
                      ? 'bg-primary-container text-white'
                      : 'bg-surface-container-low hover:bg-primary/10 text-on-surface'
                  }`}
                >
                  <div>
                    <div className="mono text-[10px] uppercase opacity-80">
                      {WEEKDAY_LABELS[idx]}
                    </div>
                    <div className="text-sm font-bold">
                      {day.toLocaleDateString('es-DO', { day: '2-digit', month: 'short' })}
                    </div>
                  </div>
                  <span
                    className={`mono text-[10px] px-2 py-0.5 rounded-full font-bold ${
                      isToday ? 'bg-white text-primary' : 'bg-white text-on-surface-variant'
                    }`}
                  >
                    {dayItems.length}
                  </span>
                </button>

                <div className="p-2.5 flex flex-col gap-2 flex-1">
                  {dayItems.length === 0 ? (
                    <div className="text-[11px] text-on-surface-variant/60 text-center my-auto">
                      Sin citas
                    </div>
                  ) : (
                    dayItems.map((a) => {
                      const stage = getPaymentStage(a);
                      return (
                        <div
                          key={a.id}
                          onClick={() => setManagedApptId(a.id)}
                          className={`p-2.5 rounded-xl border border-outline-variant/20 border-l-4 cursor-pointer hover:shadow-xs text-[11px] flex flex-col gap-1 ${renderStatusBorder(
                            a
                          )}`}
                        >
                          <div className="mono font-bold text-primary">
                            {new Date(a.scheduledAt).toLocaleTimeString('es-DO', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}{' '}
                            · {a.cabinName}
                          </div>
                          <div className="font-bold text-on-surface leading-tight">
                            {a.patientName}
                          </div>
                          <div className="text-[10px] text-on-surface-variant line-clamp-2">
                            {a.treatmentName}
                          </div>
                          <div className="flex flex-wrap items-center gap-1 pt-0.5">
                            <span
                              className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                                stage === 'scheduled'
                                  ? 'bg-amber-100 text-amber-900'
                                  : stage === 'deposit50'
                                  ? 'bg-sky-100 text-sky-900'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {stage === 'scheduled'
                                ? '⏳ Sin pago'
                                : stage === 'deposit50'
                                ? '💳 Abonada 50%'
                                : '✓ Pago 100%'}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================================================================= */}
      {/* MODO 3: CALENDARIO MENSUAL                                        */}
      {/* ================================================================= */}
      {viewMode === 'mes' && (
        <div className="bg-white rounded-2xl border border-outline-variant/20 shadow-xs overflow-hidden">
          <div className="grid grid-cols-7 bg-surface-container-low border-b border-outline-variant/20">
            {WEEKDAY_LABELS.map((lbl) => (
              <div
                key={lbl}
                className="py-2.5 px-3 text-center mono text-[10px] font-bold uppercase text-on-surface-variant"
              >
                {lbl}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-outline-variant/15">
            {monthCells.map((cell) => {
              const cellItems = filtered.filter(
                (a) => toLocalDateTimeInputs(a.scheduledAt).date === cell.ymd
              );
              const isToday = cell.ymd === todayYmd;
              return (
                <div
                  key={cell.ymd}
                  onClick={() => {
                    setSelectedDate(cell.ymd);
                    setShowAllDates(false);
                    setViewMode('dia');
                  }}
                  className={`min-h-[120px] p-2 flex flex-col gap-1.5 cursor-pointer transition-colors ${
                    !cell.inMonth
                      ? 'bg-surface-container-low/40 text-on-surface-variant/50'
                      : isToday
                      ? 'bg-primary/5'
                      : 'bg-white hover:bg-surface-container-low/40'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`mono text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center ${
                        isToday ? 'bg-primary-container text-white' : ''
                      }`}
                    >
                      {cell.date.getDate()}
                    </span>
                    {cellItems.length > 0 && (
                      <span className="mono text-[10px] px-1.5 py-0.2 rounded-full bg-primary/10 text-primary font-bold">
                        {cellItems.length}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col gap-1">
                    {cellItems.slice(0, 3).map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setManagedApptId(a.id);
                        }}
                        className={`text-left px-2 py-1 rounded-md text-[10px] font-semibold truncate border-l-2 ${renderStatusBorder(
                          a
                        )}`}
                      >
                        {new Date(a.scheduledAt).toLocaleTimeString('es-DO', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · {a.patientName}
                      </button>
                    ))}
                    {cellItems.length > 3 && (
                      <span className="text-[10px] text-primary font-bold px-1">
                        +{cellItems.length - 3} más...
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODO 4: VISTA DE LISTA DETALLADA                                  */}
      {/* ================================================================= */}
      {viewMode === 'lista' && (
        <div className="flex flex-col gap-4">
          {filtered.map((a) => {
            const slotStr = formatAppointmentSlot(a.scheduledAt).fullLabel;
            return (
              <article
                key={a.id}
                className="bg-white rounded-xl p-5 shadow-xs border border-outline-variant/20 flex flex-col gap-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="mono text-xs px-3 py-1 rounded-full bg-primary-container text-white font-semibold">
                      {slotStr}
                    </span>
                    <span className="mono text-xs text-primary uppercase font-semibold flex items-center gap-1">
                      <span className="material-symbols-outlined text-sm">meeting_room</span>
                      {a.cabinName}
                    </span>
                    <span className="mono text-xs text-on-surface-variant">{a.code}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {renderPaymentBadge(a)}

                    {a.status === 'InAnesthesia' && (
                      <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-secondary-fixed/60 text-secondary text-xs font-semibold">
                        <span className="material-symbols-outlined text-sm">hourglass_top</span>
                        <span>⏱ En Preparación</span>
                      </div>
                    )}
                    {a.status === 'Completed' && (
                      <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                        ✓ Procedimiento Completado
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                  <div className="lg:col-span-4 flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center text-primary font-bold text-sm">
                      {a.patientName
                        .split(' ')
                        .slice(0, 2)
                        .map((n) => n[0])
                        .join('')}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenPatientRecord(a.patientId)}
                          className="font-bold text-sm text-on-surface hover:text-primary hover:underline text-left"
                        >
                          {a.patientName}
                        </button>
                        {a.patientAllowsSocialMedia && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-medium">
                            IG Autorizado
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-on-surface-variant">{a.treatmentName}</div>
                      <div className="mono text-[11px] text-on-surface-variant mt-0.5">
                        Céd: {a.patientDocumentId} ·{' '}
                        <button
                          type="button"
                          onClick={() => onOpenPatientRecord(a.patientId)}
                          className="text-primary font-semibold hover:underline"
                        >
                          Ver Expediente →
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-4 flex flex-col gap-1 text-xs bg-surface-container-low p-3 rounded-lg">
                    <div className="flex justify-between">
                      <span className="text-on-surface-variant">
                        {a.balanceAmountDop === 0
                          ? `Pago 100%${a.depositBankName ? ` (${a.depositBankName})` : ''}:`
                          : `Abono 50%${a.depositBankName ? ` (${a.depositBankName})` : ''}:`}
                      </span>
                      <span className="mono font-bold text-primary">
                        RD$ {a.depositAmountDop.toLocaleString()} {a.isDepositVerified ? '✅' : '⏳'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-on-surface-variant">Saldo en Cabina:</span>
                      <span className="mono font-bold">
                        {a.balanceAmountDop === 0
                          ? 'RD$ 0 ✅ (Pagado 100%)'
                          : `RD$ ${a.balanceAmountDop.toLocaleString()} ${
                              a.isBalancePaid ? `✅ (${a.balancePaymentMethod})` : 'Pendiente'
                            }`}
                      </span>
                    </div>
                    {a.suppliesUsed.length > 0 && (
                      <div className="text-[11px] text-emerald-800 mono pt-1 border-t border-outline-variant/15">
                        Vial:{' '}
                        {a.suppliesUsed.map((u) => `${u.quantityUsed}x ${u.supplyName}`).join(', ')}
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-4 flex flex-wrap items-center justify-end gap-2">
                    <a
                      href={a.whatsAppDirectUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-semibold"
                    >
                      <span className="material-symbols-outlined text-sm">chat</span>
                      <span>wa.me</span>
                    </a>

                    {!a.isDepositVerified && (
                      <button
                        type="button"
                        onClick={() => handleVerifyDeposit(a.id)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
                      >
                        <span className="material-symbols-outlined text-sm">check_circle</span>
                        <span>
                          {a.balanceAmountDop === 0 ? 'Validar Pago 100%' : 'Validar Abono 50%'}
                        </span>
                      </button>
                    )}

                    {a.isDepositVerified &&
                      a.status === 'Confirmed' &&
                      a.balanceAmountDop > 0 && (
                        <button
                          type="button"
                          onClick={() => handleStartAnesthesia(a.id)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-primary-container hover:bg-primary text-white text-xs font-semibold"
                        >
                          <span className="material-symbols-outlined text-sm">timer</span>
                          <span>Pasar a Preparación</span>
                        </button>
                      )}

                    {a.status !== 'Completed' &&
                      a.isDepositVerified &&
                      a.balanceAmountDop === 0 && (
                        <button
                          type="button"
                          onClick={() => handleFinishEvaluationAndScheduleProcedure(a)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-primary text-white text-xs font-semibold shadow-xs"
                        >
                          <span className="material-symbols-outlined text-sm">stethoscope</span>
                          <span>Finalizar Evaluación & Agendar Procedimiento</span>
                        </button>
                      )}

                    {a.status !== 'Completed' &&
                      a.isDepositVerified &&
                      a.balanceAmountDop > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setCompletingAppt(a);
                            setSupplyLines([
                              {
                                key: `${Date.now()}-0`,
                                medicalSupplyId: supplies[0]?.id ?? '',
                                quantityUsed: 1,
                              },
                            ]);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-primary text-white text-xs font-semibold"
                        >
                          <span className="material-symbols-outlined text-sm">point_of_sale</span>
                          <span>Completar & Cobrar Saldo</span>
                        </button>
                      )}
                    {a.status !== 'Completed' && a.status !== 'Cancelled' && (
                      <button
                        type="button"
                        onClick={() => setReschedulingAppt(a)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-outline-variant/50 hover:border-primary text-on-surface text-xs font-semibold"
                      >
                        <span className="material-symbols-outlined text-sm text-primary">event</span>
                        <span>Cambiar Fecha/Hora</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setManagedApptId(a.id)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-outline-variant/50 hover:border-primary text-primary text-xs font-semibold"
                    >
                      <span className="material-symbols-outlined text-sm">fact_check</span>
                      <span>Ficha de Cita</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* PANEL / MODAL UNIFICADO DE LOS 4 PASOS DE LA CITA */}
      {managedAppt && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-xl flex flex-col gap-5 text-xs max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <div className="mono text-[11px] text-primary font-bold">
                  {managedAppt.code} · {managedAppt.cabinName} ·{' '}
                  {formatAppointmentSlot(managedAppt.scheduledAt).fullLabel}
                </div>
                <h3 className="text-lg font-bold text-on-surface">
                  {managedAppt.patientName} — {managedAppt.treatmentName}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {managedAppt.status !== 'Completed' && managedAppt.status !== 'Cancelled' && (
                  <button
                    type="button"
                    onClick={() => {
                      setReschedulingAppt(managedAppt);
                      setManagedApptId(null);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-outline-variant/50 hover:border-primary text-primary font-semibold"
                  >
                    <span className="material-symbols-outlined text-sm">event</span>
                    <span>Cambiar Fecha/Hora</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setManagedApptId(null)}
                  className="text-sm font-bold px-2 py-1"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* PASO 1: ABONO 50% O PAGO 100% */}
            <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/20 flex items-center justify-between gap-4">
              <div>
                <div className="font-bold text-on-surface">
                  {managedAppt.balanceAmountDop === 0
                    ? `Paso 1 · Confirmación de Pago 100%${
                        managedAppt.depositBankName ? ` (${managedAppt.depositBankName})` : ''
                      }`
                    : `Paso 1 · Validación de Abono del 50%${
                        managedAppt.depositBankName ? ` (${managedAppt.depositBankName})` : ''
                      }`}
                </div>
                <div className="text-on-surface-variant mt-0.5">
                  Monto: <b>RD$ {managedAppt.depositAmountDop.toLocaleString()}</b>
                  {managedAppt.depositReference ? (
                    <>
                      {' · Ref: '}
                      <span className="mono">{managedAppt.depositReference}</span>
                    </>
                  ) : null}
                </div>
              </div>
              {managedAppt.isDepositVerified ? (
                <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                  ✓ Verificado
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => handleVerifyDeposit(managedAppt.id)}
                  className="bg-primary-container text-white px-4 py-2 rounded-lg font-bold"
                >
                  ✓ Validar Pago
                </button>
              )}
            </div>

            {/* PASO 2: CABINA & PREPARACIÓN */}
            <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/20 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-bold text-on-surface">
                  Paso 2 · Cabina Asignada & Preparación ({managedAppt.cabinName})
                </div>
                <div className="text-on-surface-variant">
                  Estado actual:{' '}
                  <b>
                    {managedAppt.status === 'InAnesthesia'
                      ? 'En Preparación'
                      : managedAppt.status === 'Confirmed'
                      ? 'Confirmada'
                      : 'Completada'}
                  </b>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {managedAppt.status !== 'Completed' && managedAppt.status !== 'Cancelled' && (
                  <select
                    value={managedAppt.cabinName}
                    onChange={(e) => handleAssignCabin(managedAppt, e.target.value)}
                    className="border border-outline-variant/50 rounded-lg px-2.5 py-1.5 bg-white font-bold text-primary"
                  >
                    {Array.from(
                      new Set([managedAppt.cabinName, ...activeCabinNames])
                    ).map((cab) => (
                      <option key={cab} value={cab}>
                        🚪 {cab}
                      </option>
                    ))}
                  </select>
                )}
                {managedAppt.status === 'Confirmed' && managedAppt.isDepositVerified && (
                  <button
                    type="button"
                    onClick={() => handleStartAnesthesia(managedAppt.id)}
                    className="bg-secondary text-white px-4 py-2 rounded-lg font-bold"
                  >
                    ⏱ Pasar a Preparación
                  </button>
                )}
                {managedAppt.status === 'Confirmed' && !managedAppt.isDepositVerified && (
                  <span className="px-3 py-1 rounded-full bg-amber-50 text-amber-800 font-semibold">
                    Valida primero el pago inicial en el Paso 1
                  </span>
                )}
                {managedAppt.status === 'InAnesthesia' && (
                  <span className="px-3 py-1 rounded-full bg-secondary-fixed text-secondary font-bold">
                    ⏱ En Preparación
                  </span>
                )}
              </div>
            </div>

            {/* PASO 3: CIERRE, SALDO E INSUMO */}
            <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/20 flex items-center justify-between gap-3">
              <div>
                <div className="font-bold text-on-surface">
                  Paso 3 · Liquidación de Saldo (RD${' '}
                  {managedAppt.balanceAmountDop.toLocaleString()}) & Descuento de Vial
                </div>
                <div className="text-on-surface-variant">
                  {managedAppt.isBalancePaid
                    ? `Pagado (${managedAppt.balancePaymentMethod ?? 'Confirmado'})`
                    : 'Pendiente de cobro al salir de cabina'}
                </div>
              </div>
              {!managedAppt.isDepositVerified ? (
                <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 font-semibold">
                  Valida primero el pago inicial en el Paso 1
                </span>
              ) : !managedAppt.isBalancePaid ? (
                <button
                  type="button"
                  onClick={() => {
                    setCompletingAppt(managedAppt);
                    setManagedApptId(null);
                  }}
                  className="bg-primary-container text-white px-4 py-2 rounded-lg font-bold"
                >
                  Cobrar Saldo y Descontar Vial
                </button>
              ) : managedAppt.status !== 'Completed' && managedAppt.balanceAmountDop === 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    const target = managedAppt;
                    setManagedApptId(null);
                    handleFinishEvaluationAndScheduleProcedure(target);
                  }}
                  className="bg-primary text-white px-4 py-2 rounded-lg font-bold"
                >
                  Finalizar Evaluación & Agendar Procedimiento
                </button>
              ) : (
                <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                  ✓ Cita Completada
                </span>
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t">
              <button
                type="button"
                onClick={() => {
                  const pid = managedAppt.patientId;
                  setManagedApptId(null);
                  onOpenPatientRecord(pid);
                }}
                className="text-primary font-bold hover:underline"
              >
                Abrir Expediente Completo de {managedAppt.patientName} →
              </button>
              <a
                href={managedAppt.whatsAppDirectUrl}
                target="_blank"
                rel="noreferrer"
                className="bg-emerald-700 text-white px-4 py-2 rounded-lg font-bold"
              >
                Enviar Confirmación wa.me
              </a>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PARA COMPLETAR CITA, COBRAR SALDO 50% Y DESCONTAR VIAL */}
      {completingAppt && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCompleteSubmit}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl flex flex-col gap-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-on-surface">
                Liquidar Saldo 50% & Descontar Vial
              </h3>
              <button type="button" onClick={() => setCompletingAppt(null)}>
                ✕
              </button>
            </div>
            <div className="bg-surface-container-low p-3 rounded-xl">
              <div className="font-bold text-sm">{completingAppt.patientName}</div>
              <div className="text-on-surface-variant">{completingAppt.treatmentName}</div>
              <div className="mono font-bold text-primary mt-1">
                Saldo 50% a cobrar hoy: RD$ {completingAppt.balanceAmountDop.toLocaleString()}
              </div>
            </div>

            <div>
              <label className="text-on-surface-variant font-medium">Método de Pago en Cabina</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as any)}
                className="mt-1 w-full border rounded-lg px-3 py-2 font-semibold"
              >
                <option value="CardPos">Tarjeta POS (Visa / Mastercard)</option>
                <option value="Cash">Efectivo en Consultorio</option>
                <option value="BankTransfer">Transferencia Bancaria ACH</option>
              </select>
            </div>

            <div>
              <label className="text-on-surface-variant font-medium">
                Insumos / Viales Aplicados (Refrigerador)
              </label>
              <div className="mt-1.5 space-y-2">
                {supplyLines.map((line, idx) => (
                  <div key={line.key} className="flex items-end gap-2">
                    <div className="flex-1">
                      <select
                        value={line.medicalSupplyId}
                        onChange={(e) =>
                          updateSupplyLine(line.key, { medicalSupplyId: e.target.value })
                        }
                        className="w-full border rounded-lg px-2.5 py-2 font-semibold"
                      >
                        {supplies.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} (Stock: {s.stockQuantity})
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      min={0.1}
                      value={line.quantityUsed}
                      onChange={(e) =>
                        updateSupplyLine(line.key, { quantityUsed: Number(e.target.value) })
                      }
                      className="w-20 border rounded-lg px-2.5 py-2 mono font-bold text-center"
                      title="Cantidad"
                    />
                    <button
                      type="button"
                      onClick={() => removeSupplyLine(line.key)}
                      disabled={supplyLines.length <= 1}
                      title="Quitar insumo"
                      className="px-2 py-2 rounded-lg border text-error hover:bg-error-container disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <span className="material-symbols-outlined text-base">delete</span>
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={addSupplyLine}
                className="mt-2 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-primary text-primary font-semibold hover:bg-primary-container/10"
              >
                <span className="material-symbols-outlined text-sm">add</span>
                {supplyLines.length === 0
                  ? 'Agregar insumo'
                  : `Agregar otro insumo (${supplyLines.length})`}
              </button>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCompletingAppt(null)}
                className="px-4 py-2 rounded-lg border"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-primary-container text-white font-bold"
              >
                Confirmar Cobro y Descontar Stock
              </button>
            </div>
          </form>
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
