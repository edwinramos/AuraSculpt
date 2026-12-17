import React, { useEffect, useState, useCallback } from 'react';
import {
  api,
  AppointmentDto,
  BankAccountDto,
  ClinicSettingsDto,
  DEFAULT_CLINIC_SETTINGS,
  CabinDto,
  clearStoredSession,
  DailyFinancialLedgerDto,
  getStoredToken,
  getStoredUser,
  MedicalSupplyDto,
  PatientDto,
  ProcedureCategoryDto,
  SupplierPurchaseDto,
  TreatmentDto,
  UserDto,
  UserRole,
} from './api';
import { AgendaCalendarView } from './views/AgendaCalendarView';
import { AppointmentTrackingView } from './views/AppointmentTrackingView';
import {
  BookAppointmentView,
  CatalogAndBanksView,
} from './views/ClinicViews';
import { FinanceLedgerView } from './views/FinanceLedgerView';
import { InventoryAndPurchasesView } from './views/InventoryAndPurchasesView';
import { InvoicingView } from './views/InvoicingView';
import { LoginView } from './views/LoginView';
import { PatientsView } from './views/PatientsView';
import { ClinicSettingsView } from './views/ClinicSettingsView';
import { UsersView } from './views/UsersView';

type ModuleKey =
  | 'agenda'
  | 'seguimiento'
  | 'pacientes'
  | 'inventario'
  | 'caja'
  | 'facturacion'
  | 'configuracion'
  | 'clinica'
  | 'usuarios';

const ROLE_PERMISSIONS: Record<UserRole, ModuleKey[]> = {
  Admin: ['agenda', 'seguimiento', 'pacientes', 'inventario', 'caja', 'facturacion', 'configuracion', 'clinica', 'usuarios'],
  Medico: ['agenda', 'seguimiento', 'pacientes', 'inventario'],
  Recepcionista: ['agenda', 'seguimiento', 'pacientes', 'caja'],
  Contador: ['caja', 'inventario', 'seguimiento', 'facturacion'],
};

const ROLE_LABELS: Record<UserRole, string> = {
  Admin: 'Administrador',
  Medico: 'Médico',
  Recepcionista: 'Recepcionista',
  Contador: 'Contador',
};

const DEFAULT_FALLBACK_CABINS: CabinDto[] = [
  {
    id: 'fallback-consultorio',
    name: 'Consultorio',
    description: 'Evaluación médica de 1ra vez, historia clínica y diagnóstico facial.',
    isActive: true,
  },
  {
    id: 'fallback-cabina-1',
    name: 'Cabina 1',
    description: 'Armonización facial, ácido hialurónico y neuromodulación.',
    isActive: true,
  },
  {
    id: 'fallback-cabina-2',
    name: 'Cabina 2',
    description: 'Quirúrgica ambulatoria (Bichectomía, Lipo de Papada) y bioestimuladores.',
    isActive: true,
  },
];

export const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<UserDto | null>(() =>
    getStoredToken() ? getStoredUser() : null
  );
  const [activeModule, setActiveModule] = useState<ModuleKey>('agenda');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showNewAppointmentModal, setShowNewAppointmentModal] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [focusedAppointmentId, setFocusedAppointmentId] = useState<string | null>(null);

  const [treatments, setTreatments] = useState<TreatmentDto[]>([]);
  const [categories, setCategories] = useState<ProcedureCategoryDto[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccountDto[]>([]);
  const [cabins, setCabins] = useState<CabinDto[]>(DEFAULT_FALLBACK_CABINS);
  const [patients, setPatients] = useState<PatientDto[]>([]);
  const [appointments, setAppointments] = useState<AppointmentDto[]>([]);
  const [pendingSubmissionCount, setPendingSubmissionCount] = useState(0);
  const [supplies, setSupplies] = useState<MedicalSupplyDto[]>([]);
  const [purchases, setPurchases] = useState<SupplierPurchaseDto[]>([]);
  const [ledger, setLedger] = useState<DailyFinancialLedgerDto | null>(null);
  const [clinicSettings, setClinicSettings] = useState<ClinicSettingsDto>(DEFAULT_CLINIC_SETTINGS);
  const [apiError, setApiError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      setApiError(null);
      const [t, cats, b, cab, pat, a, s, p, l, subs, cs] = await Promise.all([
        api.getTreatments(),
        api.getTreatmentCategories(),
        api.getBankAccounts(),
        api.getCabins().catch(() => DEFAULT_FALLBACK_CABINS),
        api.getPatients(),
        api.getAppointments(),
        api.getSupplies(),
        api.getPurchases(),
        api.getDailyLedger(),
        api.getSubmissions().catch(() => []),
        api.getClinicSettings().catch(() => DEFAULT_CLINIC_SETTINGS),
      ]);
      setTreatments(t);
      setCategories(cats);
      setBankAccounts(b);
      setCabins(cab);
      setPatients(pat);
      setAppointments(a);
      setSupplies(s);
      setPurchases(p);
      setLedger(l);
      setPendingSubmissionCount(
        subs.filter((x) => x.status === 'Pending' || x.status === 'Sent').length,
      );
      setClinicSettings(cs);
    } catch (e: any) {
      setApiError(e.message ?? 'No se pudo conectar con la API .NET 10');
    }
  }, []);

  useEffect(() => {
    api.getClinicSettings().then(setClinicSettings).catch(() => {});
  }, []);

  useEffect(() => {
    document.title = `${clinicSettings.clinicName} · ${clinicSettings.clinicSubtitle}`;
  }, [clinicSettings.clinicName, clinicSettings.clinicSubtitle]);

  useEffect(() => {
    const onUnauthorized = () => setCurrentUser(null);
    window.addEventListener('aurasculpt:unauthorized', onUnauthorized);
    return () => window.removeEventListener('aurasculpt:unauthorized', onUnauthorized);
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    const allowed = ROLE_PERMISSIONS[currentUser.role] ?? ['agenda'];
    if (!allowed.includes(activeModule)) {
      setActiveModule(allowed[0]);
    }
  }, [currentUser, activeModule]);

  useEffect(() => {
    if (!currentUser) return;
    api.me().then(setCurrentUser).catch(() => {});
    loadAll();
  }, [currentUser?.id, loadAll]);

  const handleLogout = () => {
    clearStoredSession();
    setCurrentUser(null);
  };

  if (!currentUser) {
    return <LoginView clinicSettings={clinicSettings} onLoggedIn={(user) => setCurrentUser(user)} />;
  }

  const allowedModules = ROLE_PERMISSIONS[currentUser.role] ?? ['agenda'];
  const initials = currentUser.fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0].toUpperCase())
    .join('');

  const todayLocal = new Date();
  const isSameLocalDay = (iso: string) => {
    const d = new Date(iso);
    return (
      d.getFullYear() === todayLocal.getFullYear() &&
      d.getMonth() === todayLocal.getMonth() &&
      d.getDate() === todayLocal.getDate()
    );
  };

  const todayApprovedCount = appointments.filter(
    (a) => a.status !== 'Cancelled' && isSameLocalDay(a.scheduledAt)
  ).length;
  const unconfirmedAppointmentsCount = appointments.filter(
    (a) => a.status !== 'Cancelled' && !a.isDepositVerified
  ).length;
  const inventoryAlertsCount =
    supplies.filter((s) => s.stockStatus === 'STOCK_CRITICO').length +
    purchases.filter((p) => p.paymentStatus === 'Pending').length;

  // MÓDULOS DEL MENÚ LATERAL
  const navItems: { key: ModuleKey; label: string; icon: string; badge?: number }[] = [
    {
      key: 'agenda',
      label: 'Agenda',
      icon: 'calendar_today',
      badge: todayApprovedCount || undefined,
    },
    {
      key: 'seguimiento',
      label: 'Seguimiento de Citas',
      icon: 'pending_actions',
      badge: unconfirmedAppointmentsCount || undefined,
    },
    {
      key: 'pacientes',
      label: 'Pacientes (Expedientes)',
      icon: 'clinical_notes',
      badge: patients.length || undefined,
    },
    {
      key: 'inventario',
      label: 'Inventario & Compras',
      icon: 'inventory_2',
      badge: inventoryAlertsCount || undefined,
    },
    {
      key: 'caja',
      label: 'Caja & Contabilidad',
      icon: 'payments',
    },
    {
      key: 'facturacion',
      label: 'Facturación e-CF',
      icon: 'receipt_long',
      badge: pendingSubmissionCount || undefined,
    },
    {
      key: 'configuracion',
      label: 'Catálogo, Cabinas & Cuentas',
      icon: 'tune',
    },
    {
      key: 'clinica',
      label: 'Configuración de Clínica',
      icon: 'domain',
    },
    {
      key: 'usuarios',
      label: 'Usuarios y Roles',
      icon: 'manage_accounts',
    },
  ];

  const visibleNavItems = navItems.filter((item) => allowedModules.includes(item.key));

  const handleOpenPatientRecord = (patientId: string) => {
    setSelectedPatientId(patientId);
    setActiveModule('pacientes');
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface">
      {/* SIDEBAR COHESIVO — se puede colapsar a solo iconos */}
      <aside
        className={`fixed left-0 top-0 h-full bg-white z-50 flex flex-col justify-between border-r border-outline-variant/30 shadow-xs transition-all duration-200 ${
          sidebarCollapsed ? 'w-[76px]' : 'w-[260px]'
        }`}
      >
        <div>
          <div
            className={`flex items-center border-b border-outline-variant/20 ${
              sidebarCollapsed ? 'justify-center p-3' : 'p-5 gap-3'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-primary-container flex items-center justify-center text-white font-bold shrink-0">
              {(clinicSettings.clinicName.trim().charAt(0) || 'A').toUpperCase()}
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="text-[15px] font-bold tracking-wider uppercase leading-tight truncate">
                  {clinicSettings.clinicName}
                </div>
                <div className="mono text-[10px] text-on-surface-variant uppercase truncate">
                  {clinicSettings.directorName || clinicSettings.clinicSubtitle}
                </div>
              </div>
            )}
          </div>

          {!sidebarCollapsed && (
            <div className="px-4 pt-4 pb-1 mono text-[10px] text-on-surface-variant uppercase tracking-wider">
              Módulos del Consultorio
            </div>
          )}

          <nav className={`flex flex-col gap-1 text-sm ${sidebarCollapsed ? 'p-2' : 'p-3'}`}>
            {visibleNavItems.map((item) => {
              const isActive = activeModule === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => setActiveModule(item.key)}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`rounded-lg text-left transition-all ${
                    sidebarCollapsed
                      ? `flex flex-col items-center gap-1 px-0 py-3 ${isActive ? 'bg-primary-container text-white shadow-xs' : 'text-on-surface-variant hover:bg-surface-container-low'}`
                      : `flex items-center justify-between px-3.5 py-2.5 ${isActive ? 'bg-primary-container text-white font-medium shadow-xs' : 'text-on-surface-variant hover:bg-surface-container-low'}`
                  }`}
                >
                  <div className={`flex items-center ${sidebarCollapsed ? 'flex-col gap-1' : 'gap-2.5'}`}>
                    <span className="material-symbols-outlined text-lg">{item.icon}</span>
                    {!sidebarCollapsed && <span className="text-xs">{item.label}</span>}
                  </div>
                  {!sidebarCollapsed && item.badge !== undefined && (
                    <span
                      className={`mono text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                        isActive
                          ? 'bg-white text-primary'
                          : 'bg-secondary-container text-on-secondary-container'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {!sidebarCollapsed && (
          <div className="p-4 border-t border-outline-variant/20 bg-surface-container-low/40 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary-container text-white font-bold flex items-center justify-center text-sm shrink-0">
                {initials || 'US'}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">{currentUser.fullName}</div>
                <div className="mono text-[10px] text-primary font-semibold uppercase">
                  {ROLE_LABELS[currentUser.role]}
                </div>
                <div className="mono text-[9px] text-on-surface-variant truncate">
                  {currentUser.documentId}
                </div>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant/40 bg-white text-xs font-medium text-on-surface-variant hover:text-error hover:border-error/40 transition-colors"
            >
              <span className="material-symbols-outlined text-sm">logout</span>
              <span>Cerrar sesión</span>
            </button>
          </div>
        )}
      </aside>

      {/* MAIN AREA */}
      <div className={sidebarCollapsed ? 'pl-[76px]' : 'pl-[260px]'}>
        <header
          className={`fixed top-0 right-0 h-16 bg-surface/85 backdrop-blur-xl z-40 border-b border-outline-variant/20 flex items-center justify-between px-4 md:px-8 transition-all duration-200 ${
            sidebarCollapsed ? 'left-[76px]' : 'left-[260px]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              title={sidebarCollapsed ? 'Mostrar menú lateral' : 'Ocultar menú lateral'}
              aria-label={sidebarCollapsed ? 'Mostrar menú lateral' : 'Ocultar menú lateral'}
              className="inline-flex items-center justify-center w-8 h-8 shrink-0 rounded-lg border border-outline-variant/40 bg-white text-on-surface-variant hover:text-primary hover:border-primary transition-colors"
            >
              <span className="material-symbols-outlined text-lg">
                {sidebarCollapsed ? 'menu' : 'close'}
              </span>
            </button>
            <div className="flex items-center gap-2 text-xs text-on-surface-variant mono uppercase truncate">
              <span>{clinicSettings.clinicName} · {clinicSettings.clinicSubtitle}</span>
              <span>/</span>
              <span className="text-primary font-bold">
                {navItems.find((n) => n.key === activeModule)?.label}
              </span>
            </div>
          </div>
        </header>

        <main className="pt-20 px-8 pb-12 max-w-[1440px] mx-auto">
          {apiError && (
            <div className="mb-4 bg-error-container text-on-error-container px-4 py-3 rounded-xl text-xs font-medium">
              Error conectando con API: {apiError}
            </div>
          )}

          {activeModule === 'agenda' && (
            <AgendaCalendarView
              appointments={appointments}
              supplies={supplies}
              cabins={cabins}
              clinicSettings={clinicSettings}
              focusedAppointmentId={focusedAppointmentId}
              onRefresh={loadAll}
              onOpenNewAppointment={() => {
                setSelectedPatientId(null);
                setShowNewAppointmentModal(true);
              }}
              onOpenPatientRecord={handleOpenPatientRecord}
              onGoToSeguimiento={() => setActiveModule('seguimiento')}
              onScheduleProcedureForPatient={(patientId) => {
                setSelectedPatientId(patientId);
                setShowNewAppointmentModal(true);
              }}
            />
          )}

          {activeModule === 'seguimiento' && (
            <AppointmentTrackingView
              appointments={appointments}
              cabins={cabins}
              onRefresh={loadAll}
              onOpenNewAppointment={() => setShowNewAppointmentModal(true)}
              onOpenPatientRecord={handleOpenPatientRecord}
            />
          )}

          {activeModule === 'pacientes' && (
            <PatientsView
              patients={patients}
              appointments={appointments}
              selectedPatientId={selectedPatientId}
              onSelectPatient={setSelectedPatientId}
              onRefresh={loadAll}
              onBookForPatient={(p) => {
                setSelectedPatientId(p.id);
                setShowNewAppointmentModal(true);
              }}
              onOpenAppointmentInAgenda={(apptId) => {
                setFocusedAppointmentId(apptId);
                setActiveModule('agenda');
              }}
            />
          )}

          {showNewAppointmentModal && (
            <BookAppointmentView
              treatments={treatments}
              bankAccounts={bankAccounts}
              cabins={cabins}
              patients={patients}
              preselectedPatientId={selectedPatientId}
              onBack={() => setShowNewAppointmentModal(false)}
              onCreated={async () => {
                setShowNewAppointmentModal(false);
                await loadAll();
                if (activeModule !== 'seguimiento') {
                  setActiveModule('agenda');
                }
              }}
            />
          )}

          {activeModule === 'inventario' && (
            <InventoryAndPurchasesView
              supplies={supplies}
              purchases={purchases}
              onRefresh={loadAll}
            />
          )}

          {activeModule === 'caja' && (
            <FinanceLedgerView
              ledger={ledger}
              appointments={appointments}
              purchases={purchases}
              onRefresh={loadAll}
              onNavigateToPurchases={() => setActiveModule('inventario')}
              onOpenPatientRecord={handleOpenPatientRecord}
            />
          )}

          {activeModule === 'facturacion' && (
            <InvoicingView appointments={appointments} onRefresh={loadAll} />
          )}

          {activeModule === 'configuracion' && (
            <CatalogAndBanksView
              treatments={treatments}
              categories={categories}
              bankAccounts={bankAccounts}
              cabins={cabins}
              appointments={appointments}
              onRefresh={loadAll}
            />
          )}

          {activeModule === 'clinica' && currentUser.role === 'Admin' && (
            <ClinicSettingsView
              settings={clinicSettings}
              onSaved={(updated) => setClinicSettings(updated)}
            />
          )}

          {activeModule === 'usuarios' && currentUser.role === 'Admin' && (
            <UsersView currentUserId={currentUser.id} />
          )}
        </main>
      </div>
    </div>
  );
};
