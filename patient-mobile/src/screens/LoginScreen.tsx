import React, { useEffect, useState } from 'react';
import { api, type DepositAccount, type PatientAppointment, type PatientTreatment } from '../api';
import { COUNTRIES, composePhone, dialDigits, formatNational, splitPhone } from '../countries';
import { Icon } from '../ui';
import { BookScreen } from './BookScreen';

const DEMO_NUMBERS = [
  { name: 'Camila', phone: '18295550199' },
  { name: 'Marcos', phone: '18095550241' },
  { name: 'Ana Sofía', phone: '18095550412' },
];

export function LoginScreen({ onLogin, onRegisterAndBook }: {
  onLogin: (phone: string) => Promise<void>;
  onRegisterAndBook: (
    patient: {
      fullName: string;
      phone: string;
      documentId?: string;
      email?: string;
      acceptedPrivacyLaw17213: boolean;
      allowsSocialMediaPhotos?: boolean;
    },
    booking: {
      treatmentId: string;
      scheduledAt: string;
      depositBankName?: string;
      voucher?: File;
    }
  ) => Promise<PatientAppointment>;
}) {
  const [mode, setMode] = useState<'login' | 'book'>('login');
  const initial = splitPhone('');
  const [countryCode, setCountryCode] = useState('DO');
  const [phone, setPhone] = useState(initial.national);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Datos del nuevo paciente para agendar su primera cita
  const [fullName, setFullName] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [email, setEmail] = useState('');
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [acceptPhotos, setAcceptPhotos] = useState(false);

  // Catálogo público para el flujo de agendar cita
  const [treatments, setTreatments] = useState<PatientTreatment[]>([]);
  const [accounts, setAccounts] = useState<DepositAccount[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const dial = COUNTRIES.find((c) => c.code === countryCode)?.dial ?? '+1';
  const fullNumber = composePhone(dial, phone);
  const nationalDigits = phone.replace(/\D/g, '');

  useEffect(() => {
    if (mode !== 'book' || treatments.length > 0) return;
    let alive = true;
    setLoadingCatalog(true);
    setCatalogError(null);
    Promise.all([api.treatments(), api.depositAccounts()])
      .then(([trs, accs]) => {
        if (!alive) return;
        setTreatments(trs);
        setAccounts(accs);
      })
      .catch((err) => {
        if (!alive) return;
        setCatalogError(err instanceof Error ? err.message : 'No se pudo cargar el catálogo del consultorio.');
      })
      .finally(() => { if (alive) setLoadingCatalog(false); });
    return () => { alive = false; };
  }, [mode, treatments.length]);

  async function submitLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onLogin(fullNumber);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos continuar. Intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  function switchMode(next: 'login' | 'book') {
    setMode(next);
    setError(null);
  }

  const phoneInput = (
    <div className="mb-4">
      <label htmlFor="phone" className="mb-2 block text-[11px] font-semibold text-on-surface-variant">
        {mode === 'book' ? 'Número de WhatsApp' : 'Número de teléfono'}
        {mode === 'book' && <span className="ml-0.5 text-error">*</span>}
      </label>
      <div className={`flex items-center rounded-2xl border bg-white py-1 pl-2 pr-4 transition-colors ${error ? 'border-error' : 'border-outline-variant/60 focus-within:border-primary'}`}>
        <select
          aria-label="País del teléfono"
          value={countryCode}
          onChange={(e) => { setCountryCode(e.target.value); setError(null); }}
          className="max-w-[120px] shrink-0 cursor-pointer bg-transparent py-3 pr-1 text-sm font-semibold text-primary outline-none"
        >
          {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.flag} {c.name}</option>)}
        </select>
        <span className="mono border-r border-outline-variant/60 pr-3 text-sm font-semibold text-primary">
          +{dialDigits(dial)}
        </span>
        <input
          id="phone"
          inputMode="tel"
          autoComplete="tel-national"
          value={formatNational(phone)}
          onChange={(e) => { setPhone(e.target.value); setError(null); }}
          placeholder="829 555 0199"
          className="w-full bg-transparent py-3.5 pl-3 text-base font-medium tracking-wide outline-none placeholder:text-outline/70"
        />
        <Icon name="phone_iphone" className="text-lg text-outline" />
      </div>
    </div>
  );

  return (
    <div className="flex h-dvh flex-col overflow-y-auto bg-surface no-scrollbar">
      <div className="relative shrink-0 overflow-hidden bg-primary-container px-7 pb-16 pt-12 text-white">
        <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full border-[28px] border-white/10" />
        <div className="absolute -bottom-24 -left-16 h-52 w-52 rounded-full bg-white/5" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">
            <Icon name="spa" className="text-2xl" />
          </div>
          <div>
            <div className="text-sm font-bold uppercase tracking-[0.16em]">AuraSculpt</div>
            <div className="mono text-[9px] uppercase tracking-[0.18em] text-white/70">Portal del paciente</div>
          </div>
        </div>
        <h1 className="relative mt-9 text-[31px] font-semibold leading-[1.08] tracking-tight">
          Tu tratamiento,<br />en la palma<br />de tu mano.
        </h1>
        <p className="relative mt-4 max-w-[290px] text-[13px] leading-relaxed text-white/80">
          Consulta tus citas, envía tu comprobante y agenda desde donde estés.
        </p>
      </div>

      <div className="-mt-8 flex flex-1 flex-col rounded-t-[32px] bg-surface px-6 pb-8 pt-7">
        {/* Selector de modo: Iniciar sesión o Agendar cita */}
        <div className="mb-5 flex rounded-2xl bg-surface-container-low p-1">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${mode === 'login' ? 'bg-white text-primary shadow-sm' : 'text-on-surface-variant hover:text-primary'}`}
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            onClick={() => switchMode('book')}
            className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${mode === 'book' ? 'bg-white text-primary shadow-sm' : 'text-on-surface-variant hover:text-primary'}`}
          >
            Agendar cita
          </button>
        </div>

        {mode === 'login' ? (
          <form onSubmit={submitLogin} className="flex flex-1 flex-col">
            <div className="mb-6">
              <h2 className="mt-1.5 text-xl font-semibold">Bienvenida de nuevo</h2>
              <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
                Ingresa el número de WhatsApp con el que te registramos en el consultorio.
              </p>
            </div>

            {phoneInput}

            {error && (
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-error-container px-3 py-2.5 text-[11px] text-on-error-container">
                <Icon name="error_outline" className="mt-0.5 text-base" />
                <span>{error}</span>
              </div>
            )}
            <button
              type="submit"
              disabled={nationalDigits.length < 8 || busy}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-primary-container py-4 text-sm font-semibold text-white shadow-lg shadow-primary/20 transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? <><Icon name="progress_activity" className="animate-spin text-lg" /> Verificando…</> : <>Continuar <Icon name="arrow_forward" className="text-lg" /></>}
            </button>

            {/* Demo numbers */}
            <div className="mt-8 rounded-2xl border border-dashed border-outline-variant bg-surface-container-low px-4 py-3.5">
              <div className="mono text-[9px] uppercase tracking-[0.14em] text-on-surface-variant">
                Demo · toca un número para llenar
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {DEMO_NUMBERS.map((d) => (
                  <button
                    key={d.phone}
                    type="button"
                    onClick={() => {
                      setCountryCode('DO');
                      setPhone(splitPhone(d.phone).national);
                      setError(null);
                    }}
                    className="rounded-full border border-outline-variant bg-white px-3 py-1.5 text-[11px] font-medium text-on-surface-variant transition active:scale-95"
                  >
                    {d.name} · {formatNational(splitPhone(d.phone).national)}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6 flex items-start gap-2 text-[10px] leading-relaxed text-on-surface-variant">
              <Icon name="lock" className="mt-0.5 text-sm text-primary" />
              <span>Tus datos están protegidos. Al continuar aceptas el Acuerdo de Privacidad y Consentimiento Médico (Ley 172-13).</span>
            </div>
          </form>
        ) : (
          <div className="space-y-5">
            <div>
              <h2 className="mt-1.5 text-xl font-semibold">Agenda tu primera cita</h2>
              <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
                Completa tus datos y elige tu procedimiento, fecha y horario.
              </p>
            </div>

            {/* Datos del paciente */}
            <div className="rounded-3xl border border-outline-variant/40 bg-white p-4">
              <div className="mb-3 flex items-center gap-2">
                <span className="mono flex h-6 w-6 items-center justify-center rounded-lg bg-primary-container text-[10px] font-semibold text-white">00</span>
                <h3 className="text-sm font-semibold">Tus datos</h3>
              </div>

              <div className="mb-4">
                <label htmlFor="fullName" className="mb-2 block text-[11px] font-semibold text-on-surface-variant">
                  Nombre completo<span className="ml-0.5 text-error">*</span>
                </label>
                <input
                  id="fullName"
                  value={fullName}
                  onChange={(e) => { setFullName(e.target.value); setError(null); }}
                  placeholder="Ej: Ana Sofía Ramírez"
                  className="w-full rounded-2xl border border-outline-variant/60 bg-white px-4 py-3 text-base outline-none transition focus:border-primary"
                />
              </div>

              {phoneInput}

              <div className="mb-4">
                <label htmlFor="documentId" className="mb-2 block text-[11px] font-semibold text-on-surface-variant">
                  Documento
                </label>
                <input
                  id="documentId"
                  value={documentId}
                  onChange={(e) => { setDocumentId(e.target.value); setError(null); }}
                  placeholder="Cédula o pasaporte"
                  className="w-full rounded-2xl border border-outline-variant/60 bg-white px-4 py-3 text-base outline-none transition focus:border-primary"
                />
              </div>

              <div className="mb-4">
                <label htmlFor="email" className="mb-2 block text-[11px] font-semibold text-on-surface-variant">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setError(null); }}
                  placeholder="tu@email.com"
                  className="w-full rounded-2xl border border-outline-variant/60 bg-white px-4 py-3 text-base outline-none transition focus:border-primary"
                />
              </div>

              <div className="mb-3 flex items-start gap-2 rounded-xl border border-outline-variant/60 bg-surface-container-low px-4 py-3">
                <input
                  id="acceptPrivacy"
                  type="checkbox"
                  checked={acceptPrivacy}
                  onChange={(e) => { setAcceptPrivacy(e.target.checked); setError(null); }}
                  className="mt-0.5 h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary"
                />
                <label htmlFor="acceptPrivacy" className="text-xs leading-relaxed text-on-surface-variant">
                  Acepto el <span className="font-semibold text-primary">Acuerdo de Privacidad y Consentimiento Médico (Ley 172-13)</span><span className="ml-0.5 text-error">*</span>
                </label>
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-outline-variant/60 bg-surface-container-low px-4 py-3">
                <input
                  id="acceptPhotos"
                  type="checkbox"
                  checked={acceptPhotos}
                  onChange={(e) => { setAcceptPhotos(e.target.checked); setError(null); }}
                  className="mt-0.5 h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary"
                />
                <label htmlFor="acceptPhotos" className="text-xs leading-relaxed text-on-surface-variant">
                  Acepto que puedan usarse fotos y vídeos de mí para redes sociales y contenido digital del consultorio.
                </label>
              </div>
            </div>

            {loadingCatalog ? (
              <div className="flex items-center gap-2 rounded-2xl border border-outline-variant/40 bg-white px-4 py-6 text-xs text-on-surface-variant">
                <Icon name="progress_activity" className="animate-spin text-base text-primary" /> Cargando procedimientos disponibles…
              </div>
            ) : catalogError ? (
              <div className="flex items-start gap-2 rounded-2xl bg-error-container px-4 py-3 text-[11px] text-on-error-container">
                <Icon name="cloud_off" className="mt-0.5 text-base" /><span>{catalogError}</span>
              </div>
            ) : (
              <BookScreen
                embedded
                treatments={treatments}
                accounts={accounts}
                extraDisabled={!fullName.trim() || nationalDigits.length < 8 || !acceptPrivacy}
                onBeforeSubmit={() => {
                  if (!fullName.trim()) return 'Ingresa tu nombre completo.';
                  if (nationalDigits.length < 8) return 'Ingresa un número de WhatsApp válido.';
                  if (!acceptPrivacy) return 'Debes aceptar el Acuerdo de Privacidad y Consentimiento Médico (Ley 172-13).';
                  return null;
                }}
                onSubmit={(booking) => onRegisterAndBook({
                  fullName: fullName.trim(),
                  phone: fullNumber,
                  documentId: documentId.trim() || undefined,
                  email: email.trim() || undefined,
                  acceptedPrivacyLaw17213: acceptPrivacy,
                  allowsSocialMediaPhotos: acceptPhotos,
                }, booking)}
                onViewAppointments={() => {}}
                onGoHome={() => {}}
              />
            )}
          </div>
        )}

        <div className="mono mt-auto pt-6 text-center text-[9px] uppercase tracking-[0.16em] text-outline">
          AuraSculpt Clinical Suite · v0.1
        </div>
      </div>
    </div>
  );
}
