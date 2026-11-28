import React, { useEffect, useState, useCallback } from 'react';
import {
  api,
  AppointmentDto,
  BankAccountDto,
  CabinDto,
  DailyFinancialLedgerDto,
  MedicalSupplyDto,
  PatientDto,
  ProcedureCategoryDto,
  SupplierPurchaseDto,
  TreatmentDto,
} from './api';
import { AgendaCalendarView } from './views/AgendaCalendarView';
import { AppointmentTrackingView } from './views/AppointmentTrackingView';
import {
  BookAppointmentView,
  CatalogAndBanksView,
} from './views/ClinicViews';
import { FinanceLedgerView } from './views/FinanceLedgerView';
import { InventoryAndPurchasesView } from './views/InventoryAndPurchasesView';
import { PatientsView } from './views/PatientsView';

type ModuleKey =
  | 'agenda'
  | 'seguimiento'
  | 'pacientes'
  | 'inventario'
  | 'caja'
  | 'configuracion';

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
  const [activeModule, setActiveModule] = useState<ModuleKey>('agenda');
  const [showNewAppointmentModal, setShowNewAppointmentModal] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [focusedAppointmentId, setFocusedAppointmentId] = useState<string | null>(null);

  const [treatments, setTreatments] = useState<TreatmentDto[]>([]);
  const [categories, setCategories] = useState<ProcedureCategoryDto[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccountDto[]>([]);
  const [cabins, setCabins] = useState<CabinDto[]>(DEFAULT_FALLBACK_CABINS);
  const [patients, setPatients] = useState<PatientDto[]>([]);
  const [appointments, setAppointments] = useState<AppointmentDto[]>([]);
  const [supplies, setSupplies] = useState<MedicalSupplyDto[]>([]);
  const [purchases, setPurchases] = useState<SupplierPurchaseDto[]>([]);
  const [ledger, setLedger] = useState<DailyFinancialLedgerDto | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      setApiError(null);
      const [t, cats, b, cab, pat, a, s, p, l] = await Promise.all([
        api.getTreatments(),
        api.getTreatmentCategories(),
        api.getBankAccounts(),
        api.getCabins().catch(() => DEFAULT_FALLBACK_CABINS),
        api.getPatients(),
        api.getAppointments(),
        api.getSupplies(),
        api.getPurchases(),
        api.getDailyLedger(),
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
    } catch (e: any) {
      setApiError(e.message ?? 'No se pudo conectar con la API .NET 10');
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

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
      key: 'configuracion',
      label: 'Catálogo, Cabinas & Cuentas',
      icon: 'tune',
    },
  ];

  const handleOpenPatientRecord = (patientId: string) => {
    setSelectedPatientId(patientId);
    setActiveModule('pacientes');
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface">
      {/* SIDEBAR COHESIVO DE 5 MÓDULOS */}
      <aside className="fixed left-0 top-0 h-full w-[260px] bg-white z-50 flex flex-col justify-between border-r border-outline-variant/30 shadow-xs">
        <div>
          <div className="p-5 flex items-center gap-3 border-b border-outline-variant/20">
            <div className="w-9 h-9 rounded-xl bg-primary-container flex items-center justify-center text-white font-bold">
              A
            </div>
            <div>
              <div className="text-[15px] font-bold tracking-wider uppercase leading-tight">
                AURASCULPT
              </div>
              <div className="mono text-[10px] text-on-surface-variant uppercase">
                DR. MILTON HERRERA
              </div>
            </div>
          </div>

          <div className="px-4 pt-4 pb-1 mono text-[10px] text-on-surface-variant uppercase tracking-wider">
            Módulos del Consultorio
          </div>

          <nav className="flex flex-col gap-1 p-3 text-sm">
            {navItems.map((item) => {
              const isActive = activeModule === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => setActiveModule(item.key)}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-lg text-left transition-all ${
                    isActive
                      ? 'bg-primary-container text-white font-medium shadow-xs'
                      : 'text-on-surface-variant hover:bg-surface-container-low'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-lg">{item.icon}</span>
                    <span className="text-xs">{item.label}</span>
                  </div>
                  {item.badge !== undefined && (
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

        <div className="p-4 border-t border-outline-variant/20 bg-surface-container-low/40 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary-container text-white font-bold flex items-center justify-center text-sm">
            MH
          </div>
          <div>
            <div className="text-xs font-bold">Dr. Milton Herrera</div>
            <div className="mono text-[10px] text-on-surface-variant">Cirujano Armonizador</div>
            <div className="flex items-center gap-1 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse"></span>
              <span className="mono text-[9px] text-primary font-bold uppercase">
                API .NET 10 + Postgres
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* MAIN AREA */}
      <div className="pl-[260px]">
        <header className="fixed top-0 left-[260px] right-0 h-16 bg-surface/85 backdrop-blur-xl z-40 border-b border-outline-variant/20 flex items-center justify-between px-8">
          <div className="flex items-center gap-2 text-xs text-on-surface-variant mono uppercase">
            <span>AURASCULPT SUITE</span>
            <span>/</span>
            <span className="text-primary font-bold">
              {navItems.find((n) => n.key === activeModule)?.label}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={loadAll}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-outline-variant/40 text-xs font-medium hover:bg-surface-container-low"
            >
              <span className="material-symbols-outlined text-sm text-primary">refresh</span>
              <span>Sincronizar</span>
            </button>
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
              <span>wa.me Directo · Postgres Conectado</span>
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
              focusedAppointmentId={focusedAppointmentId}
              onRefresh={loadAll}
              onOpenNewAppointment={() => {
                setSelectedPatientId(null);
                setShowNewAppointmentModal(true);
              }}
              onOpenPatientRecord={handleOpenPatientRecord}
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
        </main>
      </div>
    </div>
  );
};
