export interface ClinicSettingsDto {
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

export interface UpdateClinicSettingsRequest {
  clinicName: string;
  clinicSubtitle?: string | null;
  directorName?: string | null;
  specialtyLabel?: string | null;
  cityCountry?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  rnc?: string | null;
  patientPortalSubtitle?: string | null;
}

export const DEFAULT_CLINIC_SETTINGS: ClinicSettingsDto = {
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

export interface TreatmentDto {
  id: string;
  name: string;
  description?: string;
  category: string;
  durationMinutes: number;
  anesthesiaLeadMinutes: number;
  priceDop: number;
  depositPercentage: number;
  defaultPreOpLabs?: string[];
  isActive: boolean;
}

export interface ProcedureCategoryDto {
  id: string;
  name: string;
  isActive: boolean;
}

export interface BankAccountDto {
  id: string;
  bankName: string;
  accountNumber: string;
  accountType: string;
  holderName: string;
  holderDocument: string;
  currency: 'DOP' | 'USD';
  isActive: boolean;
}

export interface CabinDto {
  id: string;
  name: string;
  description?: string;
  isActive: boolean;
}

export interface PatientDto {
  id: string;
  documentId: string;
  fullName: string;
  whatsAppPhone: string;
  email?: string;
  acceptedPrivacyLaw17213: boolean;
  allowsSocialMediaPhotos: boolean;
}

export interface SupplyUsageDto {
  medicalSupplyId: string;
  supplyName: string;
  lotNumber: string;
  quantityUsed: number;
  unitCostUsd: number;
}

export type AppointmentStatus =
  | 'DepositUnderReview'
  | 'Confirmed'
  | 'InAnesthesia'
  | 'InProcedure'
  | 'Completed'
  | 'Cancelled';

export interface AppointmentDto {
  id: string;
  code: string;
  patientId: string;
  patientName: string;
  patientDocumentId: string;
  patientWhatsApp: string;
  patientAllowsSocialMedia: boolean;
  treatmentId: string;
  treatmentName: string;
  anesthesiaLeadMinutes: number;
  scheduledAt: string;
  cabinName: string;
  status: AppointmentStatus;
  totalPriceDop: number;
  depositAmountDop: number;
  depositBankName: string;
  depositReference?: string;
  depositVoucherUrl?: string;
  isDepositVerified: boolean;
  balanceAmountDop: number;
  isBalancePaid: boolean;
  balancePaymentMethod?: 'BankTransfer' | 'CardPos' | 'Cash';
  anesthesiaAppliedAt?: string;
  requiredPreOpLabs?: string[];
  arePreOpLabsApproved?: boolean;
  whatsAppDirectUrl: string;
  suppliesUsed: SupplyUsageDto[];
  hasUploadedVoucher?: boolean;
}

export interface MedicalSupplyDto {
  id: string;
  code: string;
  name: string;
  category: 'HyaluronicAcid' | 'BotulinumToxin' | 'Biostimulator' | 'SurgicalMaterial';
  unitName: string;
  storageLocation: string;
  preferredSupplier?: string;
  currentLotNumber?: string;
  currentLotExpiry?: string;
  stockQuantity: number;
  minStockThreshold: number;
  unitCostUsd: number;
  patientPriceUsd: number;
  stockStatus: 'OPTIMO' | 'PEDIR_PRONTO' | 'STOCK_CRITICO';
}

export interface SupplierPurchaseItemDto {
  id: string;
  medicalSupplyId: string;
  supplyName: string;
  lotNumber: string;
  expiryDate: string;
  quantity: number;
  unitCost: number;
  subtotal: number;
}

export interface StockImpactPreviewDto {
  medicalSupplyId: string;
  supplyName: string;
  previousStock: number;
  newStock: number;
  updatedAverageCostUsd: number;
}

export interface SupplierPurchaseDto {
  id: string;
  supplierName: string;
  invoiceNumber: string;
  purchaseDate: string;
  paymentTerm: 'Cash' | 'Credit30Days';
  dueDate?: string | null;
  paymentStatus: 'Paid' | 'Pending';
  paidAt?: string | null;
  currency: string;
  subtotal: number;
  taxItbis: number;
  total: number;
  equivalentTotalDop: number;
  invoicePhotoUrl?: string;
  items: SupplierPurchaseItemDto[];
  stockImpacts: StockImpactPreviewDto[];
}

export interface InvoiceOcrLine {
  supplyName?: string;
  lotNumber?: string;
  expiryDate?: string;
  quantity?: number;
  unitCost?: number;
}

export interface InvoiceOcrResult {
  supplierName?: string;
  invoiceNumber?: string;
  purchaseDate?: string;
  currency?: string;
  subtotal?: number;
  taxItbis?: number;
  total?: number;
  lines: InvoiceOcrLine[];
}

export type CashMovementType =
  | 'Deposit50'
  | 'BalanceSettlement'
  | 'FullAppointmentPayment'
  | 'SupplierPurchase';

export interface CashMovementDto {
  id: string;
  occurredAt: string;
  direction: 'IN' | 'OUT';
  movementType: CashMovementType;
  referenceCode: string;
  patientId?: string | null;
  appointmentId?: string | null;
  purchaseId?: string | null;
  counterpartyName: string;
  concept: string;
  paymentChannel: string;
  originalCurrency: string;
  originalAmount: number;
  amountDop: number;
  amountUsd: number;
}

export interface DailyFinancialLedgerDto {
  date: string;
  totalVerifiedDepositsDop: number;
  verifiedDepositsCount: number;
  depositsByBank: { bankName: string; amountDop: number }[];
  totalSettledBalancesDop: number;
  completedPatientsCount: number;
  balancesByMethod: { methodName: string; amountDop: number }[];
  totalBilledTodayDop: number;
  equivalentTotalBilledUsd: number;
  totalVialsConsumed: number;
  totalSuppliesCostUsd: number;
  grossClinicalMarginPercent: number;
  refrigeratorSupplies: MedicalSupplyDto[];
  appointmentsLedger: AppointmentDto[];
  pendingSupplierPayables: {
    purchaseId: string;
    supplierName: string;
    invoiceNumber: string;
    dueDate?: string;
    totalUsd: number;
    equivalentDop: number;
  }[];
  movements?: CashMovementDto[];
}

const API_BASE = import.meta.env.VITE_API_URL ?? '/api';
const TOKEN_STORAGE_KEY = 'aurasculpt_clinic_token';
const USER_STORAGE_KEY = 'aurasculpt_clinic_user';

export type UserRole = 'Admin' | 'Medico' | 'Recepcionista' | 'Contador';

export interface UserDto {
  id: string;
  documentId: string;
  fullName: string;
  email?: string;
  role: UserRole;
  isActive: boolean;
}

export interface UserSession {
  token: string;
  expires: string;
  user: UserDto;
}

export type DgiiEnvironment = 'Certification' | 'Production';
export type DgiiStatus = 'Pending' | 'Sent' | 'Acknowledged' | 'Rejected' | 'Cancelled';
export type NcfType = 'CreditoFiscal' | 'Consumo' | 'Servicios' | 'ServiciosExento' | 'Mixto' | 'RegimenEspecial' | 'NotaCredito' | 'NotaDebito' | 'Anulacion' | 'Sustitucion' | 'Exportacion';

export interface DgiiConfigDto {
  rnc: string;
  razonSocial: string;
  nombreComercial: string;
  environment: DgiiEnvironment;
  webhookUrl: string | null;
  isActive: boolean;
}

export interface CreateDgiiConfigRequest {
  rnc: string;
  razonSocial: string;
  nombreComercial: string;
  apiKey: string;
  apiSecret: string;
  certificatePfx: string;
  certificatePassword: string;
  environment: DgiiEnvironment;
  webhookUrl?: string | null;
}

export interface NcfSequenceDto {
  id: string;
  type: NcfType;
  current: number;
  start: number;
  end: number;
  expirationDate: string;
  isActive: boolean;
}

export interface CreateNcfSequenceRequest {
  type: NcfType;
  start: number;
  end: number;
  expirationDate: string;
}

export interface DgiiSubmissionDto {
  id: string;
  appointmentId: string;
  type: NcfType;
  ncf: string;
  status: DgiiStatus;
  trackId: string | null;
  errorMessage: string | null;
  retryCount: number;
  sentAt: string;
  acknowledgedAt: string | null;
}

export interface InvoiceGeneratedResult {
  submissionId: string;
  ncf: string;
  xmlSigned: string;
  pdfBase64: string;
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function getStoredUser(): UserDto | null {
  const raw = localStorage.getItem(USER_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserDto;
  } catch {
    return null;
  }
}

export function setStoredSession(session: UserSession): void {
  localStorage.setItem(TOKEN_STORAGE_KEY, session.token);
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(session.user));
}

export function clearStoredSession(): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const isFormData = init?.body instanceof FormData;
  const headers: Record<string, string> = {
    // Solo forzar JSON si NO es FormData (el navegador necesita el boundary de multipart)
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/login')) {
      clearStoredSession();
      window.dispatchEvent(new Event('aurasculpt:unauthorized'));
    }
    const errText = await res.text();
    let message = errText;
    try {
      const parsed = JSON.parse(errText);
      const firstError = parsed?.errors
        ? (Object.values(parsed.errors).flat()[0] as string | undefined)
        : undefined;
      if (firstError) message = firstError;
      else if (parsed?.message) message = parsed.message;
      else if (parsed?.detail) message = parsed.detail;
      else if (parsed?.title) message = parsed.title;
    } catch {
      // ignore non-json
    }
    throw new Error(message || `Error HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getClinicSettings: () => request<ClinicSettingsDto>('/clinic-settings'),
  updateClinicSettings: (payload: UpdateClinicSettingsRequest) =>
    request<ClinicSettingsDto>('/clinic-settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getTreatments: () => request<TreatmentDto[]>('/treatments?onlyActive=false'),
  createTreatment: (payload: Omit<TreatmentDto, 'id' | 'isActive'>) =>
    request<TreatmentDto>('/treatments', { method: 'POST', body: JSON.stringify(payload) }),
  updateTreatment: (id: string, payload: Omit<TreatmentDto, 'id' | 'isActive'>) =>
    request<TreatmentDto>(`/treatments/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  toggleTreatment: (id: string, isActive: boolean) =>
    request<TreatmentDto>(`/treatments/${id}/active`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    }),
  deleteTreatment: (id: string) =>
    request<{ id: string; deleted: boolean; message: string }>(`/treatments/${id}`, {
      method: 'DELETE',
    }),

  getTreatmentCategories: () => request<ProcedureCategoryDto[]>('/treatment-categories'),
  createTreatmentCategory: (name: string) =>
    request<ProcedureCategoryDto>('/treatment-categories', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),

  getBankAccounts: () => request<BankAccountDto[]>('/bank-accounts?onlyActive=false'),
  createBankAccount: (payload: Omit<BankAccountDto, 'id' | 'isActive'>) =>
    request<BankAccountDto>('/bank-accounts', { method: 'POST', body: JSON.stringify(payload) }),
  toggleBankAccount: (id: string, isActive: boolean) =>
    request<BankAccountDto>(`/bank-accounts/${id}/active`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    }),

  getCabins: () => request<CabinDto[]>('/cabins?onlyActive=false'),
  createCabin: (payload: { name: string; description?: string }) =>
    request<CabinDto>('/cabins', { method: 'POST', body: JSON.stringify(payload) }),
  updateCabin: (id: string, payload: { name: string; description?: string }) =>
    request<CabinDto>(`/cabins/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  toggleCabin: (id: string, isActive: boolean) =>
    request<CabinDto>(`/cabins/${id}/active`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    }),
  deleteCabin: (id: string) =>
    request<{ id: string; deleted: boolean; message: string }>(`/cabins/${id}`, {
      method: 'DELETE',
    }),

  getPatients: () => request<PatientDto[]>('/patients'),
  upsertPatient: (payload: Omit<PatientDto, 'id'>) =>
    request<PatientDto>('/patients', { method: 'POST', body: JSON.stringify(payload) }),

  getAppointments: () => request<AppointmentDto[]>('/appointments'),
  bookAppointment: (payload: {
    patientDocumentId: string;
    patientFullName: string;
    patientWhatsAppPhone: string;
    patientEmail?: string;
    acceptedPrivacyLaw17213: boolean;
    allowsSocialMediaPhotos: boolean;
    treatmentId: string;
    scheduledAt: string;
    cabinName?: string;
    depositBankName?: string;
    depositReference?: string;
  }) => request<AppointmentDto>('/appointments', { method: 'POST', body: JSON.stringify(payload) }),
  verifyDeposit: (
    id: string,
    payload?: { depositBankName?: string; depositReference?: string }
  ) =>
    request<AppointmentDto>(`/appointments/${id}/verify-deposit`, {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    }),
  rescheduleAppointment: (id: string, scheduledAt: string, cabinName?: string) =>
    request<AppointmentDto>(`/appointments/${id}/reschedule`, {
      method: 'PUT',
      body: JSON.stringify({ scheduledAt, cabinName }),
    }),
  assignAppointmentCabin: (id: string, cabinName: string) =>
    request<AppointmentDto>(`/appointments/${id}/cabin`, {
      method: 'PUT',
      body: JSON.stringify({ cabinName }),
    }),
  startAnesthesia: (id: string) =>
    request<AppointmentDto>(`/appointments/${id}/start-anesthesia`, { method: 'POST' }),
  completeAppointment: (
    id: string,
    balancePaymentMethod: 'BankTransfer' | 'CardPos' | 'Cash',
    suppliesConsumed: { medicalSupplyId: string; quantityUsed: number }[]
  ) =>
    request<AppointmentDto>(`/appointments/${id}/complete`, {
      method: 'POST',
      body: JSON.stringify({ balancePaymentMethod, suppliesConsumed }),
    }),

  getSupplies: () => request<MedicalSupplyDto[]>('/inventory/supplies'),
  createSupply: (payload: {
    code: string;
    name: string;
    category: MedicalSupplyDto['category'];
    unitName: string;
    storageLocation: string;
    preferredSupplier?: string;
    currentLotNumber?: string;
    currentLotExpiry?: string;
    initialStock: number;
    minStockThreshold: number;
    unitCostUsd: number;
    patientPriceUsd: number;
  }) => request<MedicalSupplyDto>('/inventory/supplies', { method: 'POST', body: JSON.stringify(payload) }),

  getPurchases: () => request<SupplierPurchaseDto[]>('/purchases'),
  registerPurchase: (payload: {
    supplierName: string;
    invoiceNumber: string;
    purchaseDate: string;
    paymentTerm: 'Cash' | 'Credit30Days';
    dueDate?: string | null;
    currency: string;
    applyItbis: boolean;
    invoicePhotoUrl?: string;
    items: {
      medicalSupplyId: string;
      lotNumber: string;
      expiryDate: string;
      quantity: number;
      unitCost: number;
    }[];
  }) => request<SupplierPurchaseDto>('/purchases', { method: 'POST', body: JSON.stringify(payload) }),
  updatePurchase: (
    id: string,
    payload: {
      supplierName: string;
      invoiceNumber: string;
      purchaseDate: string;
      paymentTerm: 'Cash' | 'Credit30Days';
      dueDate?: string | null;
      currency: string;
      applyItbis: boolean;
      invoicePhotoUrl?: string;
      items: {
        medicalSupplyId: string;
        lotNumber: string;
        expiryDate: string;
        quantity: number;
        unitCost: number;
      }[];
    }
  ) =>
    request<SupplierPurchaseDto>(`/purchases/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  markPurchasePaid: (id: string) =>
    request<SupplierPurchaseDto>(`/purchases/${id}/mark-paid`, { method: 'POST' }),

  // OCR factura de compra
  processInvoiceOcr: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<InvoiceOcrResult>('/purchases/ocr', {
      method: 'POST',
      body: form,
    });
  },

  getDailyLedger: () => request<DailyFinancialLedgerDto>('/finance/daily-ledger'),

  // ── Facturación electrónica DGII (e-CF) ──
  getDgiiConfig: () => request<DgiiConfigDto | null>('/invoicing/config').catch((e: unknown) => {
    if (e instanceof Error && e.message.includes('404')) return null;
    throw e;
  }),
  createDgiiConfig: (payload: CreateDgiiConfigRequest) =>
    request<DgiiConfigDto>('/invoicing/config', { method: 'POST', body: JSON.stringify(payload) }),
  setDgiiConfigActive: (active: boolean) =>
    request<void>('/invoicing/config/active', { method: 'PATCH', body: JSON.stringify(active) }),

  getNcfSequences: () => request<NcfSequenceDto[]>('/invoicing/sequences'),
  createNcfSequence: (payload: CreateNcfSequenceRequest) =>
    request<NcfSequenceDto>('/invoicing/sequences', { method: 'POST', body: JSON.stringify(payload) }),
  setNcfSequenceActive: (id: string, active: boolean) =>
    request<NcfSequenceDto>(`/invoicing/sequences/${id}/active`, { method: 'PATCH', body: JSON.stringify({ active }) }),

  getSubmissions: (appointmentId?: string, status?: string) => {
    const params = new URLSearchParams();
    if (appointmentId) params.set('appointmentId', appointmentId);
    if (status) params.set('status', status);
    const qs = params.toString();
    return request<DgiiSubmissionDto[]>(`/invoicing/submissions${qs ? `?${qs}` : ''}`);
  },

  generateInvoice: (appointmentId: string, type: NcfType) =>
    request<InvoiceGeneratedResult>('/invoicing/generate', {
      method: 'POST',
      body: JSON.stringify({ appointmentId, type }),
    }),
  dispatchPending: () => request<{ message: string }>('/invoicing/dispatch', { method: 'POST' }),

  login: (documentId: string, password: string) =>
    request<UserSession>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ documentId, password }),
    }),
  me: () => request<UserDto>('/auth/me'),
  listUsers: () => request<UserDto[]>('/auth/users'),
  registerUser: (payload: {
    documentId: string;
    fullName: string;
    email?: string;
    password: string;
    role: UserRole;
  }) =>
    request<UserSession>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  toggleUserActive: (id: string) =>
    request<UserDto>(`/auth/users/${id}/toggle-active`, { method: 'PATCH' }),
};
