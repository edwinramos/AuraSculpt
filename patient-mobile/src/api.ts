const API_BASE = import.meta.env.VITE_API_URL ?? '/api';
const STORAGE_KEY = 'aurasculpt.patient.session';

export interface ClinicSettings {
  id?: string | null;
  clinicName: string;
  clinicSubtitle: string;
  directorName: string;
  specialtyLabel: string;
  cityCountry: string;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  rnc?: string | null;
  patientPortalSubtitle: string;
  updatedAt?: string | null;
}

export const DEFAULT_CLINIC_SETTINGS: ClinicSettings = {
  id: null,
  clinicName: 'AuraSculpt',
  clinicSubtitle: 'Suite Clínica',
  directorName: '',
  specialtyLabel: '',
  cityCountry: 'República Dominicana',
  address: null,
  phone: null,
  email: null,
  rnc: null,
  patientPortalSubtitle: 'Portal del paciente',
  updatedAt: null,
};

export type AppointmentStatus =
  | 'DepositUnderReview' | 'Confirmed' | 'InAnesthesia'
  | 'InProcedure' | 'Completed' | 'Cancelled';

export interface PatientProfile {
  id: string;
  fullName: string;
  documentId: string;
  whatsAppPhone: string;
  email?: string | null;
  acceptedPrivacyLaw17213: boolean;
  allowsSocialMediaPhotos: boolean;
}

export interface PatientSession {
  token: string;
  expiresAt: string;
  patient: PatientProfile;
}

export interface OtpChallenge {
  expiresAt: string;
  maskedEmail: string;
}

export interface RegisterAndBookResult extends PatientSession {
  appointment: PatientAppointment;
}

export interface PatientAppointment {
  id: string;
  code: string;
  treatmentName: string;
  scheduledAt: string;
  cabinName: string;
  status: AppointmentStatus;
  totalPriceDop: number;
  depositAmountDop: number;
  depositBankName: string;
  depositReference?: string | null;
  depositVoucherUrl?: string | null;
  isDepositVerified: boolean;
  balanceAmountDop: number;
  isBalancePaid: boolean;
  requiredPreOpLabs: string[];
  arePreOpLabsApproved: boolean;
  hasUploadedVoucher: boolean;
}

export interface PatientTreatment {
  id: string;
  name: string;
  description?: string | null;
  category: string;
  durationMinutes: number;
  anesthesiaLeadMinutes: number;
  priceDop: number;
  depositPercentage: number;
  defaultPreOpLabs: string[];
}

export interface AvailableSlot {
  time: string;
  startsAt: string;
}

export interface DepositAccount {
  bankName: string;
  accountNumber: string;
  accountType: string;
  holderName: string;
  currency: string;
}

export const sessionStore = {
  read(): PatientSession | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as PatientSession) : null;
    } catch { return null; }
  },
  save(session: PatientSession) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  },
  clear() {
    localStorage.removeItem(STORAGE_KEY);
  },
};

interface Problem {
  title?: string;
  detail?: string;
  errors?: Record<string, string[]>;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const session = sessionStore.read();
  const headers: Record<string, string> = {
    ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
  };
  if (!(init?.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { ...headers, ...init?.headers },
  });

  if (!res.ok) {
    if (res.status === 401) {
      sessionStore.clear();
      window.dispatchEvent(new Event('aurasculpt:unauthorized'));
    }
    const problem = await res.json().catch(() => null) as Problem | null;
    const firstError = problem?.errors ? Object.values(problem.errors).flat()[0] : undefined;
    const message = firstError || problem?.detail || problem?.title
      || (res.status === 401
        ? 'Tu sesión venció. Vuelve a iniciar sesión con tu número.'
        : `No pudimos conectar con el consultorio (HTTP ${res.status}). Intenta de nuevo.`);
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

export const api = {
  getClinicSettings: () => request<ClinicSettings>('/clinic-settings'),
  requestLoginOtp: (phone: string, email: string) =>
    request<OtpChallenge>('/patient-portal/auth/login/otp/request', {
      method: 'POST', body: JSON.stringify({ phone, email }),
    }),
  requestRegistrationOtp: (payload: {
    fullName: string;
    phone: string;
    documentId?: string;
    email: string;
    acceptedPrivacyLaw17213: boolean;
    allowsSocialMediaPhotos?: boolean;
    treatmentId: string;
    scheduledAt: string;
    depositBankName?: string;
    hasVoucher?: boolean;
  }) => request<OtpChallenge>('/patient-portal/auth/register/otp/request', {
    method: 'POST', body: JSON.stringify(payload),
  }),
  verifyOtp: (phone: string, email: string, code: string) =>
    request<PatientSession>('/patient-portal/auth/otp/verify', {
      method: 'POST', body: JSON.stringify({ phone, email, code }),
    }),
  verifyRegistrationOtp: (payload: {
    fullName: string;
    phone: string;
    documentId?: string;
    email: string;
    acceptedPrivacyLaw17213: boolean;
    allowsSocialMediaPhotos?: boolean;
    code: string;
    treatmentId: string;
    scheduledAt: string;
    depositBankName?: string;
    voucher?: File;
  }) => {
    const form = new FormData();
    form.append('fullName', payload.fullName);
    form.append('phone', payload.phone);
    if (payload.documentId) form.append('documentId', payload.documentId);
    form.append('email', payload.email);
    form.append('acceptedPrivacyLaw17213', String(payload.acceptedPrivacyLaw17213));
    form.append('allowsSocialMediaPhotos', String(!!payload.allowsSocialMediaPhotos));
    form.append('code', payload.code);
    form.append('treatmentId', payload.treatmentId);
    form.append('scheduledAt', payload.scheduledAt);
    if (payload.depositBankName) form.append('depositBankName', payload.depositBankName);
    if (payload.voucher) form.append('voucher', payload.voucher);
    return request<RegisterAndBookResult>('/patient-portal/auth/register/verify', {
      method: 'POST', body: form,
    });
  },
  me: () => request<PatientProfile>('/patient-portal/me'),
  appointments: () => request<PatientAppointment[]>('/patient-portal/appointments'),
  treatments: () => request<PatientTreatment[]>('/patient-portal/treatments'),
  depositAccounts: () => request<DepositAccount[]>('/patient-portal/deposit-accounts'),
  availability: (date: string) =>
    request<AvailableSlot[]>(`/patient-portal/availability?date=${encodeURIComponent(date)}`),
  book: (payload: {
    treatmentId: string;
    scheduledAt: string;
    depositBankName?: string;
    voucher?: File;
  }) => {
    const form = new FormData();
    form.append('treatmentId', payload.treatmentId);
    form.append('scheduledAt', payload.scheduledAt);
    if (payload.depositBankName) form.append('depositBankName', payload.depositBankName);
    if (payload.voucher) form.append('voucher', payload.voucher);
    return request<PatientAppointment>('/patient-portal/appointments', {
      method: 'POST', body: form,
    });
  },
  uploadVoucher: (appointmentId: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<PatientAppointment>(`/patient-portal/appointments/${appointmentId}/voucher`, {
      method: 'POST', body: form,
    });
  },
  voucherBlob: async (appointmentId: string): Promise<Blob> => {
    const session = sessionStore.read();
    const res = await fetch(`${API_BASE}/patient-portal/appointments/${appointmentId}/voucher`, {
      headers: session?.token ? { Authorization: `Bearer ${session.token}` } : {},
    });
    if (res.status === 401) {
      sessionStore.clear();
      window.dispatchEvent(new Event('aurasculpt:unauthorized'));
    }
    if (!res.ok) throw new Error('No se pudo cargar el comprobante. Vuelve a iniciar sesión.');
    return res.blob();
  },
};
