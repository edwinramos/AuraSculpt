import React, { useEffect, useMemo, useState } from 'react';
import { COUNTRIES, composePhone, dialDigits, splitPhone } from '../countries';

interface Props {
  value: string;
  onChange: (fullNumber: string) => void;
  id?: string;
  required?: boolean;
}

/** Selector de país + número local. Guarda siempre el número completo en E.164. */
export const CountryPhoneInput: React.FC<Props> = ({ value, onChange, id, required = false }) => {
  const initial = useMemo(() => splitPhone(value), []);
  const [countryCode, setCountryCode] = useState(
    COUNTRIES.find((c) => c.dial === initial.dial)?.code ?? 'DO');
  useEffect(() => {
    const code = COUNTRIES.find((c) => c.dial === splitPhone(value).dial)?.code ?? 'DO';
    setCountryCode(code);
  }, [value]);

  const dial = COUNTRIES.find((c) => c.code === countryCode)?.dial ?? '+1';
  const national = splitPhone(value).national;

  return (
    <div className="mt-1 flex gap-2">
      <select
        aria-label="Código de área"
        value={countryCode}
        onChange={(e) => {
          setCountryCode(e.target.value);
          const nextDial = COUNTRIES.find((c) => c.code === e.target.value)?.dial ?? '+1';
          onChange(composePhone(nextDial, national));
        }}
        className="w-14 shrink-0 border border-outline-variant/50 rounded-lg px-1 py-1.5 text-xs font-semibold focus:border-primary/50 focus:outline-none"
      >
        {COUNTRIES.map((c) => (
          <option key={c.code} value={c.code}>{c.flag} {c.name}</option>
        ))}
      </select>
      <span className="mono text-[9px] font-bold text-on-surface-variant tabular-nums">
        +{dialDigits(dial)}
      </span>
      <input
        id={id}
        required={required}
        inputMode="tel"
        autoComplete="tel-national"
        value={national}
        onChange={(e) => onChange(composePhone(dial, e.target.value))}
        placeholder="829 555 0199"
        className="min-w-0 flex-1 border border-outline-variant/50 rounded-lg px-3 py-1.5 text-xs font-mono leading-tight focus:border-primary/50 focus:outline-none"
      />
    </div>
  );
};
