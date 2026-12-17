import React, { useState } from 'react';
import {
  AppointmentDto,
  CashMovementDto,
  CashMovementType,
  DailyFinancialLedgerDto,
  SupplierPurchaseDto,
} from '../api';
import { toLocalDateTimeInputs } from './ClinicViews';

interface Props {
  ledger: DailyFinancialLedgerDto | null;
  appointments?: AppointmentDto[];
  purchases?: SupplierPurchaseDto[];
  onRefresh: () => Promise<void>;
  onNavigateToPurchases: () => void;
  onOpenPatientRecord: (patientId: string) => void;
}

const DOP_TO_USD_RATE = 60.0;

function deriveMovementsFallback(
  appointments: AppointmentDto[],
  purchases: SupplierPurchaseDto[]
): CashMovementDto[] {
  const list: CashMovementDto[] = [];

  for (const a of appointments) {
    if (a.status === 'Cancelled') continue;

    if (a.isDepositVerified && a.balanceAmountDop === 0) {
      const channel = a.depositBankName
        ? `${a.depositBankName}${a.depositReference ? ` · ${a.depositReference}` : ''}`
        : 'Pago Confirmado (100%)';
      list.push({
        id: `${a.id}:full`,
        occurredAt: a.scheduledAt,
        direction: 'IN',
        movementType: 'FullAppointmentPayment',
        referenceCode: a.code,
        patientId: a.patientId,
        appointmentId: a.id,
        purchaseId: null,
        counterpartyName: a.patientName,
        concept: `Pago Completo (100%) · ${a.treatmentName}`,
        paymentChannel: channel,
        originalCurrency: 'DOP',
        originalAmount: a.depositAmountDop,
        amountDop: a.depositAmountDop,
        amountUsd: Math.round((a.depositAmountDop / DOP_TO_USD_RATE) * 100) / 100,
      });
    } else if (a.isDepositVerified && a.balanceAmountDop > 0) {
      const channel = a.depositBankName
        ? `${a.depositBankName}${a.depositReference ? ` · ${a.depositReference}` : ''}`
        : 'Anticipo Confirmado';
      list.push({
        id: `${a.id}:deposit`,
        occurredAt: a.scheduledAt,
        direction: 'IN',
        movementType: 'Deposit50',
        referenceCode: a.code,
        patientId: a.patientId,
        appointmentId: a.id,
        purchaseId: null,
        counterpartyName: a.patientName,
        concept: `Abono 50% · ${a.treatmentName}`,
        paymentChannel: channel,
        originalCurrency: 'DOP',
        originalAmount: a.depositAmountDop,
        amountDop: a.depositAmountDop,
        amountUsd: Math.round((a.depositAmountDop / DOP_TO_USD_RATE) * 100) / 100,
      });
    }

    if (a.isBalancePaid && a.balanceAmountDop > 0) {
      const methodLabel =
        a.balancePaymentMethod === 'CardPos'
          ? 'Tarjeta POS'
          : a.balancePaymentMethod === 'Cash'
          ? 'Efectivo'
          : a.balancePaymentMethod === 'BankTransfer'
          ? 'Transferencia Bancaria'
          : 'Liquidación en Cabina';
      list.push({
        id: `${a.id}:balance`,
        occurredAt: new Date(new Date(a.scheduledAt).getTime() + 45 * 60000).toISOString(),
        direction: 'IN',
        movementType: 'BalanceSettlement',
        referenceCode: a.code,
        patientId: a.patientId,
        appointmentId: a.id,
        purchaseId: null,
        counterpartyName: a.patientName,
        concept: `Liquidación Saldo 50% · ${a.treatmentName}`,
        paymentChannel: methodLabel,
        originalCurrency: 'DOP',
        originalAmount: a.balanceAmountDop,
        amountDop: a.balanceAmountDop,
        amountUsd: Math.round((a.balanceAmountDop / DOP_TO_USD_RATE) * 100) / 100,
      });
    }
  }

  for (const p of purchases) {
    if (p.paymentStatus !== 'Paid') continue;
    const isUsd = p.currency.toUpperCase() === 'USD';
    const amountDop = isUsd ? Math.round(p.total * DOP_TO_USD_RATE * 100) / 100 : p.total;
    const amountUsd = isUsd ? p.total : Math.round((p.total / DOP_TO_USD_RATE) * 100) / 100;
    const summary =
      p.items.length > 0
        ? p.items.map((i) => `${i.quantity}x ${i.supplyName}`).join(', ')
        : 'Insumos clínicos';

    list.push({
      id: `${p.id}:purchase`,
      occurredAt: `${p.purchaseDate}T12:00:00Z`,
      direction: 'OUT',
      movementType: 'SupplierPurchase',
      referenceCode: p.invoiceNumber,
      patientId: null,
      appointmentId: null,
      purchaseId: p.id,
      counterpartyName: p.supplierName,
      concept: `Compra de Insumos (${
        p.paymentTerm === 'Cash' ? 'Contado' : 'Pago Crédito 30d'
      }) · ${summary}`,
      paymentChannel:
        p.paymentTerm === 'Cash'
          ? `Contado (${p.currency})`
          : `Liquidación Crédito (${p.currency})`,
      originalCurrency: p.currency,
      originalAmount: p.total,
      amountDop,
      amountUsd,
    });
  }

  return list.sort(
    (x, y) => new Date(y.occurredAt).getTime() - new Date(x.occurredAt).getTime()
  );
}

const MOVEMENT_BADGES: Record<
  CashMovementType,
  { label: string; className: string }
> = {
  Deposit50: {
    label: '↗ Abono 50%',
    className: 'bg-sky-50 text-sky-800 border border-sky-200',
  },
  FullAppointmentPayment: {
    label: '↗ Pago Completo 100%',
    className: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
  },
  BalanceSettlement: {
    label: '↗ Saldo 50% Cabina',
    className: 'bg-teal-50 text-teal-800 border border-teal-200',
  },
  SupplierPurchase: {
    label: '↙ Compra Insumos',
    className: 'bg-rose-50 text-rose-800 border border-rose-200',
  },
};

export const FinanceLedgerView: React.FC<Props> = ({
  ledger,
  appointments = [],
  purchases = [],
  onRefresh,
  onNavigateToPurchases,
  onOpenPatientRecord,
}) => {
  const todayYmd = toLocalDateTimeInputs().date;
  const [periodMode, setPeriodMode] = useState<'today' | 'month' | 'date' | 'all'>('month');
  const [selectedDate, setSelectedDate] = useState<string>(todayYmd);
  const [typeFilter, setTypeFilter] = useState<'ALL' | CashMovementType>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  if (!ledger) {
    return (
      <div className="p-8 text-sm text-on-surface-variant">Cargando libro de caja...</div>
    );
  }

  const allMovements =
    ledger.movements && ledger.movements.length >= 0
      ? ledger.movements
      : deriveMovementsFallback(appointments, purchases);

  const now = new Date();
  const periodMovements = allMovements.filter((m) => {
    if (periodMode === 'all') return true;
    const mDate = new Date(m.occurredAt);
    const mYmd = toLocalDateTimeInputs(m.occurredAt).date;
    if (periodMode === 'today') return mYmd === todayYmd;
    if (periodMode === 'date') return mYmd === selectedDate;
    return (
      mDate.getFullYear() === now.getFullYear() &&
      mDate.getMonth() === now.getMonth()
    );
  });

  const filteredMovements = periodMovements.filter((m) => {
    if (typeFilter !== 'ALL' && m.movementType !== typeFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      m.counterpartyName.toLowerCase().includes(q) ||
      m.concept.toLowerCase().includes(q) ||
      m.referenceCode.toLowerCase().includes(q) ||
      m.paymentChannel.toLowerCase().includes(q)
    );
  });

  // KPIs calculadas sobre el período seleccionado
  const totalInDop = periodMovements
    .filter((m) => m.direction === 'IN')
    .reduce((sum, m) => sum + m.amountDop, 0);
  const depositsInDop = periodMovements
    .filter((m) => m.movementType === 'Deposit50')
    .reduce((sum, m) => sum + m.amountDop, 0);
  const fullAndBalanceInDop = totalInDop - depositsInDop;

  const purchaseMovements = periodMovements.filter(
    (m) => m.movementType === 'SupplierPurchase'
  );
  const totalOutDop = purchaseMovements.reduce((sum, m) => sum + m.amountDop, 0);
  const totalOutUsd = purchaseMovements.reduce((sum, m) => sum + m.amountUsd, 0);

  const netFlowDop = totalInDop - totalOutDop;
  const netFlowUsd = Math.round((netFlowDop / DOP_TO_USD_RATE) * 100) / 100;

  const visibleInTotal = filteredMovements
    .filter((m) => m.direction === 'IN')
    .reduce((sum, m) => sum + m.amountDop, 0);
  const visibleOutTotal = filteredMovements
    .filter((m) => m.direction === 'OUT')
    .reduce((sum, m) => sum + m.amountDop, 0);
  const visibleNetTotal = visibleInTotal - visibleOutTotal;

  const totalPendingPayablesUsd = ledger.pendingSupplierPayables.reduce(
    (s, p) => s + p.totalUsd,
    0
  );

  const countByType = (t: CashMovementType) =>
    periodMovements.filter((m) => m.movementType === t).length;

  const csvText = (value: string) => {
    // Neutraliza fórmulas de Excel y escapa comillas para CSV válido.
    const safe = /^[=+@\t\r]/.test(value) ? `'${value}` : value;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const handleExportCsv = () => {
    if (filteredMovements.length === 0) return;

    const headers = [
      'Fecha_Hora',
      'Direccion',
      'Tipo_Movimiento',
      'Referencia',
      'Paciente_o_Proveedor',
      'Concepto',
      'Canal_o_Medio',
      'Moneda_Origen',
      'Monto_Origen',
      'Entrada_DOP',
      'Salida_DOP',
    ];
    const rows = filteredMovements.map((m) => [
      csvText(new Date(m.occurredAt).toLocaleString('es-DO')),
      m.direction === 'IN' ? 'INGRESO' : 'EGRESO',
      csvText(m.movementType),
      csvText(m.referenceCode),
      csvText(m.counterpartyName),
      csvText(m.concept),
      csvText(m.paymentChannel),
      csvText(m.originalCurrency),
      m.originalAmount.toFixed(2),
      (m.direction === 'IN' ? m.amountDop : 0).toFixed(2),
      (m.direction === 'OUT' ? m.amountDop : 0).toFixed(2),
    ]);

    // BOM para que Excel lea los acentos correctamente; Blob evita límites
    // y problemas de data URLs con '#' o caracteres especiales.
    const csvContent =
      '\ufeff' +
      [headers.join(','), ...rows.map((row) => row.join(','))].join('\r\n');
    const blob = new Blob([csvContent], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);

    const periodSuffix =
      periodMode === 'month'
        ? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
        : periodMode === 'all'
          ? 'todo'
          : selectedDate;
    const link = document.createElement('a');
    link.href = url;
    link.download = `movimientos_caja_aurasculpt_${periodSuffix}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-primary text-xs font-bold uppercase tracking-wider mb-1">
            <span className="material-symbols-outlined text-sm">payments</span>
            <span>AuraSculpt Clinical Suite · Libro Diario de Movimientos</span>
          </div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">
            Caja & Contabilidad (Movimientos Individuales)
          </h1>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Cada ingreso (abono 50%, pago completo 100%, liquidación de saldo) y cada egreso por compra pagada aparece en su propia fila por separado.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 bg-white border border-outline-variant/40 hover:bg-surface-container-low text-on-surface px-3.5 py-2 rounded-full text-xs font-semibold shadow-2xs"
          >
            <span className="material-symbols-outlined text-base text-primary">refresh</span>
            <span>Actualizar</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredMovements.length === 0}
            className="inline-flex items-center gap-1.5 bg-white border border-outline-variant/40 hover:bg-surface-container-low text-on-surface px-4 py-2 rounded-full text-xs font-semibold shadow-2xs disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-base text-primary">download</span>
            <span>Exportar Movimientos CSV</span>
          </button>
          <button
            type="button"
            onClick={onNavigateToPurchases}
            className="inline-flex items-center gap-1.5 bg-primary-container hover:bg-primary text-white px-4 py-2 rounded-full text-xs font-semibold shadow-sm transition-all"
          >
            <span className="material-symbols-outlined text-base">local_shipping</span>
            <span>Ir a Compras & Facturas</span>
          </button>
        </div>
      </div>

      {/* 4 KPI CARDS DEL PERÍODO */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-outline-variant/20 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-on-surface-variant mb-1">
            <span className="font-medium">1. Ingresos en Caja (+)</span>
            <span className="material-symbols-outlined text-base text-emerald-700">
              arrow_downward
            </span>
          </div>
          <div>
            <div className="text-2xl font-bold text-emerald-800 mono">
              + RD$ {totalInDop.toLocaleString()}
            </div>
            <div className="text-[11px] text-on-surface-variant mt-0.5">
              {periodMovements.filter((m) => m.direction === 'IN').length} movimientos de entrada
            </div>
          </div>
          <div className="text-[10px] text-on-surface-variant/90 border-t border-outline-variant/10 pt-2 mt-2 flex flex-wrap justify-between gap-1">
            <span>Abonos 50%: RD$ {depositsInDop.toLocaleString()}</span>
            <span>Completos/Saldos: RD$ {fullAndBalanceInDop.toLocaleString()}</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-outline-variant/20 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-on-surface-variant mb-1">
            <span className="font-medium">2. Compras Pagadas (-)</span>
            <span className="material-symbols-outlined text-base text-rose-600">
              arrow_upward
            </span>
          </div>
          <div>
            <div className="text-2xl font-bold text-rose-700 mono">
              - RD$ {totalOutDop.toLocaleString()}
            </div>
            <div className="text-[11px] text-on-surface-variant mt-0.5">
              {purchaseMovements.length} compras pagadas a proveedores
            </div>
          </div>
          <div className="text-[10px] text-on-surface-variant/90 border-t border-outline-variant/10 pt-2 mt-2 flex justify-between mono">
            <span>Equivalente USD:</span>
            <span>US$ {totalOutUsd.toLocaleString()}</span>
          </div>
        </div>

        <div
          className={`p-4 rounded-2xl border shadow-xs flex flex-col justify-between ${
            netFlowDop >= 0
              ? 'bg-gradient-to-br from-emerald-50/70 to-white border-emerald-200/70'
              : 'bg-gradient-to-br from-rose-50/70 to-white border-rose-200/70'
          }`}
        >
          <div className="flex items-center justify-between text-xs mb-1">
            <span
              className={`font-bold ${
                netFlowDop >= 0 ? 'text-emerald-900' : 'text-rose-900'
              }`}
            >
              3. FLUJO NETO DE CAJA
            </span>
            <span
              className={`material-symbols-outlined text-base ${
                netFlowDop >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              account_balance_wallet
            </span>
          </div>
          <div>
            <div
              className={`text-2xl font-black mono ${
                netFlowDop >= 0 ? 'text-emerald-900' : 'text-rose-800'
              }`}
            >
              RD$ {netFlowDop.toLocaleString()}
            </div>
            <div
              className={`text-[11px] font-semibold mt-0.5 ${
                netFlowDop >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              ≈ US$ {netFlowUsd.toLocaleString()} (Entradas − Salidas)
            </div>
          </div>
          <div className="text-[10px] text-on-surface-variant border-t border-outline-variant/10 pt-2 mt-2 flex justify-between mono">
            <span>Costo viales hoy: US$ {ledger.totalSuppliesCostUsd}</span>
            <span>Margen: {ledger.grossClinicalMarginPercent}%</span>
          </div>
        </div>

        <div
          onClick={onNavigateToPurchases}
          className="bg-amber-50/60 p-4 rounded-2xl border border-amber-200 shadow-xs flex flex-col justify-between cursor-pointer hover:border-amber-400"
        >
          <div className="flex items-center justify-between text-xs text-amber-900 mb-1">
            <span className="font-bold">4. Cuentas por Pagar (Crédito)</span>
            <span className="material-symbols-outlined text-base text-amber-700">
              event_upcoming
            </span>
          </div>
          <div>
            <div className="text-2xl font-black text-amber-900 mono">
              US$ {totalPendingPayablesUsd.toLocaleString()}
            </div>
            <div className="text-[11px] text-amber-800 font-medium mt-0.5">
              {ledger.pendingSupplierPayables.length} facturas pendientes (entran a caja al pagarse)
            </div>
          </div>
          <div className="text-[10px] text-primary font-bold border-t border-amber-200/60 pt-2 mt-2">
            Gestionar pagos a proveedores →
          </div>
        </div>
      </div>

      {/* BARRA DE FILTROS: PERÍODO + TIPO DE MOVIMIENTO + BUSCADOR */}
      <div className="bg-white p-4 rounded-2xl border border-outline-variant/20 shadow-xs flex flex-col gap-3 text-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mono text-[10px] uppercase font-bold text-on-surface-variant">
              Período:
            </span>
            <div className="flex items-center gap-1 bg-surface-container-low p-1 rounded-full">
              {(
                [
                  ['today', 'Hoy'],
                  ['month', 'Este Mes'],
                  ['all', 'Todos'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setPeriodMode(k)}
                  className={`px-3 py-1 rounded-full font-semibold transition-all ${
                    periodMode === k
                      ? 'bg-primary-container text-white shadow-2xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (!e.target.value) return;
                setSelectedDate(e.target.value);
                setPeriodMode('date');
              }}
              className={`border rounded-full px-3 py-1 mono font-semibold ${
                periodMode === 'date'
                  ? 'border-primary bg-primary/5 text-primary'
                  : 'border-outline-variant/40 bg-surface-container-low'
              }`}
            />
          </div>

          <div className="relative flex-1 max-w-sm">
            <span className="material-symbols-outlined text-base text-on-surface-variant absolute left-3 top-1.5">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar paciente, proveedor, código o factura..."
              className="w-full pl-9 pr-3 py-1.5 rounded-full bg-surface-container-low border border-outline-variant/30 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-outline-variant/15">
          <span className="mono text-[10px] uppercase font-bold text-on-surface-variant mr-1">
            Tipo de Movimiento:
          </span>
          {(
            [
              ['ALL', `Todos (${periodMovements.length})`],
              ['Deposit50', `Abonos 50% (${countByType('Deposit50')})`],
              ['FullAppointmentPayment', `Pagos Completos 100% (${countByType('FullAppointmentPayment')})`],
              ['BalanceSettlement', `Saldos 50% Cabina (${countByType('BalanceSettlement')})`],
              ['SupplierPurchase', `Compras / Egresos (${countByType('SupplierPurchase')})`],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTypeFilter(k)}
              className={`px-3 py-1 rounded-full font-semibold transition-all ${
                typeFilter === k
                  ? 'bg-primary-container text-white shadow-2xs'
                  : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* TABLA DE MOVIMIENTOS INDIVIDUALES */}
      <div className="bg-white rounded-2xl border border-outline-variant/20 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-outline-variant/15 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-on-surface">
              Libro Diario de Movimientos de Caja (Uno por Transacción)
            </h2>
            <p className="text-xs text-on-surface-variant">
              Registro cronológico separado por cada abono confirmado, pago completo de consulta, saldo liquidado y compra pagada.
            </p>
          </div>
          <span className="mono text-xs bg-surface-container-low px-3 py-1 rounded-full font-bold text-on-surface">
            {filteredMovements.length} Movimientos Listados
          </span>
        </div>

        {filteredMovements.length === 0 ? (
          <div className="p-10 text-center text-xs text-on-surface-variant">
            No hay movimientos registrados para este período y filtro.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-container-low text-on-surface-variant mono text-[10px] uppercase">
                  <th className="py-3.5 px-4">Fecha & Hora</th>
                  <th className="py-3.5 px-4">Tipo de Movimiento</th>
                  <th className="py-3.5 px-4">Paciente / Proveedor</th>
                  <th className="py-3.5 px-4">Concepto & Ref.</th>
                  <th className="py-3.5 px-4">Canal / Medio</th>
                  <th className="py-3.5 px-4 text-right">Entrada (+)</th>
                  <th className="py-3.5 px-4 text-right">Salida (-)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/15">
                {filteredMovements.map((m) => {
                  const badge = MOVEMENT_BADGES[m.movementType];
                  const dt = new Date(m.occurredAt);
                  return (
                    <tr key={m.id} className="hover:bg-surface-container-low/40">
                      <td className="py-3.5 px-4 mono whitespace-nowrap">
                        <div className="font-bold text-on-surface">
                          {dt.toLocaleDateString('es-DO', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </div>
                        <div className="text-[10px] text-on-surface-variant">
                          {dt.toLocaleTimeString('es-DO', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-[10px] font-bold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        {m.patientId ? (
                          <button
                            type="button"
                            onClick={() => onOpenPatientRecord(m.patientId!)}
                            className="font-bold text-on-surface hover:text-primary hover:underline text-left"
                          >
                            {m.counterpartyName}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={onNavigateToPurchases}
                            className="font-bold text-on-surface hover:text-primary hover:underline text-left"
                          >
                            {m.counterpartyName}
                          </button>
                        )}
                      </td>

                      <td className="py-3.5 px-4 max-w-md">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="mono text-[10px] font-bold bg-surface-container px-2 py-0.5 rounded text-primary">
                            {m.referenceCode}
                          </span>
                          <span className="font-medium text-on-surface">{m.concept}</span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-on-surface-variant">
                        {m.paymentChannel}
                      </td>

                      <td className="py-3.5 px-4 text-right mono font-bold whitespace-nowrap">
                        {m.direction === 'IN' ? (
                          <span className="text-emerald-700">
                            + RD$ {m.amountDop.toLocaleString()}
                          </span>
                        ) : (
                          <span className="text-on-surface-variant/40">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right mono font-bold whitespace-nowrap">
                        {m.direction === 'OUT' ? (
                          <div>
                            <div className="text-rose-700">
                              - RD$ {m.amountDop.toLocaleString()}
                            </div>
                            {m.originalCurrency === 'USD' && (
                              <div className="text-[10px] text-on-surface-variant font-normal">
                                (US$ {m.originalAmount.toLocaleString()})
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-on-surface-variant/40">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-surface-container-low/80 border-t-2 border-outline-variant/30 font-bold text-xs">
                  <td colSpan={5} className="py-3.5 px-4 text-right uppercase mono text-[11px]">
                    Totales del Filtro ({filteredMovements.length} movimientos) · Neto:{' '}
                    <span
                      className={
                        visibleNetTotal >= 0 ? 'text-emerald-800' : 'text-rose-700'
                      }
                    >
                      RD$ {visibleNetTotal.toLocaleString()}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right mono text-emerald-800">
                    + RD$ {visibleInTotal.toLocaleString()}
                  </td>
                  <td className="py-3.5 px-4 text-right mono text-rose-700">
                    - RD$ {visibleOutTotal.toLocaleString()}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
