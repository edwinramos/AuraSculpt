import React, { useCallback, useEffect, useState } from 'react';
import {
  api, DepositAccount, PatientAppointment, PatientProfile, PatientSession,
  PatientTreatment, sessionStore,
} from './api';
import { Icon } from './ui';
import { LoginScreen } from './screens/LoginScreen';
import { HomeScreen } from './screens/HomeScreen';
import { AppointmentsScreen } from './screens/AppointmentsScreen';
import { BookScreen } from './screens/BookScreen';
import { ProfileScreen } from './screens/ProfileScreen';

type Tab = 'home' | 'appointments' | 'book' | 'profile';

const NAV: { key: Tab; icon: string; label: string }[] = [
  { key: 'home', icon: 'home', label: 'Inicio' },
  { key: 'appointments', icon: 'calendar_month', label: 'Citas' },
  { key: 'book', icon: 'add_circle', label: 'Agendar' },
  { key: 'profile', icon: 'person', label: 'Perfil' },
];

export const App: React.FC = () => {
  const [session, setSession] = useState<PatientSession | null>(() => sessionStore.read());
  const [profile, setProfile] = useState<PatientProfile | null>(null);
  const [appointments, setAppointments] = useState<PatientAppointment[]>([]);
  const [treatments, setTreatments] = useState<PatientTreatment[]>([]);
  const [accounts, setAccounts] = useState<DepositAccount[]>([]);
  const [tab, setTab] = useState<Tab>('home');
  const [booting, setBooting] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Tras un reinicio de la API o un token vencido, la app debe volver al login
  // en lugar de quedarse con una pantalla que dice "Failed to fetch".
  useEffect(() => {
    const onUnauthorized = () => {
      sessionStore.clear();
      setSession(null);
      setProfile(null);
      setAppointments([]);
      setTreatments([]);
      setAccounts([]);
      setError(null);
      setTab('home');
    };
    window.addEventListener('aurasculpt:unauthorized', onUnauthorized);
    return () => window.removeEventListener('aurasculpt:unauthorized', onUnauthorized);
  }, []);

  const loadData = useCallback(async () => {
    setSyncing(true);
    try {
      const [appts, trs, accs] = await Promise.all([
        api.appointments(), api.treatments(), api.depositAccounts(),
      ]);
      setAppointments(appts);
      setTreatments(trs);
      setAccounts(accs);
      setError(null);
    } catch (err) {
      if (!sessionStore.read()) {
        setSession(null); setProfile(null);
      } else {
        setError(err instanceof Error ? err.message : 'No se pudo sincronizar con el consultorio.');
      }
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const saved = sessionStore.read();
      if (!saved) { if (alive) setBooting(false); return; }
      try {
        const me = await api.me();
        if (!alive) return;
        setProfile(me);
        await loadData();
      } catch {
        sessionStore.clear();
        if (alive) { setSession(null); setProfile(null); }
      } finally {
        if (alive) setBooting(false);
      }
    })();
    return () => { alive = false; };
  }, [loadData]);

  async function handleLogin(phone: string) {
    const result = await api.login(phone);
    sessionStore.save(result);
    setSession(result);
    setProfile(result.patient);
    setTab('home');
    await loadData();
  }

  async function handleRegisterAndBook(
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
  ) {
    const result = await api.register(patient);
    sessionStore.save(result);
    try {
      const created = await api.book(booking);
      setSession(result);
      setProfile(result.patient);
      setTab('appointments');
      await loadData();
      return created;
    } catch (err) {
      sessionStore.clear();
      throw err;
    }
  }

  function handleLogout() {
    sessionStore.clear();
    setSession(null); setProfile(null);
    setAppointments([]); setTreatments([]); setAccounts([]);
    setTab('home'); setError(null);
  }

  const upcomingCount = appointments.filter(
    (a) => a.status !== 'Completed' && a.status !== 'Cancelled'
  ).length;

  if (booting) {
    return (
      <div className="flex h-dvh items-center justify-center bg-surface">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-container text-white shadow-lg">
            <Icon name="spa" className="text-3xl" />
          </div>
          <div className="mono text-[10px] uppercase tracking-[0.2em] text-primary">AuraSculpt</div>
          <Icon name="progress_activity" className="animate-spin text-lg text-primary" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh justify-center bg-surface-container-high md:items-center md:p-6">
      <div className="relative flex h-dvh w-full max-w-[560px] flex-col overflow-hidden bg-surface shadow-2xl md:h-[min(900px,calc(100dvh-3rem))] md:rounded-[32px] md:border md:border-outline-variant/50">
        {!session || !profile ? (
          <LoginScreen onLogin={handleLogin} onRegisterAndBook={handleRegisterAndBook} />
        ) : (
          <>
            <header className="z-20 shrink-0 border-b border-outline-variant/30 bg-surface/95 px-5 pb-3 pt-[max(0.85rem,env(safe-area-inset-top))] backdrop-blur-xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-container text-white">
                    <Icon name="spa" className="text-xl" />
                  </div>
                  <div>
                    <div className="text-[13px] font-bold uppercase tracking-[0.14em] leading-tight">AuraSculpt</div>
                    <div className="mono text-[9px] uppercase tracking-[0.14em] text-on-surface-variant">Portal del paciente</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={loadData}
                    disabled={syncing}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-outline-variant/40 bg-white text-primary disabled:opacity-50"
                    aria-label="Sincronizar"
                  >
                    <Icon name="refresh" className={`text-lg ${syncing ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    onClick={() => setTab('profile')}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-container text-[11px] font-bold text-white"
                    aria-label="Mi perfil"
                  >
                    {profile.fullName.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase()}
                  </button>
                </div>
              </div>
            </header>

            {error && (
              <div className="mx-4 mt-3 flex items-start gap-2 rounded-xl bg-error-container px-3 py-2 text-[11px] text-on-error-container">
                <Icon name="cloud_off" className="mt-0.5 text-sm" /><span>{error}</span>
              </div>
            )}

            <main className="flex-1 overflow-y-auto px-4 pb-5 pt-5 no-scrollbar">
              {tab === 'home' && (
                <HomeScreen
                  profile={profile}
                  appointments={appointments}
                  onTab={setTab}
                  onOpenAppointment={(a) => { setTab('appointments'); window.setTimeout(() => {
                    document.querySelector<HTMLButtonElement>(`[data-appointment="${a.id}"]`)?.click();
                  }, 50); }}
                />
              )}
              {tab === 'appointments' && (
                <AppointmentsScreen
                  appointments={appointments}
                  onBook={() => setTab('book')}
                  onSubmitVoucher={async (id, file) => {
                    await api.uploadVoucher(id, file);
                    await loadData();
                  }}
                />
              )}
              {tab === 'book' && (
                <BookScreen
                  treatments={treatments}
                  accounts={accounts}
                  onSubmit={async (payload) => {
                    const created = await api.book(payload);
                    await loadData();
                    return created;
                  }}
                  onViewAppointments={() => setTab('appointments')}
                  onGoHome={() => setTab('home')}
                />
              )}
              {tab === 'profile' && (
                <ProfileScreen
                  profile={profile}
                  appointmentCount={appointments.length}
                  onLogout={handleLogout}
                />
              )}
            </main>

            <nav className="safe-bottom z-20 shrink-0 border-t border-outline-variant/30 bg-white/95 px-3 pt-2 backdrop-blur-xl">
              <div className="flex items-center justify-around">
                {NAV.map((item) => {
                  const active = tab === item.key;
                  return (
                    <button
                      key={item.key}
                      onClick={() => setTab(item.key)}
                      className={`relative flex min-w-[64px] flex-col items-center gap-1 rounded-2xl px-3 py-1.5 transition ${
                        active ? 'text-primary' : 'text-on-surface-variant'
                      }`}
                    >
                      {active && <span className="absolute inset-0 rounded-2xl bg-[#e0f2ef]" />}
                      <Icon name={item.icon} className={`relative text-[22px] ${active ? 'fill-1' : ''}`} filled={active} />
                      <span className={`relative text-[10px] ${active ? 'font-semibold' : ''}`}>{item.label}</span>
                      {item.key === 'appointments' && upcomingCount > 0 && (
                        <span className="absolute right-1 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-secondary-container px-1 text-[9px] font-bold text-on-secondary-container">
                          {upcomingCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </nav>
          </>
        )}
      </div>
    </div>
  );
};
