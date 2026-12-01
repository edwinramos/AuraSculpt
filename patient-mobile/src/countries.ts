export interface Country {
  code: string;
  name: string;
  dial: string;
  flag: string;
}

/** República Dominicana primero: es el consultorio y el valor por defecto. */
export const COUNTRIES: Country[] = [
  { code: 'DO', name: 'Rep. Dominicana', dial: '+1', flag: '🇩🇴' },
  { code: 'US', name: 'Estados Unidos', dial: '+1', flag: '🇺🇸' },
  { code: 'PR', name: 'Puerto Rico', dial: '+1', flag: '🇵🇷' },
  { code: 'MX', name: 'México', dial: '+52', flag: '🇲🇽' },
  { code: 'CO', name: 'Colombia', dial: '+57', flag: '🇨🇴' },
  { code: 'AR', name: 'Argentina', dial: '+54', flag: '🇦🇷' },
  { code: 'ES', name: 'España', dial: '+34', flag: '🇪🇸' },
  { code: 'CL', name: 'Chile', dial: '+56', flag: '🇨🇱' },
  { code: 'PE', name: 'Perú', dial: '+51', flag: '🇵🇪' },
  { code: 'VE', name: 'Venezuela', dial: '+58', flag: '🇻🇪' },
  { code: 'EC', name: 'Ecuador', dial: '+593', flag: '🇪🇨' },
  { code: 'GT', name: 'Guatemala', dial: '+502', flag: '🇬🇹' },
  { code: 'HN', name: 'Honduras', dial: '+504', flag: '🇭🇳' },
  { code: 'SV', name: 'El Salvador', dial: '+503', flag: '🇸🇻' },
  { code: 'NI', name: 'Nicaragua', dial: '+505', flag: '🇳🇮' },
  { code: 'CR', name: 'Costa Rica', dial: '+506', flag: '🇨🇷' },
  { code: 'PA', name: 'Panamá', dial: '+507', flag: '🇵🇦' },
  { code: 'UY', name: 'Uruguay', dial: '+598', flag: '🇺🇾' },
  { code: 'PY', name: 'Paraguay', dial: '+595', flag: '🇵🇾' },
  { code: 'BO', name: 'Bolivia', dial: '+591', flag: '🇧🇴' },
  { code: 'CU', name: 'Cuba', dial: '+53', flag: '🇨🇺' },
];

export const dialDigits = (dial: string) => dial.replace(/\D/g, '');

export function composePhone(dial: string, national: string): string {
  return dialDigits(dial) + national.replace(/\D/g, '');
}

/** Recupera el indicativo de un número ya guardado para mostrarlo en el dropdown. */
export function splitPhone(value: string): { dial: string; national: string } {
  const digits = value.replace(/\D/g, '');
  const sorted = [...COUNTRIES].sort(
    (a, b) => dialDigits(b.dial).length - dialDigits(a.dial).length);
  const match = sorted.find(
    (c) => digits.startsWith(dialDigits(c.dial)) && digits.length > dialDigits(c.dial).length);
  if (!match) {
    const exact = COUNTRIES.find((c) => dialDigits(c.dial) === digits);
    return { dial: exact?.dial ?? '+1', national: '' };
  }
  return { dial: match.dial, national: digits.slice(dialDigits(match.dial).length) };
}

export function formatNational(raw: string): string {
  const n = raw.replace(/\D/g, '');
  if (n.length <= 6) return n.replace(/(\d{3})(?=\d)/g, '$1 ');
  return `${n.slice(0, 3)} ${n.slice(3, 6)}${n.length > 6 ? ' ' + n.slice(6) : ''}`;
}
