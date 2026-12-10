import React, { useEffect, useState, useCallback } from 'react';
import { api, UserDto, UserRole } from '../api';

const ROLE_LABELS: Record<UserRole, string> = {
  Admin: 'Administrador',
  Medico: 'Médico',
  Recepcionista: 'Recepcionista',
  Contador: 'Contador',
};

const ROLE_BADGE: Record<UserRole, string> = {
  Admin: 'bg-purple-100 text-purple-800 border-purple-200',
  Medico: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Recepcionista: 'bg-sky-100 text-sky-800 border-sky-200',
  Contador: 'bg-amber-100 text-amber-800 border-amber-200',
};

export const UsersView: React.FC<{ currentUserId: string }> = ({ currentUserId }) => {
  const [users, setUsers] = useState<UserDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [documentId, setDocumentId] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('Recepcionista');

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setUsers(await api.listUsers());
    } catch (e: any) {
      setError(e.message ?? 'Error cargando usuarios');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!documentId.trim() || !fullName.trim() || !password) {
      setError('Documento, nombre completo y contraseña son obligatorios.');
      return;
    }
    if (password.length < 10) {
      setError('La contraseña debe tener al menos 10 caracteres.');
      return;
    }
    try {
      setSaving(true);
      setError(null);
      await api.registerUser({
        documentId: documentId.trim(),
        fullName: fullName.trim(),
        email: email.trim() || undefined,
        password,
        role,
      });
      setDocumentId('');
      setFullName('');
      setEmail('');
      setPassword('');
      setRole('Recepcionista');
      await loadUsers();
    } catch (e: any) {
      setError(e.message ?? 'No se pudo crear el usuario.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (id: string) => {
    try {
      setError(null);
      await api.toggleUserActive(id);
      await loadUsers();
    } catch (e: any) {
      setError(e.message ?? 'No se pudo actualizar el usuario.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold">Usuarios y Roles del Consultorio</h2>
        <p className="text-xs text-on-surface-variant mt-1">
          Administra el personal con acceso a AuraSculpt Suite y sus permisos por rol.
        </p>
      </div>

      {error && (
        <div className="bg-error-container text-on-error-container px-4 py-3 rounded-xl text-xs font-medium">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleCreate}
          className="bg-white rounded-2xl border border-outline-variant/30 p-5 space-y-3 h-fit"
        >
          <div className="text-sm font-bold">Nuevo Usuario</div>

          <div>
            <label className="block mono text-[10px] uppercase text-on-surface-variant mb-1">
              Documento / Cédula *
            </label>
            <input
              type="text"
              value={documentId}
              onChange={(e) => setDocumentId(e.target.value)}
              placeholder="001-1234567-8"
              className="w-full px-3 py-2 rounded-lg border border-outline-variant/50 text-xs"
            />
          </div>

          <div>
            <label className="block mono text-[10px] uppercase text-on-surface-variant mb-1">
              Nombre Completo *
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Dra. Laura Gómez"
              className="w-full px-3 py-2 rounded-lg border border-outline-variant/50 text-xs"
            />
          </div>

          <div>
            <label className="block mono text-[10px] uppercase text-on-surface-variant mb-1">
              Correo (opcional)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="laura@clinica.com"
              className="w-full px-3 py-2 rounded-lg border border-outline-variant/50 text-xs"
            />
          </div>

          <div>
            <label className="block mono text-[10px] uppercase text-on-surface-variant mb-1">
              Rol *
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 rounded-lg border border-outline-variant/50 text-xs bg-white"
            >
              <option value="Admin">Administrador (Acceso total)</option>
              <option value="Medico">Médico (Agenda, Citas, Pacientes, Inventario)</option>
              <option value="Recepcionista">Recepcionista (Agenda, Citas, Pacientes, Caja)</option>
              <option value="Contador">Contador (Caja, Inventario/Compras, Seguimiento)</option>
            </select>
          </div>

          <div>
            <label className="block mono text-[10px] uppercase text-on-surface-variant mb-1">
              Contraseña *
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 10 caracteres"
              minLength={10}
              className="w-full px-3 py-2 rounded-lg border border-outline-variant/50 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2 rounded-lg bg-primary-container text-white text-xs font-semibold hover:opacity-95 disabled:opacity-60"
          >
            {saving ? 'Creando...' : 'Crear Usuario'}
          </button>
        </form>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-outline-variant/30 p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="text-sm font-bold">Personal Registrado ({users.length})</div>
          </div>

          {loading ? (
            <div className="text-xs text-on-surface-variant py-6">Cargando usuarios...</div>
          ) : (
            <div className="divide-y divide-outline-variant/20">
              {users.map((u) => (
                <div key={u.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">{u.fullName}</span>
                      <span
                        className={`mono text-[10px] px-2 py-0.5 rounded-full border font-semibold ${ROLE_BADGE[u.role]}`}
                      >
                        {ROLE_LABELS[u.role]}
                      </span>
                      {!u.isActive && (
                        <span className="mono text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                          Inactivo
                        </span>
                      )}
                    </div>
                    <div className="mono text-[11px] text-on-surface-variant mt-0.5">
                      Doc: {u.documentId} {u.email ? `· ${u.email}` : ''}
                    </div>
                  </div>

                  {u.id !== currentUserId && (
                    <button
                      onClick={() => handleToggle(u.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                        u.isActive
                          ? 'border-red-200 text-red-700 hover:bg-red-50'
                          : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                      }`}
                    >
                      {u.isActive ? 'Desactivar' : 'Activar'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
