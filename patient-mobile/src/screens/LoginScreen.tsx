import React, { useState } from 'react';
import { COUNTRIES, composePhone, dialDigits, formatNational, splitPhone } from '../countries';
import { Icon } from '../ui';

const DEMO_NUMBERS = [
  { name: 'Camila', phone: '18295550199' },
  { name: 'Marcos', phone: '18095550241' },
  { name: 'Ana Sofía', phone: '18095550412' },
];

export function LoginScreen({ onLogin }: { onLogin: (phone: string) => Promise<void> }) {
  const initial = splitPhone('');
  const [countryCode, setCountryCode] = useState('DO');
  const [phone, setPhone] = useState(initial.national);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dial = COUNTRIES.find((c) => c.code === countryCode)?.dial ?? '+1';
  const fullNumber = composePhone(dial, phone);
  const nationalDigits = phone.replace(/\D/g, '');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onLogin(fullNumber);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos iniciar sesión. Intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  }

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

      <form onSubmit={submit} className="-mt-8 flex flex-1 flex-col rounded-t-[32px] bg-surface px-6 pb-8 pt-7">
        <div className="mb-6">
          <h2 className="mt-1.5 text-xl font-semibold">Bienvenida de nuevo</h2>
          <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
            Ingresa el número de WhatsApp con el que te registramos en el consultorio.
          </p>
        </div>

        <label htmlFor="phone" className="mb-2 block text-[11px] font-semibold text-on-surface-variant">
          Número de teléfono
        </label>
        <div className={`flex items-center rounded-2xl border bg-white py-1 pl-2 pr-4 transition-colors ${
          error ? 'border-error' : 'border-outline-variant/60 focus-within:border-primary'
        }`}>
          <select
            aria-label="País del teléfono"
            value={countryCode}
            onChange={(e) => { setCountryCode(e.target.value); setError(null); }}
            className="max-w-[120px] shrink-0 cursor-pointer bg-transparent py-3 pr-1 text-sm font-semibold text-primary outline-none"
          >
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>{c.flag} {c.name}</option>
            ))}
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
          {busy ? (
            <><Icon name="progress_activity" className="animate-spin text-lg" /> Verificando…</>
          ) : (
            <>Continuar <Icon name="arrow_forward" className="text-lg" /></>
          )}
        </button>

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
        <div className="mono mt-auto pt-6 text-center text-[9px] uppercase tracking-[0.16em] text-outline">
          AuraSculpt Clinical Suite · v0.1
        </div>
      </form>
    </div>
  );
}
