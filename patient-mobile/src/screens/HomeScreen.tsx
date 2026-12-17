import React from 'react';
import { DEFAULT_CLINIC_SETTINGS, type ClinicSettings, type PatientAppointment, type PatientProfile } from '../api';
import {
  Icon, STATUS, clockTime, dayNumber, greeting,
  longDate, money, monthShort, shortDate,
} from '../ui';

type Tab = 'home' | 'appointments' | 'book' | 'profile';

interface Props {
  profile: PatientProfile;
  appointments: PatientAppointment[];
  clinicSettings?: ClinicSettings;
  onTab: (tab: Tab) => void;
  onOpenAppointment: (appointment: PatientAppointment) => void;
}

export function HomeScreen({ profile, appointments, clinicSettings = DEFAULT_CLINIC_SETTINGS, onTab, onOpenAppointment }: Props) {
  const active = appointments
    .filter((a) => a.status !== 'Completed' && a.status !== 'Cancelled')
    .sort((a, b) => +new Date(a.scheduledAt) - +new Date(b.scheduledAt));
  const next = active[0];
  const firstName = profile.fullName.trim().split(/\s+/)[0];

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="mono text-[10px] uppercase tracking-[0.16em] text-primary">
            {new Intl.DateTimeFormat('es-DO', {
              timeZone: 'America/Santo_Domingo', weekday: 'long', day: 'numeric', month: 'long',
            }).format(new Date())}
          </div>
          <h1 className="mt-1 text-[26px] font-semibold leading-tight tracking-tight">
            {greeting()},<br />{firstName}.
          </h1>
        </div>
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary-container text-sm font-bold text-white">
          {profile.fullName.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase()}
        </div>
      </div>

      {next ? (
        <button
          onClick={() => onOpenAppointment(next)}
          className="relative block w-full overflow-hidden rounded-[28px] bg-primary-container p-5 text-left text-white shadow-lg shadow-primary/20 transition active:scale-[0.99]"
        >
          <div className="absolute -right-14 -top-14 h-44 w-44 rounded-full border-[22px] border-white/10" />
          <div className="relative flex items-center justify-between">
            <div className="mono text-[10px] uppercase tracking-[0.18em] text-white/70">Tu próxima cita</div>
            <Icon name="arrow_outward" className="text-lg text-white/80" />
          </div>
          <div className="relative mt-4 flex items-start gap-4">
            <div className="flex w-14 shrink-0 flex-col items-center rounded-2xl bg-white/15 py-2 backdrop-blur-sm">
              <span className="text-2xl font-semibold leading-none">{dayNumber(next.scheduledAt)}</span>
              <span className="mono mt-1 text-[9px] font-semibold tracking-wide">{monthShort(next.scheduledAt)}</span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[17px] font-semibold leading-snug">{next.treatmentName}</div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/80">
                <span className="inline-flex items-center gap-1"><Icon name="schedule" className="text-sm" />{clockTime(next.scheduledAt)}</span>
                <span className="inline-flex items-center gap-1"><Icon name="meeting_room" className="text-sm" />{next.cabinName || 'Por asignar'}</span>
              </div>
              <div className="mt-3"><StatusChipInline status={next.status} /></div>
            </div>
          </div>
          <div className="relative mt-5 flex items-center justify-between border-t border-white/15 pt-3.5">
            <span className="mono text-[10px] tracking-wider text-white/70">{next.code}</span>
            <span className="text-[11px] font-semibold">Ver detalle →</span>
          </div>
        </button>
      ) : (
        <button
          onClick={() => onTab('book')}
          className="w-full rounded-[28px] bg-primary-container p-6 text-left text-white shadow-lg shadow-primary/20"
        >
          <Icon name="add_circle" className="text-3xl" />
          <h2 className="mt-3 text-lg font-semibold">Aún no tienes citas activas</h2>
          <p className="mt-1 text-xs text-white/75">Agenda tu primera evaluación en menos de un minuto.</p>
        </button>
      )}

      {(next && (!next.isDepositVerified || (next.requiredPreOpLabs.length > 0 && !next.arePreOpLabsApproved))) && (
        <div className="rounded-3xl border border-[#ffd0b8] bg-[#fff4ed] p-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary-container text-on-secondary-container">
              <Icon name="error_outline" className="text-xl" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-[#682c00]">
                {!next.isDepositVerified ? 'Falta verificar tu abono' : 'Analíticas pendientes'}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[#763300]">
                {!next.isDepositVerified
                  ? 'Sube el comprobante de transferencia para confirmar tu cita.'
                  : `El consultorio revisará: ${next.requiredPreOpLabs.join(', ')}.`}
              </p>
              <button
                onClick={() => onOpenAppointment(next)}
                className="mono mt-2.5 text-[10px] font-semibold uppercase tracking-wider text-[#9b4500]"
              >
                Ver qué hacer →
              </button>
            </div>
          </div>
        </div>
      )}

      <div>
        <div className="mono mb-3 text-[10px] uppercase tracking-[0.16em] text-on-surface-variant">Accesos rápidos</div>
        <div className="grid grid-cols-3 gap-2.5">
          <QuickAction icon="calendar_month" label="Mis citas" onClick={() => onTab('appointments')} />
          <QuickAction icon="add" label="Agendar" onClick={() => onTab('book')} accent />
          <QuickAction icon="person" label="Mi perfil" onClick={() => onTab('profile')} />
        </div>
      </div>

      <div className="rounded-3xl border border-outline-variant/40 bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Resumen de tu tratamiento</h2>
          <Icon name="receipt_long" className="text-lg text-primary" />
        </div>
        {next ? (
          <div className="mt-4 space-y-3">
            <Row label="Total del procedimiento" value={money(next.totalPriceDop)} />
            <Row label="Abono (anticipo)" value={money(next.depositAmountDop)} />
            <Row label="Saldo en cabina" value={next.isBalancePaid ? 'Pagado' : money(next.balanceAmountDop)} />
            <div className="border-t border-outline-variant/40 pt-3">
              <Row label="Fecha" value={`${shortDate(next.scheduledAt)} · ${clockTime(next.scheduledAt)}`} muted />
            </div>
          </div>
        ) : (
          <p className="mt-3 text-xs text-on-surface-variant">Cuando agendes una cita verás aquí el detalle de tu inversión.</p>
        )}
      </div>

      <button
        onClick={() => onTab('appointments')}
        className="flex w-full items-center justify-between rounded-2xl border border-outline-variant/40 bg-white px-4 py-3.5 text-left transition active:scale-[0.99]"
      >
        <div className="flex items-center gap-3">
          <Icon name="history" className="text-xl text-primary" />
          <div>
            <div className="text-[13px] font-semibold">Historial de citas</div>
            <div className="text-[11px] text-on-surface-variant">{appointments.length} registro(s) en tu cuenta</div>
          </div>
        </div>
        <Icon name="chevron_right" className="text-lg text-outline" />
      </button>

      <p className="pb-2 text-center text-[10px] leading-relaxed text-on-surface-variant">
        {longDate(next?.scheduledAt ?? new Date().toISOString())}<br />
        <span className="mono">
          {[clinicSettings.clinicName.toUpperCase(), clinicSettings.directorName.toUpperCase()].filter(Boolean).join(' · ')}
        </span>
      </p>
    </div>
  );
}

function QuickAction({ icon, label, onClick, accent = false }: {
  icon: string; label: string; onClick: () => void; accent?: boolean;
}) {
  return (
    <button onClick={onClick} className="group flex flex-col items-center gap-2 rounded-2xl border border-outline-variant/40 bg-white py-4 transition active:scale-95">
      <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${accent ? 'bg-secondary-container text-on-secondary-container' : 'bg-surface-container text-primary'}`}>
        <Icon name={icon} className="text-xl" />
      </span>
      <span className="text-[11px] font-medium text-on-surface-variant">{label}</span>
    </button>
  );
}

function Row({ label, value, muted = false }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[11px] text-on-surface-variant">{label}</span>
      <span className={`mono text-[11px] font-semibold ${muted ? 'text-on-surface-variant' : 'text-on-surface'}`}>{value}</span>
    </div>
  );
}

function StatusChipInline({ status }: { status: PatientAppointment['status'] }) {
  const meta = STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${meta.chip}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}
