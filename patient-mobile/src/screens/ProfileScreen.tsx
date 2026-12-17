import React from 'react';
import { DEFAULT_CLINIC_SETTINGS, type ClinicSettings, type PatientProfile } from '../api';
import { Icon, ScreenTitle } from '../ui';

export function ProfileScreen({ profile, appointmentCount, clinicSettings = DEFAULT_CLINIC_SETTINGS, onLogout }: {
  profile: PatientProfile;
  appointmentCount: number;
  clinicSettings?: ClinicSettings;
  onLogout: () => void;
}) {
  const initials = profile.fullName.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  const digits = profile.whatsAppPhone.replace(/\D/g, '');

  return (
    <div className="space-y-5">
      <ScreenTitle eyebrow="Tu cuenta" title="Mi perfil" />

      <div className="rounded-[28px] bg-primary-container p-5 text-white shadow-lg shadow-primary/20">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-xl font-bold backdrop-blur">
            {initials}
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold leading-tight">{profile.fullName}</h2>
            <div className="mono mt-1 text-[10px] tracking-wider text-white/70">{profile.documentId}</div>
            <div className="mono mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[9px] uppercase tracking-wider">
              <span className="h-1.5 w-1.5 rounded-full bg-white" /> Paciente verificado
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-3xl border border-outline-variant/40 bg-white p-5">
        <div className="mono mb-4 text-[10px] uppercase tracking-[0.14em] text-on-surface-variant">Datos de contacto</div>
        <Detail icon="phone_iphone" label="WhatsApp" value={`+${digits}`} href={`https://wa.me/${digits}`} />
        <Detail icon="mail" label="Correo" value={profile.email || 'No registrado'} />
        <Detail icon="badge" label="Documento" value={profile.documentId} />
      </div>

      <div className="rounded-3xl border border-outline-variant/40 bg-white p-5">
        <div className="mono mb-4 text-[10px] uppercase tracking-[0.14em] text-on-surface-variant">Consentimientos</div>
        <ConsentRow
          icon="policy"
          label="Acuerdo de Privacidad (Ley 172-13)"
          ok={profile.acceptedPrivacyLaw17213}
        />
        <ConsentRow
          icon="photo_camera"
          label="Uso de imágenes en redes sociales"
          ok={profile.allowsSocialMediaPhotos}
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl bg-surface-container p-4">
          <div className="text-2xl font-semibold text-primary">{appointmentCount}</div>
          <div className="mt-1 text-[11px] text-on-surface-variant">Citas registradas</div>
        </div>
        <div className="rounded-2xl bg-surface-container p-4">
          <div className="truncate text-xl font-semibold text-primary">{clinicSettings.clinicName}</div>
          <div className="mt-1 truncate text-[11px] text-on-surface-variant">{clinicSettings.clinicSubtitle}</div>
        </div>
      </div>

      <button
        onClick={onLogout}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-error/30 bg-error-container/40 py-3.5 text-xs font-semibold text-on-error-container transition active:scale-[0.99]"
      >
        <Icon name="logout" className="text-lg" /> Cerrar sesión
      </button>

      <p className="pb-2 text-center text-[10px] leading-relaxed text-on-surface-variant">
        {(clinicSettings.directorName || clinicSettings.specialtyLabel) && (
          <>
            {[clinicSettings.directorName, clinicSettings.specialtyLabel].filter(Boolean).join(' · ')}<br />
          </>
        )}
        <span className="mono">
          {[clinicSettings.clinicName.toUpperCase(), clinicSettings.cityCountry.toUpperCase()].filter(Boolean).join(' · ')}
        </span>
        {(clinicSettings.address || clinicSettings.phone) && (
          <>
            <br />
            <span>{[clinicSettings.address, clinicSettings.phone].filter(Boolean).join(' · ')}</span>
          </>
        )}
      </p>
    </div>
  );
}

function Detail({ icon, label, value, href }: {
  icon: string; label: string; value: string; href?: string;
}) {
  const content = (
    <div className="flex items-center gap-3 py-2.5">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-surface-container text-primary">
        <Icon name={icon} className="text-base" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="mono text-[9px] uppercase tracking-wider text-on-surface-variant">{label}</div>
        <div className="truncate text-[12px] font-medium">{value}</div>
      </div>
      {href && <Icon name="open_in_new" className="text-sm text-outline" />}
    </div>
  );
  return href ? <a href={href} target="_blank" rel="noreferrer" className="block">{content}</a> : content;
}

function ConsentRow({ icon, label, ok }: { icon: string; label: string; ok: boolean }) {
  return (
    <div className="flex items-center gap-3 py-2">
      <Icon name={icon} className={`text-lg ${ok ? 'text-primary' : 'text-outline'}`} />
      <span className="flex-1 text-[11px] text-on-surface-variant">{label}</span>
      <span className={`mono rounded-full px-2 py-0.5 text-[9px] font-semibold ${ok ? 'bg-[#9cf2e8] text-[#00201d]' : 'bg-surface-container text-on-surface-variant'}`}>
        {ok ? 'SÍ' : 'NO'}
      </span>
    </div>
  );
}
