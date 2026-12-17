import React, { useEffect, useState } from 'react';
import { api, ClinicSettingsDto, UpdateClinicSettingsRequest } from '../api';

interface ClinicSettingsViewProps {
  settings: ClinicSettingsDto;
  onSaved: (updated: ClinicSettingsDto) => Promise<void> | void;
}

function toFormState(s: ClinicSettingsDto): UpdateClinicSettingsRequest {
  return {
    clinicName: s.clinicName ?? 'AuraSculpt',
    clinicSubtitle: s.clinicSubtitle ?? 'Suite Clínica',
    directorName: s.directorName ?? '',
    specialtyLabel: s.specialtyLabel ?? '',
    cityCountry: s.cityCountry ?? '',
    address: s.address ?? '',
    phone: s.phone ?? '',
    email: s.email ?? '',
    rnc: s.rnc ?? '',
    patientPortalSubtitle: s.patientPortalSubtitle ?? 'Portal del paciente',
  };
}

export const ClinicSettingsView: React.FC<ClinicSettingsViewProps> = ({ settings, onSaved }) => {
  const [form, setForm] = useState<UpdateClinicSettingsRequest>(() => toFormState(settings));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    setForm(toFormState(settings));
  }, [settings]);

  const setField = (key: keyof UpdateClinicSettingsRequest, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (error) setError(null);
    if (success) setSuccess(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = (form.clinicName ?? '').trim();
    if (trimmedName.length < 2) {
      setError('El nombre de la clínica es obligatorio (mínimo 2 caracteres).');
      return;
    }

    try {
      setSaving(true);
      setError(null);
      setSuccess(null);
      const updated = await api.updateClinicSettings({
        clinicName: trimmedName,
        clinicSubtitle: (form.clinicSubtitle ?? '').trim() || null,
        directorName: (form.directorName ?? '').trim() || null,
        specialtyLabel: (form.specialtyLabel ?? '').trim() || null,
        cityCountry: (form.cityCountry ?? '').trim() || null,
        address: (form.address ?? '').trim() || null,
        phone: (form.phone ?? '').trim() || null,
        email: (form.email ?? '').trim() || null,
        rnc: (form.rnc ?? '').trim() || null,
        patientPortalSubtitle: (form.patientPortalSubtitle ?? '').trim() || null,
      });
      await onSaved(updated);
      setSuccess('Configuración de la clínica guardada. Ya se refleja en la Suite y en el Portal del Paciente.');
    } catch (err: any) {
      setError(err.message ?? 'No se pudo guardar la configuración de la clínica.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setForm(toFormState(settings));
    setError(null);
    setSuccess(null);
  };

  const previewClinicName = (form.clinicName ?? '').trim() || 'AuraSculpt';
  const previewSuiteSubtitle = (form.clinicSubtitle ?? '').trim() || 'Suite Clínica';
  const previewPortalSubtitle = (form.patientPortalSubtitle ?? '').trim() || 'Portal del paciente';
  const previewDirector = (form.directorName ?? '').trim();
  const previewSpecialty = (form.specialtyLabel ?? '').trim();
  const previewCity = (form.cityCountry ?? '').trim();
  const previewMonogram = previewClinicName.charAt(0).toUpperCase() || 'A';

  return (
    <div className="space-y-6">
      <div>
        <div className="mono text-[10px] uppercase tracking-[0.16em] text-primary font-semibold">
          Identidad, Marca & Portal
        </div>
        <h1 className="text-2xl font-bold text-on-surface mt-1">Configuración de Clínica</h1>
        <p className="text-xs text-on-surface-variant mt-1">
          Personaliza el nombre comercial, especialista responsable, ubicación y datos de contacto visibles en la suite administrativa, la agenda y el portal del paciente.
        </p>
      </div>

      {error && (
        <div className="bg-error-container text-on-error-container px-4 py-3 rounded-xl text-xs font-medium flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="font-bold">
            ✕
          </button>
        </div>
      )}

      {success && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-xs font-medium flex items-center justify-between gap-3">
          <span>✓ {success}</span>
          <button type="button" onClick={() => setSuccess(null)} className="font-bold">
            ✕
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <form onSubmit={handleSubmit} className="xl:col-span-2 space-y-5">
          {/* 1. IDENTIDAD */}
          <section className="bg-white rounded-2xl border border-outline-variant/20 shadow-xs p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-outline-variant/15 pb-3">
              <span className="material-symbols-outlined text-primary text-lg">domain</span>
              <div>
                <h2 className="text-sm font-bold text-on-surface">Identidad de la Clínica</h2>
                <p className="text-[11px] text-on-surface-variant">
                  Nombre y subtítulos mostrados en encabezados, título del navegador y portal móvil.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="md:col-span-2">
                <label className="block mono text-[10px] uppercase text-on-surface-variant mb-1.5">
                  Nombre de la Clínica *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.clinicName}
                  onChange={(e) => setField('clinicName', e.target.value)}
                  placeholder="Ej. AuraSculpt o Clínica Estética Lumina"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-low/40 text-sm focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block mono text-[10px] uppercase text-on-surface-variant mb-1.5">
                  Subtítulo de la Suite
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={form.clinicSubtitle ?? ''}
                  onChange={(e) => setField('clinicSubtitle', e.target.value)}
                  placeholder="Suite Clínica"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-low/40 text-sm focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block mono text-[10px] uppercase text-on-surface-variant mb-1.5">
                  Subtítulo Portal del Paciente
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={form.patientPortalSubtitle ?? ''}
                  onChange={(e) => setField('patientPortalSubtitle', e.target.value)}
                  placeholder="Portal del paciente"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-low/40 text-sm focus:outline-none focus:border-primary"
                />
              </div>
            </div>
          </section>

          {/* 2. DIRECCIÓN MÉDICA */}
          <section className="bg-white rounded-2xl border border-outline-variant/20 shadow-xs p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-outline-variant/15 pb-3">
              <span className="material-symbols-outlined text-primary text-lg">medical_information</span>
              <div>
                <h2 className="text-sm font-bold text-on-surface">Dirección Médica & Especialidad</h2>
                <p className="text-[11px] text-on-surface-variant">
                  Aparece en el menú lateral, encabezado de agenda y pie del portal de pacientes.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block mono text-[10px] uppercase text-on-surface-variant mb-1.5">
                  Director Médico / Especialista Principal
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={form.directorName ?? ''}
                  onChange={(e) => setField('directorName', e.target.value)}
                  placeholder="Ej. Dra. Elena Almonte"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-low/40 text-sm focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block mono text-[10px] uppercase text-on-surface-variant mb-1.5">
                  Especialidad / Título
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={form.specialtyLabel ?? ''}
                  onChange={(e) => setField('specialtyLabel', e.target.value)}
                  placeholder="Ej. Medicina Estética & Armonización"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-low/40 text-sm focus:outline-none focus:border-primary"
                />
              </div>
            </div>
          </section>

          {/* 3. UBICACIÓN Y CONTACTO */}
          <section className="bg-white rounded-2xl border border-outline-variant/20 shadow-xs p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-outline-variant/15 pb-3">
              <span className="material-symbols-outlined text-primary text-lg">location_on</span>
              <div>
                <h2 className="text-sm font-bold text-on-surface">Ubicación, Contacto & Datos Fiscales</h2>
                <p className="text-[11px] text-on-surface-variant">
                  Información de sede y contacto institucional de la clínica.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block mono text-[10px] uppercase text-on-surface-variant mb-1.5">
                  Ciudad / País
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={form.cityCountry ?? ''}
                  onChange={(e) => setField('cityCountry', e.target.value)}
                  placeholder="Ej. Santo Domingo, RD"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-low/40 text-sm focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block mono text-[10px] uppercase text-on-surface-variant mb-1.5">
                  RNC / Identificación Fiscal
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={form.rnc ?? ''}
                  onChange={(e) => setField('rnc', e.target.value)}
                  placeholder="Ej. 131999888"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-low/40 text-sm mono focus:outline-none focus:border-primary"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block mono text-[10px] uppercase text-on-surface-variant mb-1.5">
                  Dirección Física
                </label>
                <input
                  type="text"
                  maxLength={250}
                  value={form.address ?? ''}
                  onChange={(e) => setField('address', e.target.value)}
                  placeholder="Ej. Av. Abraham Lincoln #404, Piantini"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-low/40 text-sm focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block mono text-[10px] uppercase text-on-surface-variant mb-1.5">
                  Teléfono / WhatsApp Clínica
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={form.phone ?? ''}
                  onChange={(e) => setField('phone', e.target.value)}
                  placeholder="Ej. +1 809 555 0100"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-low/40 text-sm mono focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block mono text-[10px] uppercase text-on-surface-variant mb-1.5">
                  Correo de Contacto
                </label>
                <input
                  type="email"
                  maxLength={150}
                  value={form.email ?? ''}
                  onChange={(e) => setField('email', e.target.value)}
                  placeholder="Ej. contacto@clinica.do"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-low/40 text-sm focus:outline-none focus:border-primary"
                />
              </div>
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-[11px] text-on-surface-variant">
              {settings.updatedAt
                ? `Última actualización: ${new Date(settings.updatedAt).toLocaleString('es-DO')}`
                : 'Usando valores predeterminados hasta guardar.'}
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleReset}
                disabled={saving}
                className="px-4 py-2.5 rounded-xl border border-outline-variant/50 bg-white text-xs font-semibold text-on-surface-variant hover:border-primary hover:text-primary transition-colors disabled:opacity-50"
              >
                Restablecer
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary-container hover:bg-primary text-white text-xs font-bold shadow-xs transition-all disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-base">save</span>
                <span>{saving ? 'Guardando...' : 'Guardar Configuración'}</span>
              </button>
            </div>
          </div>
        </form>

        {/* VISTA PREVIA EN VIVO */}
        <aside className="bg-white rounded-2xl border border-outline-variant/20 shadow-xs p-5 space-y-4">
          <div className="mono text-[10px] uppercase tracking-[0.14em] text-primary font-semibold">
            Vista Previa en Vivo
          </div>

          <div className="rounded-xl border border-outline-variant/30 bg-surface-container-low/50 p-4 space-y-2">
            <div className="mono text-[9px] uppercase tracking-wider text-on-surface-variant">
              Encabezado Suite Clínica
            </div>
            <div className="flex items-center gap-3 bg-white p-3 rounded-xl border border-outline-variant/20">
              <div className="w-9 h-9 rounded-xl bg-primary-container flex items-center justify-center text-white font-bold shrink-0">
                {previewMonogram}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-wider uppercase truncate">
                  {previewClinicName}
                </div>
                <div className="mono text-[10px] text-on-surface-variant uppercase truncate">
                  {previewDirector || previewSuiteSubtitle}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-outline-variant/30 bg-surface-container-low/50 p-4 space-y-3">
            <div className="mono text-[9px] uppercase tracking-wider text-on-surface-variant">
              Portal del Paciente
            </div>
            <div className="rounded-2xl overflow-hidden border border-outline-variant/25 bg-white">
              <div className="bg-primary-container px-4 py-3 text-white flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center">
                  <span className="material-symbols-outlined text-lg">spa</span>
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold uppercase tracking-[0.14em] truncate">
                    {previewClinicName}
                  </div>
                  <div className="mono text-[9px] uppercase tracking-[0.14em] text-white/75 truncate">
                    {previewPortalSubtitle}
                  </div>
                </div>
              </div>
              <div className="p-4 text-center text-[10px] leading-relaxed text-on-surface-variant space-y-1">
                {(previewDirector || previewSpecialty) && (
                  <div>
                    {[previewDirector, previewSpecialty].filter(Boolean).join(' · ')}
                  </div>
                )}
                <div className="mono font-semibold text-on-surface">
                  {[previewClinicName.toUpperCase(), previewCity.toUpperCase()].filter(Boolean).join(' · ')}
                </div>
                {(form.address || form.phone) && (
                  <div className="text-[10px] text-on-surface-variant/80">
                    {[form.address, form.phone].filter((v) => v && v.trim()).join(' · ')}
                  </div>
                )}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
