import React from 'react';
import type { AppointmentStatus } from './api';

export const CLINIC_TZ = 'America/Santo_Domingo';

export function Icon({ name, className = '', filled = false }: {
  name: string; className?: string; filled?: boolean;
}) {
  return (
    <span className={`material-symbols-outlined ${filled ? 'fill-1' : ''} ${className}`} aria-hidden="true">
      {name}
    </span>
  );
}

export function money(dop: number) {
  return `RD$ ${new Intl.NumberFormat('es-DO', { maximumFractionDigits: 0 }).format(dop)}`;
}

export function shortDate(iso: string) {
  return new Intl.DateTimeFormat('es-DO', {
    timeZone: CLINIC_TZ, weekday: 'short', day: 'numeric', month: 'short',
  }).format(new Date(iso));
}

export function longDate(iso: string) {
  return new Intl.DateTimeFormat('es-DO', {
    timeZone: CLINIC_TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(new Date(iso));
}

export function clockTime(iso: string) {
  return new Intl.DateTimeFormat('es-DO', {
    timeZone: CLINIC_TZ, hour: '2-digit', minute: '2-digit', hour12: true,
  }).format(new Date(iso));
}

export function dayNumber(iso: string) {
  return new Intl.DateTimeFormat('es-DO', { timeZone: CLINIC_TZ, day: '2-digit' }).format(new Date(iso));
}

export function monthShort(iso: string) {
  return new Intl.DateTimeFormat('es-DO', { timeZone: CLINIC_TZ, month: 'short' })
    .format(new Date(iso)).replace('.', '').toUpperCase();
}

export function greeting() {
  const hour = Number(new Intl.DateTimeFormat('en-GB', {
    timeZone: CLINIC_TZ, hour: '2-digit', hour12: false,
  }).format(new Date()));
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export function validateImageFile(file: File): string | null {
  if (!IMAGE_TYPES.includes(file.type)) return 'Solo se aceptan imágenes JPG, PNG, WebP o GIF.';
  if (file.size > MAX_IMAGE_BYTES) return 'La imagen no puede superar los 8 MB.';
  if (file.size === 0) return 'El archivo está vacío.';
  return null;
}

export function formatBytes(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const STATUS: Record<AppointmentStatus, {
  label: string; chip: string; dot: string; icon: string; step: number; hint: string;
}> = {
  DepositUnderReview: {
    label: 'Abono por verificar', chip: 'bg-[#ffdbca] text-[#682c00]', dot: 'bg-[#9b4500]',
    icon: 'receipt_long', step: 0, hint: 'El consultorio está validando tu comprobante de abono.',
  },
  Confirmed: {
    label: 'Confirmada', chip: 'bg-[#9cf2e8] text-[#00201d]', dot: 'bg-[#005c55]',
    icon: 'event_available', step: 1, hint: 'Todo listo. Llega 15 minutos antes de tu cita.',
  },
  InAnesthesia: {
    label: 'En preparación', chip: 'bg-[#e0e7ff] text-[#26359b]', dot: 'bg-[#3f51b5]',
    icon: 'medical_services', step: 2, hint: 'Estás en cabina: aplicación de anestesia tópica.',
  },
  InProcedure: {
    label: 'En procedimiento', chip: 'bg-[#e0e7ff] text-[#26359b]', dot: 'bg-[#3f51b5]',
    icon: 'monitor_heart', step: 3, hint: 'El procedimiento está en curso.',
  },
  Completed: {
    label: 'Completada', chip: 'bg-[#e4e1e6] text-[#3e4947]', dot: 'bg-[#6e7977]',
    icon: 'check_circle', step: 4, hint: 'Cita finalizada. ¡Gracias por confiar en nosotros!',
  },
  Cancelled: {
    label: 'Cancelada', chip: 'bg-error-container text-on-error-container', dot: 'bg-error',
    icon: 'cancel', step: 0, hint: 'Esta cita fue cancelada. Agenda una nueva cuando quieras.',
  },
};

export function StatusChip({ status, dark = false }: { status: AppointmentStatus; dark?: boolean }) {
  const meta = STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
      dark ? 'bg-white/15 text-white backdrop-blur-sm' : meta.chip
    }`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dark ? 'bg-white' : meta.dot}`} />
      {meta.label}
    </span>
  );
}

export function ScreenTitle({ eyebrow, title, action }: {
  eyebrow: string; title: string; action?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex items-end justify-between gap-3">
      <div>
        <div className="mono text-[10px] uppercase tracking-[0.18em] text-primary">{eyebrow}</div>
        <h1 className="mt-1 text-[26px] font-semibold leading-tight tracking-tight">{title}</h1>
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: {
  icon: string; title: string; text: string; action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-3xl border border-outline-variant/40 bg-white px-6 py-12 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-container text-primary">
        <Icon name={icon} className="text-3xl" />
      </div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1 max-w-[280px] text-xs leading-relaxed text-on-surface-variant">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
