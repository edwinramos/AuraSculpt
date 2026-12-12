import React, { useEffect, useMemo, useState } from 'react';
import { api, type AvailableSlot, type DepositAccount, type PatientAppointment, type PatientTreatment } from '../api';
import { Icon, ScreenTitle, formatBytes, IMAGE_TYPES, money, validateImageFile } from '../ui';

export function todayInClinic() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santo_Domingo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

export interface BookingDraft {
  treatmentId: string;
  date: string;
  time: string;
  bank: string;
  voucher: File | null;
  voucherPreview: string | null;
}

export function createInitialBookingDraft(): BookingDraft {
  return {
    treatmentId: '',
    date: todayInClinic(),
    time: '',
    bank: '',
    voucher: null,
    voucherPreview: null,
  };
}

export function useBookingSlots(date: string, enabled: boolean) {
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(enabled);
  const [slotsError, setSlotsError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !date) return;
    let alive = true;
    setLoadingSlots(true);
    setSlotsError(null);
    api.availability(date)
      .then((list) => {
        if (!alive) return;
        setSlots(list);
      })
      .catch((err) => {
        if (!alive) return;
        setSlots([]);
        setSlotsError(err instanceof Error ? err.message : 'No se pudo consultar la agenda.');
      })
      .finally(() => { if (alive) setLoadingSlots(false); });
    return () => { alive = false; };
  }, [date, enabled]);

  return { slots, loadingSlots, slotsError };
}

export function BookingFields({
  treatments,
  accounts,
  draft,
  onChange,
  slots,
  loadingSlots,
  slotsError,
  onClearError,
  onValidationError,
}: {
  treatments: PatientTreatment[];
  accounts: DepositAccount[];
  draft: BookingDraft;
  onChange: React.Dispatch<React.SetStateAction<BookingDraft>>;
  slots: AvailableSlot[];
  loadingSlots: boolean;
  slotsError: string | null;
  onClearError: () => void;
  onValidationError: (msg: string) => void;
}) {
  const treatment = useMemo(
    () => treatments.find((t) => t.id === draft.treatmentId),
    [treatments, draft.treatmentId],
  );
  const deposit = treatment ? Math.round(treatment.priceDop * (treatment.depositPercentage === 100 ? 1 : 0.5)) : 0;
  const requiresVoucher = treatment?.depositPercentage === 100;

  function pickVoucher(file: File | undefined) {
    if (!file) return;
    const problem = validateImageFile(file);
    if (problem) { onValidationError(problem); return; }
    onClearError();
    onChange((prev) => {
      if (prev.voucherPreview) URL.revokeObjectURL(prev.voucherPreview);
      return {
        ...prev,
        voucher: file,
        voucherPreview: URL.createObjectURL(file),
      };
    });
  }

  return (
    <>
      <section>
        <Heading number="01" title="Elige tu procedimiento" required />
        <div className="space-y-2.5">
          {treatments.map((t) => {
            const active = t.id === draft.treatmentId;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  onChange((prev) => ({ ...prev, treatmentId: t.id }));
                  onClearError();
                }}
                className={`w-full rounded-3xl border p-4 text-left transition active:scale-[0.99] ${
                  active ? 'border-primary bg-[#f0fbf9] shadow-sm' : 'border-outline-variant/40 bg-white'
                }`}
              >
                <div className="flex items-start gap-3">
                  <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${active ? 'border-primary bg-primary text-white' : 'border-outline-variant'}`}>
                    {active && <Icon name="check" className="text-[11px]" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-[13px] font-semibold leading-snug">{t.name}</div>
                      <span className="mono shrink-0 text-[12px] font-semibold text-primary">{money(t.priceDop)}</span>
                    </div>
                    <div className="mono mt-1 text-[9px] uppercase tracking-wider text-on-surface-variant">{t.category}</div>
                    {t.description && <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-on-surface-variant">{t.description}</p>}
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-on-surface-variant">
                      <span className="inline-flex items-center gap-1"><Icon name="schedule" className="text-sm" />{t.durationMinutes} min</span>
                      <span className="inline-flex items-center gap-1"><Icon name="payments" className="text-sm" />{t.depositPercentage}% de abono</span>
                      {t.defaultPreOpLabs.length > 0 && <span className="inline-flex items-center gap-1"><Icon name="science" className="text-sm" />Analíticas</span>}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <Heading number="02" title="Fecha y hora" required />
        <div className="rounded-3xl border border-outline-variant/40 bg-white p-4">
          <label htmlFor="date" className="mono text-[10px] uppercase tracking-wider text-on-surface-variant">
            Fecha <span className="text-error">*</span>
          </label>
          <input
            id="date" type="date" value={draft.date} min={todayInClinic()}
            onChange={(e) => {
              const nextDate = e.target.value;
              onChange((prev) => ({ ...prev, date: nextDate }));
              onClearError();
            }}
            className="mt-2 w-full rounded-xl bg-surface-container px-3.5 py-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
          />
          <div className="mt-4 flex items-center justify-between">
            <div className="mono text-[10px] uppercase tracking-wider text-on-surface-variant">
              Horario disponible <span className="text-error">*</span>
            </div>
            <span className="mono text-[9px] text-on-surface-variant">
              {loadingSlots ? 'Consultando agenda…' : `${slots.length} cupo(s)`}
            </span>
          </div>
          {loadingSlots ? (
            <div className="mt-2 flex items-center gap-2 rounded-xl bg-surface-container px-3 py-5 text-[11px] text-on-surface-variant">
              <Icon name="progress_activity" className="animate-spin text-base text-primary" /> Leyendo la agenda del consultorio…
            </div>
          ) : slotsError ? (
            <div className="mt-2 flex items-start gap-2 rounded-xl bg-error-container px-3 py-3 text-[11px] text-on-error-container">
              <Icon name="cloud_off" className="mt-0.5 text-sm" /><span>{slotsError}</span>
            </div>
          ) : slots.length === 0 ? (
            <div className="mt-2 flex items-start gap-2 rounded-xl bg-[#fff4ed] px-3 py-3 text-[11px] text-[#763300]">
              <Icon name="event_busy" className="mt-0.5 text-base" />
              <span>
                {draft.date === todayInClinic()
                  ? 'Ya no quedan horarios para hoy. Elige otra fecha.'
                  : 'No hay horarios libres para esta fecha. Prueba con otro día.'}
              </span>
            </div>
          ) : (
            <div className="mt-2 grid grid-cols-4 gap-2">
              {slots.map((slot) => (
                <button
                  key={slot.time}
                  type="button"
                  onClick={() => {
                    onChange((prev) => ({ ...prev, time: slot.time }));
                    onClearError();
                  }}
                  className={`mono rounded-xl py-2.5 text-[11px] font-semibold transition ${
                    draft.time === slot.time ? 'bg-primary-container text-white' : 'bg-surface-container text-on-surface-variant'
                  }`}
                >
                  {slot.time}
                </button>
              ))}
            </div>
          )}
          <p className="mt-3 text-[10px] leading-relaxed text-on-surface-variant">
            Horarios reales de la agenda en República Dominicana (GMT-4). Se ocultan los horarios pasados y los ya ocupados.
          </p>
        </div>
      </section>

      <section>
        <Heading number="03" title="¿Dónde harás el abono?" />
        <div className="rounded-3xl border border-outline-variant/40 bg-white p-4">
          {treatment && (
            <div className="mb-3 flex items-center justify-between rounded-xl bg-[#fff4ed] px-3 py-2.5">
              <span className="text-[11px] text-[#682c00]">Abono a transferir</span>
              <span className="mono text-[13px] font-semibold text-[#682c00]">{money(deposit)}</span>
            </div>
          )}
          <div className="space-y-2">
            {accounts.map((acc) => (
              <button
                key={acc.accountNumber}
                type="button"
                onClick={() => onChange((prev) => ({ ...prev, bank: acc.bankName }))}
                className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left transition ${
                  draft.bank === acc.bankName ? 'border-primary bg-[#f0fbf9]' : 'border-outline-variant/40'
                }`}
              >
                <div>
                  <div className="text-[12px] font-semibold">{acc.bankName}</div>
                  <div className="mono text-[10px] text-on-surface-variant">{acc.accountType} · {acc.accountNumber}</div>
                </div>
                <span className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${draft.bank === acc.bankName ? 'border-primary bg-primary text-white' : 'border-outline-variant'}`}>
                  {draft.bank === acc.bankName && <Icon name="check" className="text-[11px]" />}
                </span>
              </button>
            ))}
          </div>
          {accounts.length === 0 && <p className="text-[11px] text-on-surface-variant">El consultorio te enviará los datos por WhatsApp.</p>}
        </div>
      </section>

      <section>
        <Heading number="04" title="Comprobante" required={requiresVoucher} />
        <div className="rounded-3xl border border-outline-variant/40 bg-white p-4">
          {!treatment ? (
            <p className="text-[11px] text-on-surface-variant">Elige primero un procedimiento.</p>
          ) : (
            <>
              <p className="text-[11px] leading-relaxed text-on-surface-variant">
                {requiresVoucher
                  ? 'Las consultas requieren adjuntar el comprobante de pago completo para agendar.'
                  : 'Selecciona una foto o captura del comprobante (opcional por ahora).'}
              </p>
              <label className="mt-3 flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-outline-variant/70 bg-surface-container-low px-3 py-3.5 transition active:scale-[0.99]">
                <input
                  type="file"
                  accept={IMAGE_TYPES.join(',')}
                  className="hidden"
                  onChange={(e) => pickVoucher(e.target.files?.[0])}
                />
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-primary">
                  <Icon name="add_photo_alternate" className="text-xl" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[12px] font-semibold">
                    {draft.voucher ? 'Imagen seleccionada' : 'Toca para elegir una imagen'}
                  </span>
                  <span className="mono block truncate text-[10px] text-on-surface-variant">
                    {draft.voucher ? `${draft.voucher.name} · ${formatBytes(draft.voucher.size)}` : 'JPG, PNG, WebP o GIF · máx. 8 MB'}
                  </span>
                </span>
              </label>
              {draft.voucherPreview && (
                <img
                  src={draft.voucherPreview}
                  alt="Vista previa del comprobante"
                  className="mt-3 max-h-40 w-full rounded-xl border border-outline-variant/40 object-contain"
                />
              )}
            </>
          )}
        </div>
      </section>
    </>
  );
}

interface Props {
  treatments: PatientTreatment[];
  accounts: DepositAccount[];
  onSubmit: (payload: {
    treatmentId: string; scheduledAt: string; depositBankName?: string; voucher?: File;
  }) => Promise<PatientAppointment>;
  onViewAppointments: () => void;
  onGoHome: () => void;
  embedded?: boolean;
  extraDisabled?: boolean;
  onBeforeSubmit?: () => string | null;
}

export function BookScreen({
  treatments, accounts, onSubmit, onViewAppointments, onGoHome,
  embedded = false, extraDisabled = false, onBeforeSubmit,
}: Props) {
  const [draft, setDraft] = useState<BookingDraft>(() => createInitialBookingDraft());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<PatientAppointment | null>(null);

  const { slots, loadingSlots, slotsError } = useBookingSlots(draft.date, true);

  // Mantener la hora seleccionada si aún existe cuando cambia la lista de horarios.
  useEffect(() => {
    setDraft((prev) => {
      const nextTime = slots.some((s) => s.time === prev.time) ? prev.time : (slots[0]?.time ?? '');
      return nextTime === prev.time ? prev : { ...prev, time: nextTime };
    });
  }, [slots]);

  const treatment = useMemo(
    () => treatments.find((t) => t.id === draft.treatmentId),
    [treatments, draft.treatmentId],
  );
  const scheduledAt = slots.find((s) => s.time === draft.time)?.startsAt ?? '';
  const tooSoon = !!scheduledAt && +new Date(scheduledAt) < Date.now() + 2 * 60 * 60 * 1000;
  const requiresVoucher = treatment?.depositPercentage === 100;

  async function submit() {
    if (onBeforeSubmit) {
      const preError = onBeforeSubmit();
      if (preError) { setError(preError); return; }
    }
    if (!treatment) { setError('Selecciona un procedimiento.'); return; }
    if (!scheduledAt || loadingSlots) { setError('Elige un horario disponible para agendar.'); return; }
    if (tooSoon) { setError('Ese horario ya no está disponible. Elige otro.'); return; }
    if (requiresVoucher && !draft.voucher) {
      setError('Adjunta el comprobante para continuar.');
      return;
    }
    setBusy(true); setError(null);
    try {
      const result = await onSubmit({
        treatmentId: treatment.id,
        scheduledAt,
        depositBankName: draft.bank || undefined,
        voucher: draft.voucher ?? undefined,
      });
      setCreated(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo agendar la cita.');
    } finally { setBusy(false); }
  }

  if (created) {
    return (
      <div className="space-y-5">
        <div className="rounded-[28px] bg-primary-container p-6 text-center text-white shadow-lg shadow-primary/20">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/15">
            <Icon name="check" className="text-4xl" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold">¡Cita agendada!</h1>
          <p className="mt-2 text-xs leading-relaxed text-white/80">
            Tu solicitud quedó registrada. El consultorio verificará tu abono para confirmarla.
          </p>
          <div className="mono mt-4 inline-block rounded-full bg-white/15 px-4 py-1.5 text-xs tracking-wider">{created.code}</div>
        </div>
        <div className="rounded-3xl border border-outline-variant/40 bg-white p-5">
          <Line label="Procedimiento" value={created.treatmentName} />
          <Line label="Fecha" value={new Intl.DateTimeFormat('es-DO', { timeZone: 'America/Santo_Domingo', dateStyle: 'full' }).format(new Date(created.scheduledAt))} />
          <Line label="Hora" value={new Intl.DateTimeFormat('es-DO', { timeZone: 'America/Santo_Domingo', timeStyle: 'short' }).format(new Date(created.scheduledAt))} />
          <Line label="Abono a transferir" value={money(created.depositAmountDop)} />
          {created.hasUploadedVoucher && <Line label="Comprobante" value="Adjunto ✓" />}
        </div>
        <div className="flex gap-2.5">
          <button type="button" onClick={onGoHome} className="flex-1 rounded-2xl border border-outline-variant/50 bg-white py-3.5 text-xs font-semibold">Inicio</button>
          <button type="button" onClick={onViewAppointments} className="flex-1 rounded-2xl bg-primary-container py-3.5 text-xs font-semibold text-white">Ver mi cita</button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-2">
      {!embedded && (
        <>
          <ScreenTitle eyebrow="Nueva reserva" title="Agendar cita" />

          <div className="flex items-center gap-2">
            {['01 Procedimiento', '02 Fecha', '03 Pago', '04 Imagen'].map((label, i) => (
              <div key={label} className={`flex flex-1 items-center gap-1.5 rounded-full px-2 py-1.5 ${i === 0 ? 'bg-primary-container text-white' : 'bg-surface-container text-on-surface-variant'}`}>
                <span className="mono text-[9px]">{label}</span>
              </div>
            ))}
          </div>
        </>
      )}

      <BookingFields
        treatments={treatments}
        accounts={accounts}
        draft={draft}
        onChange={setDraft}
        slots={slots}
        loadingSlots={loadingSlots}
        slotsError={slotsError}
        onClearError={() => setError(null)}
        onValidationError={(msg) => setError(msg)}
      />

      {error && (
        <div className="flex items-start gap-2 rounded-2xl bg-error-container px-4 py-3 text-[11px] text-on-error-container">
          <Icon name="error_outline" className="mt-0.5 text-base" /><span>{error}</span>
        </div>
      )}

      {!embedded && (
        <div className="rounded-3xl bg-surface-container p-4">
          <div className="flex items-start gap-2 text-[10px] leading-relaxed text-on-surface-variant">
            <Icon name="lock" className="mt-0.5 shrink-0 text-sm text-primary" />
            <span>Al confirmar aceptas el Acuerdo de Privacidad y Consentimiento Médico (Ley 172-13) y te comprometes a realizar el abono indicado.</span>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={submit}
        disabled={!treatment || !scheduledAt || tooSoon || loadingSlots || busy || (requiresVoucher && !draft.voucher) || extraDisabled}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary-container py-4 text-sm font-semibold text-white shadow-lg shadow-primary/20 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
      >
        {busy ? <><Icon name="progress_activity" className="animate-spin text-lg" /> Agendando…</> : <><Icon name="event_available" className="text-lg" /> Confirmar cita</>}
      </button>
    </div>
  );
}

function Heading({ number, title, required = false }: {
  number: string; title: string; required?: boolean;
}) {
  return (
    <div className="mb-2.5 flex items-center gap-2">
      <span className="mono flex h-6 w-6 items-center justify-center rounded-lg bg-primary-container text-[10px] font-semibold text-white">{number}</span>
      <h2 className="text-sm font-semibold">
        {title}{required && <span className="ml-0.5 text-error">*</span>}
      </h2>
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <span className="text-[11px] text-on-surface-variant">{label}</span>
      <span className="mono max-w-[60%] text-right text-[11px] font-semibold">{value}</span>
    </div>
  );
}
