import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppointmentDto } from '../api';
import {
  api,
  CreateDgiiConfigRequest,
  CreateNcfSequenceRequest,
  DgiiConfigDto,
  DgiiStatus,
  DgiiSubmissionDto,
  InvoiceGeneratedResult,
  NcfSequenceDto,
  NcfType,
} from '../api';

interface Props {
  appointments: AppointmentDto[];
  onRefresh: () => Promise<void>;
}

const NCF_TYPE_LABELS: Record<NcfType, string> = {
  CreditoFiscal: '31 · Crédito Fiscal',
  Consumo: '32 · Consumo',
  Servicios: '31 · Servicios',
  ServiciosExento: '32 · Servicios Exento',
  Mixto: '33 · Mixto',
  RegimenEspecial: '34 · Régimen Especial',
  NotaCredito: '41 · Nota de Crédito',
  NotaDebito: '43 · Nota de Débito',
  Anulacion: '44 · Anulación',
  Sustitucion: '45 · Sustitución',
  Exportacion: '46 · Exportación',
};

const STATUS_STYLES: Record<DgiiStatus, string> = {
  Pending: 'bg-amber-50 text-amber-800 border border-amber-200',
  Sent: 'bg-sky-50 text-sky-800 border border-sky-200',
  Acknowledged: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
  Rejected: 'bg-rose-50 text-rose-800 border border-rose-200',
  Cancelled: 'bg-surface-container-low text-on-surface-variant border border-outline-variant',
};

const STATUS_LABELS: Record<DgiiStatus, string> = {
  Pending: 'Pendiente',
  Sent: 'Enviado',
  Acknowledged: 'Aceptado',
  Rejected: 'Rechazado',
  Cancelled: 'Cancelado',
};

type Tab = 'config' | 'sequences' | 'generate' | 'history';

export function InvoicingView({ appointments, onRefresh }: Props) {
  const [tab, setTab] = useState<Tab>('config');
  const [config, setConfig] = useState<DgiiConfigDto | null>(null);
  const [sequences, setSequences] = useState<NcfSequenceDto[]>([]);
  const [submissions, setSubmissions] = useState<DgiiSubmissionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [dispatching, setDispatching] = useState(false);

  // Config form
  const [configForm, setConfigForm] = useState<CreateDgiiConfigRequest>({
    rnc: '',
    razonSocial: '',
    nombreComercial: '',
    apiKey: '',
    apiSecret: '',
    certificatePfx: '',
    certificatePassword: '',
    environment: 'Certification',
    webhookUrl: null,
  });
  const [savingConfig, setSavingConfig] = useState(false);

  // Sequence form
  const [seqForm, setSeqForm] = useState<CreateNcfSequenceRequest>({
    type: 'Consumo',
    start: 1000,
    end: 999999,
    expirationDate: new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0],
  });
  const [savingSeq, setSavingSeq] = useState(false);

  // Generate form
  const [generateAppointmentId, setGenerateAppointmentId] = useState('');
  const [generateType, setGenerateType] = useState<NcfType>('Consumo');
  const [lastResult, setLastResult] = useState<InvoiceGeneratedResult | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cfg, seqs, subs] = await Promise.all([
        api.getDgiiConfig(),
        api.getNcfSequences(),
        api.getSubmissions(),
      ]);
      setConfig(cfg);
      setSequences(seqs);
      setSubmissions(subs);
      if (cfg) {
        setConfigForm((f) => ({
          ...f,
          rnc: cfg.rnc,
          razonSocial: cfg.razonSocial,
          nombreComercial: cfg.nombreComercial,
          environment: cfg.environment,
        }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al cargar datos de facturación');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setError(null);
    setSuccess(null);
    try {
      // El certificado .pfx se envía como base64; si el usuario no lo reemplaza,
      // mantenemos el existente (el backend lo re-cifra). Aquí validamos mínimos.
      await api.createDgiiConfig(configForm);
      setSuccess('Configuración DGII guardada correctamente.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al guardar la configuración');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleToggleConfig = async (active: boolean) => {
    try {
      await api.setDgiiConfigActive(active);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al cambiar el estado de la config');
    }
  };

  const handleCreateSequence = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSeq(true);
    setError(null);
    setSuccess(null);
    try {
      await api.createNcfSequence(seqForm);
      setSuccess('Secuencia NCF creada.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al crear la secuencia NCF');
    } finally {
      setSavingSeq(false);
    }
  };

  const handleToggleSequence = async (seq: NcfSequenceDto, active: boolean) => {
    try {
      await api.setNcfSequenceActive(seq.id, active);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al cambiar la secuencia');
    }
  };

  const handleGenerate = async (appointmentId: string, type: NcfType) => {
    setGenerating(true);
    setGeneratingId(appointmentId);
    setError(null);
    setSuccess(null);
    setLastResult(null);
    try {
      const result = await api.generateInvoice(appointmentId, type);
      setLastResult(result);
      setSuccess(`e-CF generado: ${result.ncf}. Revisa el historial para el envío a DGII.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al generar el e-CF');
    } finally {
      setGenerating(false);
      setGeneratingId(null);
    }
  };

  const handleDispatch = async () => {
    setDispatching(true);
    setError(null);
    setSuccess(null);
    try {
      await api.dispatchPending();
      setSuccess('Despacho procesado. Revisa el historial para los nuevos estados.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error en el despacho');
    } finally {
      setDispatching(false);
    }
  };

  const activeSequence = useMemo(
    () => sequences.find((s) => s.isActive && (s.type === generateType || s.type === 'Consumo')),
    [sequences, generateType],
  );

  const pendingCount = useMemo(
    () => submissions.filter((s) => s.status === 'Pending' || s.status === 'Sent').length,
    [submissions],
  );

  if (loading) {
    return <div className="p-8 text-sm text-on-surface-variant">Cargando facturación...</div>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-primary text-xs font-bold uppercase tracking-wider mb-1">
            <span className="material-symbols-outlined text-sm">receipt_long</span>
            Facturación Electrónica
          </div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">e-CF · DGII</h1>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Emite comprobantes electrónicos y envíalos a DGII (modo mock en desarrollo).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 bg-white border border-outline-variant/40 hover:bg-surface-container-low text-on-surface px-3.5 py-2 rounded-full text-xs font-semibold shadow-2xs"
          >
            <span className="material-symbols-outlined text-base text-primary">refresh</span>
            Actualizar
          </button>
          <button
            onClick={() => void handleDispatch()}
            disabled={dispatching || pendingCount === 0}
            className="inline-flex items-center gap-1.5 bg-primary-container hover:bg-primary text-white px-4 py-2 rounded-full text-xs font-semibold shadow-sm transition-all disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-base">local_shipping</span>
            {dispatching ? 'Despachando...' : `Despachar pendientes (${pendingCount})`}
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl text-sm flex items-start justify-between gap-3">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-rose-600 hover:text-rose-800 font-semibold">
            ✕
          </button>
        </div>
      )}
      {success && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm flex items-start justify-between gap-3">
          <span>{success}</span>
          <button onClick={() => setSuccess(null)} className="text-emerald-600 hover:text-emerald-800 font-semibold">
            ✕
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-outline-variant/20 pb-px">
        {(
          [
            { key: 'config', label: 'Configuración DGII', icon: 'settings' },
            { key: 'sequences', label: 'Secuencias NCF', icon: 'format_list_numbered' },
            { key: 'generate', label: 'Generar e-CF', icon: 'create' },
            { key: 'history', label: `Historial (${submissions.length})`, icon: 'history' },
          ] as { key: Tab; label: string; icon: string }[]
        ).map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              tab === t.key
                ? 'border-primary text-primary'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-sm">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'config' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-outline-variant/20 shadow-xs">
            <h2 className="text-base font-bold text-on-surface mb-1">Configuración del emisor</h2>
            <p className="text-xs text-on-surface-variant mb-4">
              Datos de la clínica y certificado .pfx para la firma del e-CF.
            </p>
            <form onSubmit={handleSaveConfig} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">RNC emisor *</span>
                <input
                  required
                  value={configForm.rnc}
                  onChange={(e) => setConfigForm({ ...configForm, rnc: e.target.value })}
                  placeholder="12345678-9"
                  className="border border-outline-variant/40 rounded-lg px-3 py-2 text-sm bg-white text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">Razón social *</span>
                <input
                  required
                  value={configForm.razonSocial}
                  onChange={(e) => setConfigForm({ ...configForm, razonSocial: e.target.value })}
                  placeholder="Clinica ... S.A."
                  className="border border-outline-variant/40 rounded-lg px-3 py-2 text-sm bg-white text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">Nombre comercial</span>
                <input
                  value={configForm.nombreComercial}
                  onChange={(e) => setConfigForm({ ...configForm, nombreComercial: e.target.value })}
                  placeholder="AuraSculpt"
                  className="border border-outline-variant/40 rounded-lg px-3 py-2 text-sm bg-white text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">Entorno</span>
                <select
                  value={configForm.environment}
                  onChange={(e) =>
                    setConfigForm({ ...configForm, environment: e.target.value as 'Certification' | 'Production' })
                  }
                  className="border border-outline-variant/40 rounded-lg px-3 py-2 text-sm bg-white text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
                >
                  <option value="Certification">Certificación (test)</option>
                  <option value="Production">Producción</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 md:col-span-2">
                <span className="text-xs font-semibold text-on-surface">Certificado .pfx (base64)</span>
                <textarea
                  value={configForm.certificatePfx}
                  onChange={(e) => setConfigForm({ ...configForm, certificatePfx: e.target.value })}
                  placeholder="Subí el archivo .pfx y pegá su contenido base64 (o dejá vacío para mantener el actual)"
                  rows={3}
                  className="border border-outline-variant/40 rounded-lg px-3 py-2 text-xs bg-white text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40 font-mono"
                />
              </label>
              <label className="flex flex-col gap-1 md:col-span-2">
                <span className="text-xs font-semibold text-on-surface">Contraseña del certificado</span>
                <input
                  type="password"
                  value={configForm.certificatePassword}
                  onChange={(e) => setConfigForm({ ...configForm, certificatePassword: e.target.value })}
                  placeholder="••••••"
                  className="border border-outline-variant/40 rounded-lg px-3 py-2 text-sm bg-white text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </label>
              <div className="md:col-span-2 flex items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="inline-flex items-center gap-1.5 bg-primary hover:bg-primary/90 text-white px-4 py-2 rounded-full text-xs font-semibold shadow-sm transition-all disabled:opacity-50"
                >
                  {savingConfig ? 'Guardando...' : 'Guardar configuración'}
                </button>
                {config && (
                  <span className="inline-flex items-center gap-1.5 text-xs">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        config.isActive ? 'bg-emerald-500' : 'bg-rose-400'
                      }`}
                    />
                    {config.isActive ? 'Configuración activa' : 'Configuración inactiva'}
                  </span>
                )}
              </div>
            </form>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-outline-variant/20 shadow-xs flex flex-col gap-4">
            <h2 className="text-base font-bold text-on-surface">Estado del integración</h2>
            <Row label="RNC" value={config?.rnc || '—'} />
            <Row label="Razón social" value={config?.razonSocial || '—'} />
            <Row label="Entorno" value={config?.environment || '—'} />
            <Row label="Activa" value={config?.isActive ? 'Sí' : 'No'} />
            <div className="mt-auto pt-3 border-t border-outline-variant/10">
              <button
                onClick={() => handleToggleConfig(!config?.isActive)}
                className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-all ${
                  config?.isActive
                    ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                }`}
              >
                {config?.isActive ? 'Desactivar integración' : 'Activar integración'}
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'sequences' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-outline-variant/20 shadow-xs">
            <h2 className="text-base font-bold text-on-surface mb-1">Secuencias NCF</h2>
            <p className="text-xs text-on-surface-variant mb-4">
              Cada comprobante consume el siguiente número de la secuencia activa del tipo.
            </p>
            {sequences.length === 0 ? (
              <p className="text-sm text-on-surface-variant py-6 text-center">
                No hay secuencias. Creá una para comenzar a emitir.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wider text-on-surface-variant border-b border-outline-variant/20">
                      <th className="py-2 pr-3">Tipo</th>
                      <th className="py-2 pr-3">Rango</th>
                      <th className="py-2 pr-3">Actual / Total</th>
                      <th className="py-2 pr-3">Vencimiento</th>
                      <th className="py-2">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sequences.map((s) => (
                      <tr key={s.id} className="border-b border-outline-variant/10 last:border-0">
                        <td className="py-3 pr-3 font-medium">{NCF_TYPE_LABELS[s.type] ?? s.type}</td>
                        <td className="py-3 pr-3 text-on-surface-variant">
                          {s.start} – {s.end}
                        </td>
                        <td className="py-3 pr-3 mono">
                          {s.current} / {s.end - s.start + 1}
                        </td>
                        <td className="py-3 pr-3 text-on-surface-variant">
                          {new Date(s.expirationDate).toLocaleDateString('es-DO')}
                        </td>
                        <td className="py-3">
                          <button
                            onClick={() => void handleToggleSequence(s, !s.isActive)}
                            className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                              s.isActive
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                : 'bg-surface-container-low text-on-surface-variant border border-outline-variant hover:bg-surface-container'
                            }`}
                          >
                            {s.isActive ? 'Activa' : 'Inactiva'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white p-6 rounded-2xl border border-outline-variant/20 shadow-xs">
            <h2 className="text-base font-bold text-on-surface mb-1">Nueva secuencia</h2>
            <p className="text-xs text-on-surface-variant mb-4">Define el rango de números para un tipo de comprobante.</p>
            <form onSubmit={handleCreateSequence} className="flex flex-col gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">Tipo</span>
                <select
                  value={seqForm.type}
                  onChange={(e) => setSeqForm({ ...seqForm, type: e.target.value as NcfType })}
                  className="border border-outline-variant/40 rounded-lg px-3 py-2 text-sm bg-white text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
                >
                  {Object.entries(NCF_TYPE_LABELS).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-on-surface">Desde</span>
                  <input
                    type="number"
                    required
                    min={0}
                    value={seqForm.start}
                    onChange={(e) => setSeqForm({ ...seqForm, start: Number(e.target.value) })}
                    className="border border-outline-variant/40 rounded-lg px-3 py-2 text-sm bg-white text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-on-surface">Hasta</span>
                  <input
                    type="number"
                    required
                    min={0}
                    value={seqForm.end}
                    onChange={(e) => setSeqForm({ ...seqForm, end: Number(e.target.value) })}
                    className="border border-outline-variant/40 rounded-lg px-3 py-2 text-sm bg-white text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">Vencimiento</span>
                <input
                  type="date"
                  required
                  value={seqForm.expirationDate}
                  onChange={(e) => setSeqForm({ ...seqForm, expirationDate: e.target.value })}
                  className="border border-outline-variant/40 rounded-lg px-3 py-2 text-sm bg-white text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </label>
              <button
                type="submit"
                disabled={savingSeq}
                className="inline-flex items-center justify-center gap-1.5 bg-primary hover:bg-primary/90 text-white px-4 py-2 rounded-full text-xs font-semibold shadow-sm transition-all disabled:opacity-50 mt-1"
              >
                {savingSeq ? 'Creando...' : 'Crear secuencia'}
              </button>
            </form>
          </div>
        </div>
      )}

      {tab === 'generate' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-outline-variant/20 shadow-xs">
            <h2 className="text-base font-bold text-on-surface mb-1">Generar e-CF</h2>
            <p className="text-xs text-on-surface-variant mb-4">
              Seleccioná una cita y el tipo de comprobante. El XML se firma con el certificado configurado y el envío a DGII se procesa al despachar.
            </p>
            {appointments.length === 0 ? (
              <p className="text-sm text-on-surface-variant py-6 text-center">
                No hay citas para facturar. Creá una cita primero.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wider text-on-surface-variant border-b border-outline-variant/20">
                      <th className="py-2 pr-3">Cita</th>
                      <th className="py-2 pr-3">Paciente</th>
                      <th className="py-2 pr-3">Tratamiento</th>
                      <th className="py-2 pr-3">Fecha</th>
                      <th className="py-2 pr-3">Total (DOP)</th>
                      <th className="py-2">Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {appointments.map((a) => {
                      const busy = generatingId === a.id;
                      return (
                        <tr key={a.id} className="border-b border-outline-variant/10 last:border-0">
                          <td className="py-3 pr-3 font-mono text-xs">{a.code}</td>
                          <td className="py-3 pr-3">{a.patientName}</td>
                          <td className="py-3 pr-3 text-on-surface-variant">{a.treatmentName}</td>
                          <td className="py-3 pr-3 text-on-surface-variant">
                            {new Date(a.scheduledAt).toLocaleString('es-DO')}
                          </td>
                          <td className="py-3 pr-3 mono">{a.totalPriceDop.toFixed(2)}</td>
                          <td className="py-3">
                            <button
                              onClick={() => void handleGenerate(a.id, generateType)}
                              disabled={busy || generating}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-semibold bg-primary-container hover:bg-primary text-white transition-colors disabled:opacity-50"
                            >
                              {busy ? 'Generando...' : 'Generar e-CF'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white p-6 rounded-2xl border border-outline-variant/20 shadow-xs flex flex-col gap-4">
            <h2 className="text-base font-bold text-on-surface">Parámetros</h2>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-on-surface">Tipo de comprobante</span>
              <select
                value={generateType}
                onChange={(e) => setGenerateType(e.target.value as NcfType)}
                className="border border-outline-variant/40 rounded-lg px-3 py-2 text-sm bg-white text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                {Object.entries(NCF_TYPE_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <div className="text-xs text-on-surface-variant bg-surface-container-low rounded-lg p-3">
              {activeSequence ? (
                <>
                  Secuencia activa: <b className="text-on-surface">{NCF_TYPE_LABELS[activeSequence.type] ?? activeSequence.type}</b>
                  <br />
                  Siguiente número: <b className="mono text-on-surface">{activeSequence.current}</b>
                </>
              ) : (
                'No hay secuencia activa para este tipo. Creá una en la pestaña “Secuencias NCF”.'
              )}
            </div>
            {lastResult && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                <div className="font-bold mb-1">e-CF generado</div>
                <div>NCF: <b className="mono">{lastResult.ncf}</b></div>
                <div className="mt-1 break-all font-mono text-[10px] text-emerald-700">
                  {lastResult.xmlSigned.slice(0, 160)}…
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="bg-white p-6 rounded-2xl border border-outline-variant/20 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-on-surface">Historial de envíos</h2>
              <p className="text-xs text-on-surface-variant">Estado de cada e-CF ante DGII (mock).</p>
            </div>
            <button
              onClick={() => void handleDispatch()}
              disabled={dispatching || pendingCount === 0}
              className="inline-flex items-center gap-1.5 bg-primary-container hover:bg-primary text-white px-4 py-2 rounded-full text-xs font-semibold shadow-sm transition-all disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-base">local_shipping</span>
              {dispatching ? 'Despachando...' : 'Despachar pendientes'}
            </button>
          </div>
          {submissions.length === 0 ? (
            <p className="text-sm text-on-surface-variant py-8 text-center">
              Aún no hay comprobantes emitidos.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wider text-on-surface-variant border-b border-outline-variant/20">
                    <th className="py-2 pr-3">NCF</th>
                    <th className="py-2 pr-3">Tipo</th>
                    <th className="py-2 pr-3">Estado</th>
                    <th className="py-2 pr-3">Track ID</th>
                    <th className="py-2 pr-3">Reintentos</th>
                    <th className="py-2 pr-3">Enviado</th>
                    <th className="py-2">Error</th>
                  </tr>
                </thead>
                <tbody>
                  {submissions.map((s) => (
                    <tr key={s.id} className="border-b border-outline-variant/10 last:border-0 align-top">
                      <td className="py-3 pr-3 font-mono text-xs">{s.ncf}</td>
                      <td className="py-3 pr-3 text-on-surface-variant">
                        {NCF_TYPE_LABELS[s.type] ?? s.type}
                      </td>
                      <td className="py-3 pr-3">
                        <span className={`px-2 py-1 rounded-full text-[11px] font-semibold ${STATUS_STYLES[s.status]}`}>
                          {STATUS_LABELS[s.status]}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-mono text-[11px] text-on-surface-variant">{s.trackId || '—'}</td>
                      <td className="py-3 pr-3">{s.retryCount}</td>
                      <td className="py-3 pr-3 text-on-surface-variant">
                        {new Date(s.sentAt).toLocaleString('es-DO')}
                      </td>
                      <td className="py-3 text-[11px] text-rose-700 max-w-xs truncate" title={s.errorMessage ?? ''}>
                        {s.errorMessage || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <span className="text-on-surface-variant">{label}</span>
      <span className="font-medium text-on-surface text-right break-all">{value}</span>
    </div>
  );
}
