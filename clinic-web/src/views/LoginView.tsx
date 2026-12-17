import React, { useState } from 'react';
import { api, ClinicSettingsDto, DEFAULT_CLINIC_SETTINGS, setStoredSession, UserDto } from '../api';

interface LoginViewProps {
  clinicSettings?: ClinicSettingsDto;
  onLoggedIn: (user: UserDto) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ clinicSettings = DEFAULT_CLINIC_SETTINGS, onLoggedIn }) => {
  const [documentId, setDocumentId] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!documentId.trim() || !password) {
      setError('Ingresa tu documento y contraseña.');
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const session = await api.login(documentId.trim(), password);
      setStoredSession(session);
      onLoggedIn(session.user);
    } catch (err: any) {
      setError(err.message ?? 'No se pudo iniciar sesión.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white rounded-2xl border border-outline-variant/30 shadow-sm p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl bg-primary-container flex items-center justify-center text-white font-bold text-lg">
            {(clinicSettings.clinicName.trim().charAt(0) || 'A').toUpperCase()}
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-wider uppercase truncate">{clinicSettings.clinicName}</h1>
            <p className="mono text-[11px] text-on-surface-variant uppercase truncate">
              {clinicSettings.clinicSubtitle} · Acceso de Personal
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 bg-error-container text-on-error-container px-4 py-3 rounded-xl text-xs font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block mono text-[11px] uppercase text-on-surface-variant mb-1.5">
              Cédula / Documento
            </label>
            <input
              type="text"
              value={documentId}
              onChange={(e) => setDocumentId(e.target.value)}
              placeholder="000-0000000-0"
              autoFocus
              className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-low/40 text-sm focus:outline-none focus:border-primary"
            />
          </div>

          <div>
            <label className="block mono text-[11px] uppercase text-on-surface-variant mb-1.5">
              Contraseña
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-low/40 text-sm focus:outline-none focus:border-primary"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-primary-container text-white text-sm font-semibold hover:opacity-95 disabled:opacity-60 transition-opacity flex items-center justify-center gap-2"
          >
            <span className="material-symbols-outlined text-base">lock_open</span>
            <span>{loading ? 'Validando...' : 'Entrar al Consultorio'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
