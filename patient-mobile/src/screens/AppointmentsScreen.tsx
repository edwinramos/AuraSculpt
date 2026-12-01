import React, { useEffect, useMemo, useState } from 'react';
import { api, type PatientAppointment } from '../api';
import {
  Icon, STATUS, clockTime, dayNumber, longDate, money, monthShort, shortDate,
} from '../ui';
import {
  EmptyState, ScreenTitle, formatBytes, IMAGE_TYPES, validateImageFile,
} from '../ui';

interface Props {
  appointments: PatientAppointment[];
  onBook: () => void;
  onSubmitVoucher: (id: string, file: File) => Promise<void>;
}

export function AppointmentsScreen({ appointments, onBook, onSubmitVoucher }: Props) {
  const [filter, setFilter] = useState<'upcoming' | 'history'>('upcoming');
  const [selected, setSelected] = useState<PatientAppointment | null>(null);

  const { upcoming, history } = useMemo(() => {
    const arr = [...appointments].sort((a, b) => +new Date(a.scheduledAt) - +new Date(b.scheduledAt));
    return {
      upcoming: arr.filter((a) => a.status !== 'Completed' && a.status !== 'Cancelled'),
      history: arr.filter((a) => a.status === 'Completed' || a.status === 'Cancelled').reverse(),
    };
  }, [appointments]);

  const list = filter === 'upcoming' ? upcoming : history;

  return (
    <div className="space-y-5">
      <ScreenTitle
        eyebrow="Tu agenda"
        title="Mis citas"
        action={
          <button
            onClick={onBook}
            className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary-container text-white shadow-md shadow-primary/20 active:scale-95"
            aria-label="Agendar cita"
          >
            <Icon name="add" className="text-xl" />
          </button>
        }
      />

      <div className="flex rounded-2xl bg-surface-container p-1">
        {(['upcoming', 'history'] as const).map((key) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`flex-1 rounded-xl py-2.5 text-xs font-semibold transition ${
              filter === key ? 'bg-white text-primary shadow-sm' : 'text-on-surface-variant'
            }`}
          >
            {key === 'upcoming' ? `Próximas (${upcoming.length})` : `Historial (${history.length})`}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={filter === 'upcoming' ? 'calendar_month' : 'history'}
          title={filter === 'upcoming' ? 'No tienes citas pendientes' : 'Sin historial todavía'}
          text={filter === 'upcoming'
            ? 'Cuando agendes un procedimiento aparecerá aquí con su estado en tiempo real.'
            : 'Tus citas finalizadas o canceladas se guardarán en este historial.'}
          action={
            filter === 'upcoming' ? (
              <button onClick={onBook} className="rounded-full bg-primary-container px-5 py-2.5 text-xs font-semibold text-white">
                Agendar una cita
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {list.map((a) => (
            <button
              key={a.id}
              data-appointment={a.id}
              onClick={() => setSelected(a)}
              className="flex w-full items-center gap-3.5 rounded-3xl border border-outline-variant/40 bg-white p-4 text-left transition active:scale-[0.99]"
            >
              <div className="flex w-12 shrink-0 flex-col items-center rounded-2xl bg-surface-container py-2">
                <span className="text-xl font-semibold leading-none text-primary">{dayNumber(a.scheduledAt)}</span>
                <span className="mono mt-1 text-[9px] font-semibold text-on-surface-variant">{monthShort(a.scheduledAt)}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-semibold">{a.treatmentName}</div>
                <div className="mono mt-0.5 text-[10px] text-on-surface-variant">
                  {a.code} · {clockTime(a.scheduledAt)}
                </div>
                <div className="mt-2 flex items-center gap-1.5">
                  <StatusPill status={a.status} />
                  {a.hasUploadedVoucher && <Icon name="image" className="text-sm text-primary" />}
                </div>
              </div>
              <div className="flex flex-col items-end gap-2">
                <span className="mono text-[11px] font-semibold">{money(a.totalPriceDop)}</span>
                <Icon name="chevron_right" className="text-lg text-outline" />
              </div>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <AppointmentDetail
          appointment={selected}
          onClose={() => setSelected(null)}
          onSubmitVoucher={onSubmitVoucher}
        />
      )}
    </div>
  );
}

function StatusPill({ status }: { status: PatientAppointment['status'] }) {
  const meta = STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[9px] font-semibold ${meta.chip}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}

function AppointmentDetail({ appointment: a, onClose, onSubmitVoucher }: {
  appointment: PatientAppointment;
  onClose: () => void;
  onSubmitVoucher: (id: string, file: File) => Promise<void>;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [storedPreview, setStoredPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const meta = STATUS[a.status];

  useEffect(() => {
    if (!a.hasUploadedVoucher) { setStoredPreview(null); return; }
    let cancelled = false;
    let url: string | null = null;
    api.voucherBlob(a.id)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setStoredPreview(url);
      })
      .catch(() => { if (!cancelled) setStoredPreview(null); });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [a.id, a.hasUploadedVoucher]);

  function pickFile(picked: File | undefined) {
    if (!picked) return;
    const problem = validateImageFile(picked);
    if (problem) { setError(problem); return; }
    if (preview) URL.revokeObjectURL(preview);
    setError(null); setDone(false);
    setFile(picked);
    setPreview(URL.createObjectURL(picked));
  }

  async function submit() {
    if (!file) { setError('Selecciona una imagen de comprobante.'); return; }
    setBusy(true); setError(null);
    try {
      await onSubmitVoucher(a.id, file);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar el comprobante.');
    } finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px]" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-[560px] overflow-y-auto rounded-t-[30px] bg-surface p-5 pb-8 shadow-2xl no-scrollbar md:mb-4 md:rounded-[30px]"
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-outline-variant/60" />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="mono text-[10px] uppercase tracking-[0.16em] text-primary">{a.code}</div>
            <h2 className="mt-1 text-xl font-semibold leading-snug">{a.treatmentName}</h2>
          </div>
          <button onClick={onClose} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-container">
            <Icon name="close" className="text-lg" />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2"><StatusPill status={a.status} /></div>
        <p className="mt-3 text-[11px] leading-relaxed text-on-surface-variant">{meta.hint}</p>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <InfoTile icon="calendar_today" label="Fecha" value={longDate(a.scheduledAt)} />
          <InfoTile icon="schedule" label="Hora" value={clockTime(a.scheduledAt)} />
          <InfoTile icon="meeting_room" label="Cabina" value={a.cabinName || 'Por asignar'} />
          <InfoTile icon="payments" label="Total" value={money(a.totalPriceDop)} />
        </div>

        <div className="mt-5 rounded-3xl border border-outline-variant/40 bg-white p-4">
          <div className="mono mb-3 text-[10px] uppercase tracking-[0.14em] text-on-surface-variant">Progreso de tu cita</div>
          <div className="space-y-0">
            {[
              { label: a.isDepositVerified ? 'Abono verificado' : 'Abono pendiente', done: a.isDepositVerified, icon: 'payments' },
              { label: 'Cita confirmada', done: ['Confirmed', 'InAnesthesia', 'InProcedure', 'Completed'].includes(a.status), icon: 'event_available' },
              { label: 'Atención en cabina', done: ['InAnesthesia', 'InProcedure', 'Completed'].includes(a.status), icon: 'medical_services' },
              { label: 'Procedimiento completado', done: a.status === 'Completed', icon: 'task_alt' },
            ].map((step, i, all) => (
              <div key={step.label} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${step.done ? 'bg-primary-container text-white' : 'bg-surface-container text-outline'}`}>
                    <Icon name={step.done ? 'check' : step.icon} className="text-sm" />
                  </span>
                  {i < all.length - 1 && <span className={`h-7 w-px ${step.done ? 'bg-primary-container/50' : 'bg-outline-variant/50'}`} />}
                </div>
                <div className={`pt-1.5 text-[12px] ${step.done ? 'font-medium text-on-surface' : 'text-on-surface-variant'}`}>
                  {step.label}
                </div>
              </div>
            ))}
          </div>
        </div>

        {a.requiredPreOpLabs.length > 0 && (
          <div className="mt-4 rounded-3xl border border-outline-variant/40 bg-white p-4">
            <div className="flex items-center justify-between">
              <div className="mono text-[10px] uppercase tracking-[0.14em] text-on-surface-variant">Analíticas preoperatorias</div>
              <span className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${a.arePreOpLabsApproved ? 'bg-[#9cf2e8] text-[#00201d]' : 'bg-[#ffdbca] text-[#682c00]'}`}>
                {a.arePreOpLabsApproved ? 'Aprobadas' : 'Pendientes'}
              </span>
            </div>
            <ul className="mt-3 space-y-2">
              {a.requiredPreOpLabs.map((lab) => (
                <li key={lab} className="flex items-start gap-2 text-[11px] text-on-surface-variant">
                  <Icon name={a.arePreOpLabsApproved ? 'check_circle' : 'radio_button_unchecked'} className={`mt-0.5 text-sm ${a.arePreOpLabsApproved ? 'text-primary' : ''}`} />
                  {lab}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-4 rounded-3xl border border-outline-variant/40 bg-white p-4">
          <div className="mono mb-3 text-[10px] uppercase tracking-[0.14em] text-on-surface-variant">Detalle de pago</div>
          <Line label="Total del procedimiento" value={money(a.totalPriceDop)} />
          <Line label="Abono (anticipo)" value={money(a.depositAmountDop)} />
          <Line label="Saldo en cabina" value={a.isBalancePaid ? 'Pagado' : money(a.balanceAmountDop)} />
          {a.depositBankName && <Line label="Banco para abonar" value={a.depositBankName} />}
          {a.depositReference && <Line label="Referencia" value={a.depositReference} />}
        </div>

        {a.hasUploadedVoucher && (
          <div className="mt-4 rounded-3xl border border-outline-variant/40 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="mono text-[10px] uppercase tracking-[0.14em] text-on-surface-variant">Comprobante adjunto</div>
              {storedPreview && (
                <a href={storedPreview} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
                  Abrir <Icon name="open_in_new" className="text-sm" />
                </a>
              )}
            </div>
            {storedPreview ? (
              <img src={storedPreview} alt="Comprobante de abono" className="mt-3 max-h-56 w-full rounded-xl border border-outline-variant/40 object-contain" />
            ) : (
              <p className="mt-2 text-[11px] text-on-surface-variant">Cargando imagen…</p>
            )}
          </div>
        )}

        {!a.isDepositVerified && a.status !== 'Cancelled' && (
          <div className="mt-4 rounded-3xl border border-[#ffd0b8] bg-[#fff4ed] p-4">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[#682c00]">
              <Icon name="upload_file" className="text-lg" />
              {a.hasUploadedVoucher ? 'Reemplazar comprobante' : 'Envía tu comprobante'}
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#763300]">
              Selecciona una foto o captura del comprobante. Solo imágenes JPG, PNG, WebP o GIF (máx. 8 MB).
            </p>
            <label className="mt-3 flex cursor-pointer items-center gap-3 rounded-xl border border-outline-variant/60 bg-white px-3 py-2.5">
              <input
                type="file"
                accept={IMAGE_TYPES.join(',')}
                className="hidden"
                onChange={(e) => pickFile(e.target.files?.[0])}
              />
              <Icon name="add_photo_alternate" className="text-xl text-[#9b4500]" />
              <span className="min-w-0">
                <span className="block text-[12px] font-semibold">
                  {file ? 'Imagen seleccionada' : 'Toca para elegir una imagen'}
                </span>
                <span className="mono block truncate text-[10px] text-on-surface-variant">
                  {file ? `${file.name} · ${formatBytes(file.size)}` : 'JPG, PNG, WebP o GIF · máx. 8 MB'}
                </span>
              </span>
            </label>
            {preview && (
              <img src={preview} alt="Vista previa" className="mt-3 max-h-40 w-full rounded-xl border border-outline-variant/40 object-contain" />
            )}
            {error && <p className="mt-2 text-[11px] text-error">{error}</p>}
            {done && <p className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-primary"><Icon name="check_circle" className="text-sm" /> Comprobante enviado</p>}
            <button
              onClick={submit}
              disabled={!file || busy}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#9b4500] py-3 text-xs font-semibold text-white disabled:opacity-40"
            >
              {busy ? 'Enviando…' : <><Icon name="send" className="text-base" /> {a.hasUploadedVoucher ? 'Actualizar comprobante' : 'Enviar comprobante'}</>}
            </button>
          </div>
        )}

        <p className="mt-5 text-center text-[10px] text-on-surface-variant">
          {shortDate(a.scheduledAt)} · {a.cabinName || 'Cabina por asignar'}
        </p>
      </div>
    </div>
  );
}

function InfoTile({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-surface-container p-3">
      <div className="flex items-center gap-1.5 text-primary"><Icon name={icon} className="text-base" /><span className="mono text-[9px] uppercase tracking-wider text-on-surface-variant">{label}</span></div>
      <div className="mt-1.5 text-[12px] font-medium leading-snug">{value}</div>
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <span className="text-[11px] text-on-surface-variant">{label}</span>
      <span className="mono text-[11px] font-semibold">{value}</span>
    </div>
  );
}
