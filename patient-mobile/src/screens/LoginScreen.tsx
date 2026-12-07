import { useState, type FormEvent } from 'react';
import { api, type PatientSession } from '../api';
import { COUNTRIES, composePhone, dialDigits, formatNational, splitPhone } from '../countries';
import { Icon } from '../ui';

const DEMO_NUMBERS = [
  { name: 'Camila', phone: '18295550199' },
  { name: 'Marcos', phone: '18095550241' },
  { name: 'Ana Sofía', phone: '18095550412' },
];

export function LoginScreen({ onLogin }: {
  onLogin: (session: PatientSession, nextTab?: 'home' | 'book') => Promise<void>;
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [step, setStep] = useState<'credentials' | 'otp'>('credentials');
  const initial = splitPhone('');
  const [countryCode, setCountryCode] = useState('DO');
  const [phone, setPhone] = useState(initial.national);
  const [fullName, setFullName] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [email, setEmail] = useState('');
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [acceptPhotos, setAcceptPhotos] = useState(false);
  const [otp, setOtp] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dial = COUNTRIES.find((c) => c.code === countryCode)?.dial ?? '+1';
  const fullNumber = composePhone(dial, phone);
  const nationalDigits = phone.replace(/\D/g, '');
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  function switchMode(next: 'login' | 'register') {
    setMode(next);
    setStep('credentials');
    setOtp('');
    setNotice(null);
    setError(null);
  }

  function goBack() {
    setStep('credentials');
    setOtp('');
    setError(null);
    setNotice(null);
  }

  async function submitLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const challenge = await api.requestLoginOtp(fullNumber, email.trim());
      setMaskedEmail(challenge.maskedEmail);
      setStep('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos enviar el código. Intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  async function submitRegister(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const challenge = await api.requestRegistrationOtp({
        fullName: fullName.trim(),
        phone: fullNumber,
        documentId: documentId.trim() || undefined,
        email: email.trim(),
        acceptedPrivacyLaw17213: acceptPrivacy,
        allowsSocialMediaPhotos: acceptPhotos,
      });
      setMaskedEmail(challenge.maskedEmail);
      setStep('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos enviar el código. Intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  async function submitOtp(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const session = await api.verifyOtp(fullNumber, email.trim(), otp.trim());
      await onLogin(session, mode === 'register' ? 'book' : 'home');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos verificar el código. Intenta de nuevo.');
      setBusy(false);
    }
  }

  async function resend() {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        await api.requestLoginOtp(fullNumber, email.trim());
      } else {
        await api.requestRegistrationOtp({
          fullName: fullName.trim(),
          phone: fullNumber,
          documentId: documentId.trim() || undefined,
          email: email.trim(),
          acceptedPrivacyLaw17213: acceptPrivacy,
          allowsSocialMediaPhotos: acceptPhotos,
        });
      }
      setNotice('Código reenviado. Revisa tu correo.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos reenviar el código.');
    } finally {
      setBusy(false);
    }
  }

  const phoneInput = (
    <div className="mb-4">
      <label htmlFor="phone" className="mb-2 block text-[11px] font-semibold text-on-surface-variant">
        {mode === 'register' ? 'Número de WhatsApp' : 'Número de teléfono'}
        <span className="ml-0.5 text-error">*</span>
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

  const emailInput = (
    <div className="mb-4">
      <label htmlFor="email" className="mb-2 block text-[11px] font-semibold text-on-surface-variant">
        Correo electrónico<span className="ml-0.5 text-error">*</span>
      </label>
      <div className={`flex items-center rounded-2xl border bg-white py-1 pr-3 transition-colors ${error ? 'border-error' : 'border-outline-variant/60 focus-within:border-primary'}`}>
        <Icon name="mail" className="ml-3 text-base text-outline" />
        <input
          id="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => { setEmail(e.target.value); setError(null); }}
          placeholder="tu@email.com"
          className="w-full bg-transparent py-3.5 pl-2 text-base outline-none placeholder:text-outline/70"
        />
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
        {/* Selector de modo: Iniciar sesión o Crear cuenta */}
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
            onClick={() => switchMode('register')}
            className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${mode === 'register' ? 'bg-white text-primary shadow-sm' : 'text-on-surface-variant hover:text-primary'}`}
          >
            Crear cuenta
          </button>
        </div>

        {step === 'otp' ? (
          <form onSubmit={submitOtp} className="flex flex-1 flex-col">
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-primary-container text-white shadow-lg shadow-primary/15">
                <Icon name="mark_email_read" className="text-3xl" />
              </div>
              <h2 className="mt-5 text-xl font-semibold">
                {mode === 'register' ? 'Activa tu cuenta' : 'Revisa tu correo'}
              </h2>
              <p className="mt-2 max-w-[280px] text-xs leading-relaxed text-on-surface-variant">
                Enviamos un código de 6 dígitos a <span className="font-semibold text-on-surface">{maskedEmail || email}</span>.
                Válido por 5 minutos.
              </p>

              <input
                id="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={6}
                value={otp}
                onChange={(e) => {
                  setOtp(e.target.value.replace(/\D/g, ''));
                  setError(null);
                }}
                placeholder="123456"
                aria-label="Código de verificación de 6 dígitos"
                className="mt-6 w-full max-w-xs rounded-2xl border-2 border-primary/60 bg-white px-4 py-4 text-center text-2xl font-bold tracking-[0.35em] text-primary outline-none placeholder:tracking-[0.1em] placeholder:text-outline/40 focus:border-primary"
              />

              {error && (
                <div role="alert" className="mt-3 flex w-full max-w-xs items-start gap-2 rounded-xl bg-error-container px-3 py-2.5 text-[11px] text-on-error-container">
                  <Icon name="error_outline" className="mt-0.5 shrink-0 text-base" />
                  <span>{error}</span>
                </div>
              )}
              {notice && (
                <div className="mt-3 text-[11px] font-medium text-primary">{notice}</div>
              )}

              <button
                type="submit"
                disabled={otp.length !== 6 || busy}
                className="mt-5 flex w-full max-w-xs items-center justify-center gap-2 rounded-2xl bg-primary-container py-4 text-sm font-semibold text-white shadow-lg shadow-primary/20 transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {busy ? <><Icon name="progress_activity" className="animate-spin text-lg" /> Verificando…</> : <>Verificar código <Icon name="arrow_forward" className="text-lg" /></>}
              </button>

              <button
                type="button"
                onClick={resend}
                disabled={busy}
                className="mt-4 text-xs font-semibold text-primary underline-offset-4 hover:underline disabled:opacity-50"
              >
                Reenviar código
              </button>

              <button
                type="button"
                onClick={goBack}
                disabled={busy}
                className="mt-2 text-[11px] text-on-surface-variant underline-offset-4 hover:underline disabled:opacity-50"
              >
                Cambiar número o correo
              </button>
            </div>
          </form>
        ) : (
          <>
            {mode === 'login' ? (
              <form onSubmit={submitLogin} className="flex flex-1 flex-col">
                <div className="mb-6">
                  <h2 className="mt-1.5 text-xl font-semibold">Bienvenida de nuevo</h2>
                  <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
                    Ingresa tu número y el correo con el que te registramos. Te enviaremos un código para continuar.
                  </p>
                </div>

                {phoneInput}
                {emailInput}

                {error && (
                  <div role="alert" className="mt-3 flex items-start gap-2 rounded-xl bg-error-container px-3 py-2.5 text-[11px] text-on-error-container">
                    <Icon name="error_outline" className="mt-0.5 shrink-0 text-base" />
                    <span>{error}</span>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={nationalDigits.length < 8 || !emailValid || busy}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-primary-container py-4 text-sm font-semibold text-white shadow-lg shadow-primary/20 transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {busy ? <><Icon name="progress_activity" className="animate-spin text-lg" /> Enviando código…</> : <>Enviar código <Icon name="arrow_forward" className="text-lg" /></>}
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
              <form onSubmit={submitRegister} className="flex flex-1 flex-col">
                <div className="mb-5">
                  <h2 className="mt-1.5 text-xl font-semibold">Crea tu cuenta</h2>
                  <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
                    Completa tus datos y recibe un código en tu correo para activarla.
                  </p>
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

                {emailInput}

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

                {error && (
                  <div role="alert" className="mt-3 flex items-start gap-2 rounded-xl bg-error-container px-3 py-2.5 text-[11px] text-on-error-container">
                    <Icon name="error_outline" className="mt-0.5 shrink-0 text-base" />
                    <span>{error}</span>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={!fullName.trim() || nationalDigits.length < 8 || !emailValid || !acceptPrivacy || busy}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-primary-container py-4 text-sm font-semibold text-white shadow-lg shadow-primary/20 transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {busy ? <><Icon name="progress_activity" className="animate-spin text-lg" /> Enviando código…</> : <>Enviar código <Icon name="arrow_forward" className="text-lg" /></>}
                </button>

                <div className="mt-6 flex items-start gap-2 text-[10px] leading-relaxed text-on-surface-variant">
                  <Icon name="lock" className="mt-0.5 text-sm text-primary" />
                  <span>El código vence en 5 minutos y solo se usa una vez. No lo compartas con nadie.</span>
                </div>
              </form>
            )}
          </>
        )}

        <div className="mono mt-auto pt-6 text-center text-[9px] uppercase tracking-[0.16em] text-outline">
          AuraSculpt Clinical Suite · v0.1
        </div>
      </div>
    </div>
  );
}