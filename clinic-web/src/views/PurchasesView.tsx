import React, { useState, useCallback } from 'react';
import {
  api,
  MedicalSupplyDto,
  SupplierPurchaseDto,
  InvoiceOcrResult,
  InvoiceOcrLine,
} from '../api';

interface Props {
  supplies: MedicalSupplyDto[];
  purchases: SupplierPurchaseDto[];
  onRefresh: () => Promise<void>;
  onOpenNewSupplyModal: (onCreated?: (s: MedicalSupplyDto) => void) => void;
}

interface LineDraft {
  medicalSupplyId: string;
  lotNumber: string;
  expiryDate: string;
  quantity: number;
  unitCost: number;
}

export const PurchasesView: React.FC<Props> = ({
  supplies,
  purchases,
  onRefresh,
  onOpenNewSupplyModal,
}) => {
  // Modal de Crear / Editar Compra y Modal de Solo Lectura para compras pagadas
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState<SupplierPurchaseDto | null>(null);
  const [reviewingPurchase, setReviewingPurchase] = useState<SupplierPurchaseDto | null>(null);

  // Filtros de la tabla principal
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Pending' | 'Paid'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Campos del formulario de Crear / Editar Compra dentro del Modal
  const [supplierName, setSupplierName] = useState('Allergan Aesthetics (Distribuidor RD)');
  const [invoiceNumber, setInvoiceNumber] = useState('B0100004522');
  const [purchaseDate, setPurchaseDate] = useState('2026-11-24');
  const [paymentTerm, setPaymentTerm] = useState<'Cash' | 'Credit30Days'>('Credit30Days');
  const [dueDate, setDueDate] = useState('2026-12-24');
  const [currency, setCurrency] = useState('USD');
  const [applyItbis, setApplyItbis] = useState(true);
  const [invoicePhotoUrl, setInvoicePhotoUrl] = useState('factura_allergan_B0100004522.jpg');
  const [lines, setLines] = useState<LineDraft[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // OCR state
  const [ocrProcessing, setOcrProcessing] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrResult, setOcrResult] = useState<InvoiceOcrResult | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 5000);
  };

  // OCR handler: upload invoice image and auto-fill form
  const handleInvoiceOcr = useCallback(async (file: File) => {
    setOcrProcessing(true);
    setOcrError(null);
    setOcrResult(null);
    try {
      const result = await api.processInvoiceOcr(file);
      setOcrResult(result);
      
      // Auto-fill form fields from OCR result
      if (result.supplierName) setSupplierName(result.supplierName);
      if (result.invoiceNumber) setInvoiceNumber(result.invoiceNumber);
      if (result.purchaseDate) setPurchaseDate(result.purchaseDate);
      if (result.currency) setCurrency(result.currency);
      
      // If OCR detected lines, populate the product lines
      if (result.lines && result.lines.length > 0) {
        const newLines: LineDraft[] = result.lines.map((ocrLine) => {
          // Try to match the supply name to existing supplies
          const matchedSupply = supplies.find(
            (s) => s.name.toLowerCase().includes(ocrLine.supplyName?.toLowerCase() ?? '') ||
                   ocrLine.supplyName?.toLowerCase().includes(s.name.toLowerCase())
          );
          
          return {
            medicalSupplyId: matchedSupply?.id ?? supplies[0]?.id ?? '',
            lotNumber: ocrLine.lotNumber ?? `#LOTE-${Date.now().toString(36).toUpperCase()}`,
            expiryDate: ocrLine.expiryDate ?? new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0],
            quantity: ocrLine.quantity ?? 1,
            unitCost: ocrLine.unitCost ?? matchedSupply?.unitCostUsd ?? 0,
          };
        });
        
        // Merge with existing lines (add new ones, don't duplicate by supplyId)
        setLines((prev) => {
          const existingIds = new Set(prev.map((l) => l.medicalSupplyId));
          const uniqueNew = newLines.filter((l) => !existingIds.has(l.medicalSupplyId) && l.medicalSupplyId);
          return [...prev, ...uniqueNew];
        });
      }
      
      notify('✅ Factura procesada: datos extraídos y formulario auto-completado');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al procesar la factura';
      setOcrError(msg);
      notify(`❌ ${msg}`);
    } finally {
      setOcrProcessing(false);
    }
  }, [supplies, notify]);

  // Clear OCR result
  const clearOcrResult = () => {
    setOcrResult(null);
    setOcrError(null);
  };

  // Abrir Modal para CREAR nueva compra
  const openCreateModal = () => {
    setEditingPurchase(null);
    setSupplierName('Allergan Aesthetics (Distribuidor RD)');
    setInvoiceNumber(`B010000${4522 + purchases.length}`);
    setPurchaseDate('2026-11-24');
    setPaymentTerm('Credit30Days');
    setDueDate('2026-12-24');
    setCurrency('USD');
    setApplyItbis(true);
    setInvoicePhotoUrl(`factura_allergan_B010000${4522 + purchases.length}.jpg`);

    const voluma = supplies.find((s) => s.code === 'JV') ?? supplies[0];
    const botox = supplies.find((s) => s.code === 'BX') ?? supplies[1];
    const initial: LineDraft[] = [];
    if (voluma) {
      initial.push({
        medicalSupplyId: voluma.id,
        lotNumber: '#JV-9120',
        expiryDate: '2028-03-31',
        quantity: 6,
        unitCost: voluma.unitCostUsd,
      });
    }
    if (botox) {
      initial.push({
        medicalSupplyId: botox.id,
        lotNumber: '#BTX-5107',
        expiryDate: '2028-01-31',
        quantity: 4,
        unitCost: botox.unitCostUsd,
      });
    }
    setLines(initial);
    setShowPurchaseModal(true);
  };

  // Abrir Modal para EDITAR una compra existente (solo si está Pendiente)
  const openEditModal = (p: SupplierPurchaseDto) => {
    if (p.paymentStatus === 'Paid') {
      setReviewingPurchase(p);
      return;
    }
    setEditingPurchase(p);
    setSupplierName(p.supplierName);
    setInvoiceNumber(p.invoiceNumber);
    setPurchaseDate(p.purchaseDate);
    setPaymentTerm(p.paymentTerm);
    setDueDate(p.dueDate ?? '2026-12-24');
    setCurrency(p.currency);
    setApplyItbis(p.taxItbis > 0);
    setInvoicePhotoUrl(p.invoicePhotoUrl ?? '');
    setLines(
      p.items.map((item) => ({
        medicalSupplyId: item.medicalSupplyId,
        lotNumber: item.lotNumber,
        expiryDate: item.expiryDate,
        quantity: item.quantity,
        unitCost: item.unitCost,
      }))
    );
    setShowPurchaseModal(true);
  };

  const subtotal = lines.reduce((sum, l) => sum + l.quantity * l.unitCost, 0);
  const itbis = applyItbis ? Math.round(subtotal * 0.18 * 100) / 100 : 0;
  const total = subtotal + itbis;
  const equivalentDop = Math.round(total * 60);

  const handleAddLine = () => {
    const first = supplies[0];
    if (!first) return;
    setLines((prev) => [
      ...prev,
      {
        medicalSupplyId: first.id,
        lotNumber: '#LOTE-2027',
        expiryDate: '2028-06-30',
        quantity: 2,
        unitCost: first.unitCostUsd,
      },
    ]);
  };

  const handleRemoveLine = (idx: number) => {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSavePurchase = async () => {
    if (lines.length === 0) return;
    if (editingPurchase?.paymentStatus === 'Paid') return;
    setSubmitting(true);
    try {
      const payload = {
        supplierName,
        invoiceNumber,
        purchaseDate,
        paymentTerm,
        dueDate: paymentTerm === 'Credit30Days' ? dueDate : null,
        currency,
        applyItbis,
        invoicePhotoUrl,
        items: lines,
      };

      if (editingPurchase) {
        await api.updatePurchase(editingPurchase.id, payload);
        await onRefresh();
        setShowPurchaseModal(false);
        notify(`Compra NCF ${invoiceNumber} actualizada y stock del refrigerador recalculado.`);
      } else {
        await api.registerPurchase(payload);
        await onRefresh();
        setShowPurchaseModal(false);
        notify(
          paymentTerm === 'Cash'
            ? `Compra al contado NCF ${invoiceNumber} registrada y stock actualizado.`
            : `Compra a crédito (30 días) NCF ${invoiceNumber} registrada y agendada en cuentas por pagar.`
        );
      }
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkPaid = async (purchaseId: string) => {
    await api.markPurchasePaid(purchaseId);
    await onRefresh();
    notify('Factura marcada como pagada.');
  };

  // KPIs de la Tabla Principal
  const totalPurchasesUsd = purchases.reduce((s, p) => s + p.total, 0);
  const paidPurchases = purchases.filter((p) => p.paymentStatus === 'Paid');
  const pendingPurchases = purchases.filter((p) => p.paymentStatus === 'Pending');
  const totalUnitsEntered = purchases.reduce(
    (s, p) => s + p.items.reduce((acc, i) => acc + i.quantity, 0),
    0
  );

  const filteredPurchases = purchases.filter((p) => {
    if (statusFilter !== 'ALL' && p.paymentStatus !== statusFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      p.supplierName.toLowerCase().includes(q) ||
      p.invoiceNumber.toLowerCase().includes(q) ||
      p.items.some(
        (i) => i.supplyName.toLowerCase().includes(q) || i.lotNumber.toLowerCase().includes(q)
      )
    );
  });

  return (
    <div className="flex flex-col gap-6">
      {toast && (
        <div className="bg-primary-container text-white px-4 py-3 rounded-xl shadow-md flex items-center justify-between text-xs font-medium">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-base">check_circle</span>
            <span>{toast}</span>
          </div>
          <button onClick={() => setToast(null)} className="text-white/80 hover:text-white">
            ✕
          </button>
        </div>
      )}

      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-primary text-xs font-bold uppercase tracking-wider mb-1">
            <span className="material-symbols-outlined text-sm">local_shipping</span>
            <span>AuraSculpt Clinical Suite · Abastecimiento & Cuentas por Pagar</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            Compras & Facturas de Proveedores
          </h1>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Registro de facturas al contado o a crédito (30 días), trazabilidad de lotes ingresados y consulta de compras pagadas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenNewSupplyModal()}
            className="inline-flex items-center gap-1.5 bg-white border border-outline-variant/40 hover:bg-surface-container-low px-3.5 py-2 rounded-full text-xs font-semibold shadow-2xs"
          >
            <span className="material-symbols-outlined text-base text-primary">add_circle</span>
            <span>+ Nuevo Insumo</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 bg-primary-container hover:bg-primary text-white px-4 py-2 rounded-full text-xs font-bold shadow-sm transition-all"
          >
            <span className="material-symbols-outlined text-base">add</span>
            <span>+ Registrar Nueva Compra</span>
          </button>
        </div>
      </div>

      {/* 4 KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-outline-variant/20 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>Total Compras</span>
            <span className="material-symbols-outlined text-base text-primary">receipt_long</span>
          </div>
          <div className="mt-1">
            <div className="text-2xl font-bold mono">
              US$ {totalPurchasesUsd.toLocaleString()}
            </div>
            <div className="text-[11px] text-on-surface-variant mt-0.5">
              {purchases.length} facturas registradas
            </div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-outline-variant/20 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>Facturas Pagadas</span>
            <span className="material-symbols-outlined text-base text-emerald-600">
              check_circle
            </span>
          </div>
          <div className="mt-1">
            <div className="text-2xl font-bold text-emerald-700 mono">
              US$ {paidPurchases.reduce((s, p) => s + p.total, 0).toLocaleString()}
            </div>
            <div className="text-[11px] text-emerald-700 font-medium mt-0.5">
              {paidPurchases.length} facturas al día
            </div>
          </div>
        </div>

        <div className="bg-amber-50/70 p-4 rounded-2xl border border-amber-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-amber-900 font-semibold">
            <span>Por Pagar (Crédito 30d)</span>
            <span className="material-symbols-outlined text-base text-amber-700">
              event_upcoming
            </span>
          </div>
          <div className="mt-1">
            <div className="text-2xl font-black text-amber-900 mono">
              US$ {pendingPurchases.reduce((s, p) => s + p.total, 0).toLocaleString()}
            </div>
            <div className="text-[11px] text-amber-800 font-medium mt-0.5">
              {pendingPurchases.length} facturas pendientes
            </div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-outline-variant/20 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>Unidades Ingresadas</span>
            <span className="material-symbols-outlined text-base text-primary">kitchen</span>
          </div>
          <div className="mt-1">
            <div className="text-2xl font-bold text-on-surface mono">
              {totalUnitsEntered} Viales
            </div>
            <div className="text-[11px] text-on-surface-variant mt-0.5">
              Trazabilidad lote por lote
            </div>
          </div>
        </div>
      </div>

      {/* BARRA DE BÚSQUEDA Y FILTROS */}
      <div className="bg-white p-3.5 rounded-2xl border border-outline-variant/20 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="relative flex-1 max-w-md">
          <span className="material-symbols-outlined text-base text-on-surface-variant absolute left-3 top-2">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por proveedor, No. de factura/NCF, insumo o lote..."
            className="w-full pl-9 pr-3 py-1.5 rounded-full bg-surface-container-low border border-outline-variant/30 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 bg-surface-container-low p-1 rounded-full">
          {(
            [
              ['ALL', `Todas (${purchases.length})`],
              ['Pending', `A Crédito Pendientes (${pendingPurchases.length})`],
              ['Paid', `Pagadas (${paidPurchases.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1 rounded-full font-medium transition-all ${
                statusFilter === key
                  ? 'bg-primary-container text-white shadow-2xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TABLA DE COMPRAS */}
      <div className="bg-white rounded-2xl border border-outline-variant/20 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low text-on-surface-variant mono text-[10px] uppercase tracking-wider">
                <th className="py-3.5 px-4">Factura / NCF</th>
                <th className="py-3.5 px-4">Proveedor</th>
                <th className="py-3.5 px-4">Fecha Compra</th>
                <th className="py-3.5 px-4">Condición & Límite</th>
                <th className="py-3.5 px-4">Productos & Lotes Recibidos</th>
                <th className="py-3.5 px-4 text-right">Total Factura</th>
                <th className="py-3.5 px-4">Estado</th>
                <th className="py-3.5 px-4 text-right">Gestión</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/15">
              {filteredPurchases.map((p) => (
                <tr key={p.id} className="hover:bg-surface-container-low/40 transition-colors">
                  <td className="py-3.5 px-4">
                    <span className="mono font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
                      {p.invoiceNumber}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-on-surface">{p.supplierName}</div>
                    {p.invoicePhotoUrl && (
                      <div className="mono text-[10px] text-on-surface-variant flex items-center gap-1 mt-0.5">
                        <span className="material-symbols-outlined text-xs text-primary">
                          photo_camera
                        </span>
                        <span>{p.invoicePhotoUrl}</span>
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4 mono">{p.purchaseDate}</td>
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-on-surface">
                      {p.paymentTerm === 'Cash' ? 'Contado' : 'A crédito (30 días)'}
                    </div>
                    {p.dueDate ? (
                      <div className="mono text-[10px] text-amber-800">Límite: {p.dueDate}</div>
                    ) : (
                      <div className="text-[10px] text-on-surface-variant">Sin vencimiento</div>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex flex-wrap gap-1 max-w-xs">
                      {p.items.map((item) => (
                        <span
                          key={item.id}
                          className="px-2 py-0.5 rounded bg-surface-container-low border border-outline-variant/30 text-[10px] mono"
                        >
                          <b>{item.quantity}x</b> {item.supplyName.split(' ')[0]} ({item.lotNumber})
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="mono font-bold text-sm text-on-surface">
                      {p.currency} {p.total.toLocaleString()}
                    </div>
                    <div className="mono text-[10px] text-on-surface-variant">
                      ≈ RD$ {p.equivalentTotalDop.toLocaleString()}
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        p.paymentStatus === 'Paid'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          p.paymentStatus === 'Paid' ? 'bg-emerald-600' : 'bg-amber-600'
                        }`}
                      ></span>
                      {p.paymentStatus === 'Paid' ? 'PAGADA' : 'PENDIENTE'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {p.paymentStatus === 'Paid' ? (
                        <button
                          type="button"
                          onClick={() => setReviewingPurchase(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-outline-variant/50 hover:border-primary text-primary font-semibold transition-all"
                        >
                          <span className="material-symbols-outlined text-sm">visibility</span>
                          <span>Revisar</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-outline-variant/50 hover:border-primary text-primary font-semibold transition-all"
                          >
                            <span className="material-symbols-outlined text-sm">edit</span>
                            <span>Editar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMarkPaid(p.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary-container hover:bg-primary text-white font-semibold shadow-2xs"
                          >
                            <span className="material-symbols-outlined text-sm">check</span>
                            <span>Pagar</span>
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ================================================================= */}
      {/* MODAL STITCH PARA CREAR / EDITAR COMPRA A PROVEEDOR               */}
      {/* ================================================================= */}
      {showPurchaseModal && (
        <div className="fixed inset-0 bg-black/45 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-surface rounded-2xl max-w-5xl w-full p-6 shadow-2xl border border-outline-variant/30 max-h-[92vh] overflow-y-auto flex flex-col gap-5">
            {/* MODAL HEADER */}
            <div className="flex items-start justify-between border-b border-outline-variant/20 pb-3">
              <div>
                <div className="flex items-center gap-2 text-primary text-xs font-bold uppercase tracking-wider mb-0.5">
                  <span className="material-symbols-outlined text-sm">inventory</span>
                  <span>
                    {editingPurchase
                      ? `Edición de Factura · NCF ${editingPurchase.invoiceNumber}`
                      : 'Entrada de Mercancía · Nueva Compra a Proveedor'}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-on-surface">
                  {editingPurchase
                    ? `Editar Compra (${editingPurchase.invoiceNumber})`
                    : 'Registrar Compra a Proveedor'}
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Al guardar, el stock del refrigerador se actualiza automáticamente y la factura queda archivada.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPurchaseModal(false)}
                className="w-8 h-8 rounded-full bg-white border border-outline-variant/40 flex items-center justify-center text-sm font-bold hover:bg-surface-container-low"
              >
                ✕
              </button>
            </div>

            {/* MODAL BODY: 12-COL GRID */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* LEFT 8 COLS */}
              <div className="lg:col-span-8 flex flex-col gap-4">
                {/* STEP 1 */}
                <div className="bg-white rounded-2xl border border-outline-variant/20 shadow-xs p-4">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="w-6 h-6 rounded-full bg-primary-container text-white text-xs font-bold flex items-center justify-center">
                      1
                    </span>
                    <h3 className="text-sm font-bold">Datos de la Factura</h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                    <div className="sm:col-span-2">
                      <label className="text-on-surface-variant font-medium">Proveedor</label>
                      <select
                        value={supplierName}
                        onChange={(e) => setSupplierName(e.target.value)}
                        className="mt-1 w-full border border-outline-variant/50 rounded-lg px-3 py-2 bg-surface-container-low/50 font-semibold"
                      >
                        <option value="Allergan Aesthetics (Distribuidor RD)">
                          Allergan Aesthetics (Distribuidor RD)
                        </option>
                        <option value="Merz Aesthetics RD">Merz Aesthetics RD</option>
                        <option value="Galderma Dominicana">Galderma Dominicana</option>
                        <option value="SoftFil Medical">SoftFil Medical</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-on-surface-variant font-medium">
                        No. de Factura / NCF
                      </label>
                      <input
                        type="text"
                        value={invoiceNumber}
                        onChange={(e) => setInvoiceNumber(e.target.value)}
                        className="mt-1 w-full border border-outline-variant/50 rounded-lg px-3 py-2 mono bg-surface-container-low/50"
                      />
                    </div>

                    <div>
                      <label className="text-on-surface-variant font-medium">Fecha de Compra</label>
                      <input
                        type="date"
                        value={purchaseDate}
                        onChange={(e) => setPurchaseDate(e.target.value)}
                        className="mt-1 w-full border border-outline-variant/50 rounded-lg px-3 py-2 mono bg-surface-container-low/50"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="text-on-surface-variant font-medium">
                        Condición de Pago
                      </label>
                      <div className="mt-1 flex gap-2">
                        <button
                          type="button"
                          onClick={() => setPaymentTerm('Cash')}
                          className={`flex-1 text-center rounded-lg py-2 font-semibold transition-all ${
                            paymentTerm === 'Cash'
                              ? 'bg-primary-container text-white shadow-xs'
                              : 'border border-outline-variant/50 text-on-surface-variant hover:bg-surface-container-low'
                          }`}
                        >
                          Contado
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaymentTerm('Credit30Days')}
                          className={`flex-1 text-center rounded-lg py-2 font-semibold transition-all ${
                            paymentTerm === 'Credit30Days'
                              ? 'bg-primary-container text-white shadow-xs'
                              : 'border border-outline-variant/50 text-on-surface-variant hover:bg-surface-container-low'
                          }`}
                        >
                          A crédito (30 días)
                        </button>
                      </div>
                    </div>

                    {paymentTerm === 'Credit30Days' ? (
                      <div>
                        <label className="text-on-surface-variant font-medium">
                          Fecha límite de pago
                        </label>
                        <input
                          type="date"
                          value={dueDate}
                          onChange={(e) => setDueDate(e.target.value)}
                          className="mt-1 w-full border border-amber-300 bg-amber-50 rounded-lg px-3 py-2 mono text-amber-900 font-semibold"
                        />
                      </div>
                    ) : (
                      <div className="flex items-end">
                        <div className="w-full border border-emerald-200 bg-emerald-50 text-emerald-800 rounded-lg px-3 py-2 font-medium flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-sm">verified</span>
                          <span>Pagada al recibir</span>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="text-on-surface-variant font-medium">Moneda & ITBIS</label>
                      <div className="mt-1 flex items-center gap-2">
                        <select
                          value={currency}
                          onChange={(e) => setCurrency(e.target.value)}
                          className="border border-outline-variant/50 rounded-lg px-2.5 py-2 bg-surface-container-low/50 font-semibold"
                        >
                          <option value="USD">US$</option>
                          <option value="DOP">RD$</option>
                        </select>
                        <label className="flex items-center gap-1 cursor-pointer text-[11px]">
                          <input
                            type="checkbox"
                            checked={applyItbis}
                            onChange={(e) => setApplyItbis(e.target.checked)}
                          />
                          <span>+18% ITBIS</span>
                        </label>
                      </div>
                    </div>
                  </div>
                </div>

                {/* STEP 2 */}
                <div className="bg-white rounded-2xl border border-outline-variant/20 shadow-xs p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-primary-container text-white text-xs font-bold flex items-center justify-center">
                        2
                      </span>
                      <h3 className="text-sm font-bold">Productos Recibidos (Lote por Lote)</h3>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddLine}
                      className="text-xs text-primary font-bold flex items-center gap-1 hover:underline"
                    >
                      <span className="material-symbols-outlined text-base">add</span>
                      <span>Agregar línea</span>
                    </button>
                  </div>

                  <div className="mono grid grid-cols-12 gap-2 text-[10px] uppercase text-on-surface-variant px-2 pb-2 border-b border-outline-variant/20">
                    <div className="col-span-4">Insumo</div>
                    <div className="col-span-2">Lote</div>
                    <div className="col-span-2">Caducidad</div>
                    <div className="col-span-1 text-right">Cant.</div>
                    <div className="col-span-1 text-right">Costo</div>
                    <div className="col-span-2 text-right">Subtotal</div>
                  </div>

                  <div className="divide-y divide-outline-variant/10 text-xs">
                    {lines.map((line, idx) => {
                      const supply = supplies.find((s) => s.id === line.medicalSupplyId);
                      return (
                        <div key={idx} className="grid grid-cols-12 gap-2 items-center px-2 py-2">
                          <div className="col-span-4 flex items-center gap-2">
                            <span className="w-6 h-6 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[10px] flex items-center justify-center shrink-0">
                              {supply?.code ?? 'IN'}
                            </span>
                            <select
                              value={line.medicalSupplyId}
                              onChange={(e) => {
                                const s = supplies.find((x) => x.id === e.target.value);
                                setLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx
                                      ? {
                                          ...l,
                                          medicalSupplyId: e.target.value,
                                          unitCost: s?.unitCostUsd ?? l.unitCost,
                                        }
                                      : l
                                  )
                                );
                              }}
                              className="w-full font-semibold bg-transparent border border-outline-variant/30 rounded px-1.5 py-1"
                            >
                              {supplies.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="col-span-2">
                            <input
                              type="text"
                              value={line.lotNumber}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx ? { ...l, lotNumber: e.target.value } : l
                                  )
                                )
                              }
                              className="w-full mono border border-outline-variant/30 rounded px-1.5 py-1"
                            />
                          </div>
                          <div className="col-span-2">
                            <input
                              type="date"
                              value={line.expiryDate}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx ? { ...l, expiryDate: e.target.value } : l
                                  )
                                )
                              }
                              className="w-full mono border border-outline-variant/30 rounded px-1 py-1 text-[11px]"
                            />
                          </div>
                          <div className="col-span-1">
                            <input
                              type="number"
                              min={1}
                              value={line.quantity}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx ? { ...l, quantity: Number(e.target.value) } : l
                                  )
                                )
                              }
                              className="w-full text-right mono font-bold border border-outline-variant/30 rounded px-1 py-1"
                            />
                          </div>
                          <div className="col-span-1">
                            <input
                              type="number"
                              min={1}
                              value={line.unitCost}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx ? { ...l, unitCost: Number(e.target.value) } : l
                                  )
                                )
                              }
                              className="w-full text-right mono border border-outline-variant/30 rounded px-1 py-1"
                            />
                          </div>
                          <div className="col-span-2 flex items-center justify-end gap-1.5">
                            <span className="mono font-bold">
                              US$ {(line.quantity * line.unitCost).toLocaleString()}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveLine(idx)}
                              className="text-on-surface-variant hover:text-error"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div
                    onClick={() =>
                      onOpenNewSupplyModal((created) => {
                        setLines((prev) => [
                          ...prev,
                          {
                            medicalSupplyId: created.id,
                            lotNumber: created.currentLotNumber ?? '#LOTE-01',
                            expiryDate: created.currentLotExpiry ?? '2028-06-30',
                            quantity: 4,
                            unitCost: created.unitCostUsd,
                          },
                        ]);
                      })
                    }
                    className="mt-3 border-2 border-dashed border-outline-variant/50 hover:border-primary rounded-xl py-2 text-center text-xs text-on-surface-variant flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span className="material-symbols-outlined text-base">add_circle</span>
                    <span>¿No encuentras el producto en el catálogo?</span>
                    <span className="text-primary font-bold">+ Crear nuevo insumo</span>
                  </div>
                </div>

                {/* STEP 3 */}
                <div className="bg-white rounded-2xl border border-outline-variant/20 shadow-xs p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="w-6 h-6 rounded-full bg-primary-container text-white text-xs font-bold flex items-center justify-center">
                      3
                    </span>
                    <h3 className="text-sm font-bold">Respaldo de la Factura</h3>
                  </div>
                  
                  {/* File upload with drag & drop + OCR */}
                  <div className="space-y-3">
                    <div
                      className={`border-2 border-dashed rounded-xl p-4 transition-colors ${
                        ocrProcessing
                          ? 'border-primary bg-primary/5 animate-pulse'
                          : 'border-primary/40 bg-emerald-50/40 hover:border-primary hover:bg-primary/5'
                      }`}
                      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                      onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); }}
                      onDrop={(e) => {
                        e.preventDefault(); e.stopPropagation();
                        const file = e.dataTransfer.files[0];
                        if (file) handleInvoiceOcr(file);
                      }}
                      onClick={(e) => {
                        if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('drop-zone')) {
                          const input = document.createElement('input');
                          input.type = 'file';
                          input.accept = 'image/jpeg,image/png,image/webp,application/pdf';
                          input.onchange = () => input.files?.[0] && handleInvoiceOcr(input.files[0]);
                          input.click();
                        }
                      }}
                    >
                      <div className="flex items-center gap-3 text-center w-full">
                        <span className="material-symbols-outlined text-2xl text-primary shrink-0">
                          {ocrProcessing ? 'hourglass_empty' : 'photo_camera'}
                        </span>
                        <div className="flex-1 text-xs">
                          {ocrProcessing ? (
                            <div className="flex flex-col items-center gap-1">
                              <div className="font-bold">Procesando factura con OCR...</div>
                              <div className="text-on-surface-variant">Extrayendo proveedor, NCF, productos, totales</div>
                            </div>
                          ) : (
                            <>
                              <div className="font-bold">Sube una foto/archivo de la factura (JPG, PNG, PDF)</div>
                              <div className="text-on-surface-variant">
                                Arrastra aquí o haz clic para seleccionar · Auto-llena proveedor, NCF, fecha, productos y totales
                              </div>
                            </>
                          )}
                        </div>
                        {ocrResult && (
                          <button
                            type="button"
                            onClick={clearOcrResult}
                            className="shrink-0 text-on-surface-variant hover:text-error text-xs font-semibold px-2 py-1"
                            title="Limpiar resultado OCR"
                          >
                            ✕ Limpiar
                          </button>
                        )}
                      </div>
                    </div>

                    {/* OCR Result Preview */}
                    {ocrResult && (
                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 animate-slide-in">
                        <div className="flex items-center justify-between mb-2">
                          <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                            <span className="material-symbols-outlined text-sm">smart_toy</span>
                            Datos extraídos por OCR (mock)
                          </span>
                          <span className="text-[10px] text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded-full">
                            Revisa y corrige si es necesario
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                          <div>
                            <div className="text-emerald-700 font-medium">Proveedor</div>
                            <div className="mono text-on-surface truncate">{ocrResult.supplierName || '—'}</div>
                          </div>
                          <div>
                            <div className="text-emerald-700 font-medium">NCF / Factura</div>
                            <div className="mono text-on-surface">{ocrResult.invoiceNumber || '—'}</div>
                          </div>
                          <div>
                            <div className="text-emerald-700 font-medium">Fecha</div>
                            <div className="mono text-on-surface">{ocrResult.purchaseDate || '—'}</div>
                          </div>
                          <div>
                            <div className="text-emerald-700 font-medium">Moneda</div>
                            <div className="mono text-on-surface">{ocrResult.currency || 'USD'}</div>
                          </div>
                          {ocrResult.subtotal !== undefined && (
                            <div className="sm:col-span-2">
                              <div className="text-emerald-700 font-medium">Subtotal / ITBIS / Total</div>
                              <div className="mono text-on-surface">
                                US$ {ocrResult.subtotal?.toLocaleString()} + {ocrResult.taxItbis?.toLocaleString()} = {ocrResult.total?.toLocaleString()}
                              </div>
                            </div>
                          )}
                          {ocrResult.lines.length > 0 && (
                            <div className="sm:col-span-4">
                              <div className="text-emerald-700 font-medium">Productos detectados ({ocrResult.lines.length})</div>
                              <div className="flex flex-wrap gap-1.5 mt-1">
                                {ocrResult.lines.slice(0, 6).map((line, i) => (
                                  <span key={i} className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded text-[10px] border border-emerald-200">
                                    {line.supplyName ?? 'Insumo'} × {line.quantity} @ {line.unitCost}
                                  </span>
                                ))}
                                {ocrResult.lines.length > 6 && (
                                  <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded text-[10px]">
                                    +{ocrResult.lines.length - 6} más
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Error display */}
                    {ocrError && (
                      <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-800 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-sm">error</span>
                          {ocrError}
                        </span>
                        <button onClick={clearOcrResult} className="text-rose-600 hover:text-rose-800 font-bold">✕</button>
                      </div>
                    )}

                    {/* Traditional URL input (fallback) */}
                    <div className="border border-outline-variant/30 rounded-xl p-3">
                      <div className="font-bold text-xs text-on-surface-variant mb-1">O ingresa URL manual del respaldo</div>
                      <input
                        type="text"
                        value={invoicePhotoUrl}
                        onChange={(e) => setInvoicePhotoUrl(e.target.value)}
                        placeholder="https://.../factura.jpg o ruta local"
                        className="mono text-on-surface-variant bg-transparent border-b border-outline-variant/40 w-full"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT 4 COLS */}
              <div className="lg:col-span-4 flex flex-col gap-4">
                <div className="bg-white rounded-2xl border border-outline-variant/20 shadow-xs p-4">
                  <h3 className="text-sm font-bold mb-3">Resumen de la Compra</h3>
                  <div className="text-xs flex flex-col gap-2">
                    <div className="flex justify-between">
                      <span className="text-on-surface-variant">
                        Subtotal ({lines.length} productos)
                      </span>
                      <span className="mono">US$ {subtotal.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-on-surface-variant">ITBIS (18%)</span>
                      <span className="mono">US$ {itbis.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between border-t border-outline-variant/20 pt-2 text-base font-black">
                      <span>Total Factura</span>
                      <span className="mono text-primary">US$ {total.toLocaleString()}</span>
                    </div>
                    <div className="mono text-[10px] text-on-surface-variant text-right">
                      ≈ RD$ {equivalentDop.toLocaleString()}
                    </div>
                  </div>

                  {paymentTerm === 'Credit30Days' && (
                    <div className="mt-3 bg-amber-50 border border-amber-200 rounded-xl p-3 flex gap-2 text-xs">
                      <span className="material-symbols-outlined text-amber-700 text-base">
                        event_upcoming
                      </span>
                      <div>
                        <div className="font-bold text-amber-900">Pago pendiente a proveedor</div>
                        <div className="text-amber-800 text-[11px]">
                          US$ {total.toLocaleString()} · pagar antes del {dueDate}.
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="bg-white rounded-2xl border border-outline-variant/20 shadow-xs p-4">
                  <h3 className="text-sm font-bold mb-2 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-base text-primary">
                      sync_alt
                    </span>
                    <span>Impacto en el Refrigerador</span>
                  </h3>
                  <div className="text-xs divide-y divide-outline-variant/10">
                    {lines.map((line, i) => {
                      const supply = supplies.find((s) => s.id === line.medicalSupplyId);
                      if (!supply) return null;
                      const oldQtyInPurchase = editingPurchase
                        ? editingPurchase.items
                            .filter((x) => x.medicalSupplyId === supply.id)
                            .reduce((acc, x) => acc + x.quantity, 0)
                        : 0;
                      const baseStock = Math.max(0, supply.stockQuantity - oldQtyInPurchase);
                      const nextStock = baseStock + Number(line.quantity);
                      const wasCritical = supply.stockStatus === 'STOCK_CRITICO';
                      return (
                        <div
                          key={i}
                          className={`py-2 flex items-center justify-between ${
                            wasCritical ? 'bg-rose-50/60 -mx-2 px-2 rounded' : ''
                          }`}
                        >
                          <span className="truncate pr-2">{supply.name}</span>
                          <span className="mono shrink-0">
                            <span>{baseStock}</span> →{' '}
                            <b className="text-emerald-700">{nextStock}</b>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-2 mt-auto">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSavePurchase}
                    className="w-full bg-primary-container hover:bg-primary text-white py-3 rounded-xl text-xs font-bold shadow-md flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-base">inventory</span>
                    <span>
                      {submitting
                        ? 'Guardando...'
                        : editingPurchase
                        ? 'Guardar Cambios en Compra'
                        : 'Guardar Compra y Actualizar Stock'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPurchaseModal(false)}
                    className="w-full bg-white border border-outline-variant/40 hover:bg-surface-container-low py-2.5 rounded-xl text-xs font-semibold"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL DE SOLO LECTURA PARA REVISAR COMPRAS PAGADAS                 */}
      {/* ================================================================= */}
      {reviewingPurchase && (
        <div className="fixed inset-0 bg-black/45 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-outline-variant/30 max-h-[90vh] overflow-y-auto flex flex-col gap-5 text-xs">
            <div className="flex items-start justify-between border-b border-outline-variant/20 pb-3">
              <div>
                <div className="flex items-center gap-2 text-emerald-700 text-[11px] font-bold uppercase tracking-wider mb-1">
                  <span className="material-symbols-outlined text-sm">lock</span>
                  <span>Factura Pagada · Solo Lectura</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold text-on-surface">
                    Revisión de Compra ({reviewingPurchase.invoiceNumber})
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                    Pagada — No editable
                  </span>
                </div>
                <p className="text-on-surface-variant mt-0.5">
                  Las compras pagadas quedan bloqueadas para edición contable y de inventario.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewingPurchase(null)}
                className="w-8 h-8 rounded-full border border-outline-variant/40 flex items-center justify-center font-bold hover:bg-surface-container-low"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-surface-container-low/60 p-4 rounded-xl border border-outline-variant/20">
              <div>
                <div className="text-[10px] mono uppercase text-on-surface-variant">Proveedor</div>
                <div className="font-bold text-on-surface mt-0.5">{reviewingPurchase.supplierName}</div>
              </div>
              <div>
                <div className="text-[10px] mono uppercase text-on-surface-variant">No. Factura / NCF</div>
                <div className="mono font-bold text-primary mt-0.5">{reviewingPurchase.invoiceNumber}</div>
              </div>
              <div>
                <div className="text-[10px] mono uppercase text-on-surface-variant">Fecha de Compra</div>
                <div className="mono font-semibold text-on-surface mt-0.5">{reviewingPurchase.purchaseDate}</div>
              </div>
              <div>
                <div className="text-[10px] mono uppercase text-on-surface-variant">Condición de Pago</div>
                <div className="font-semibold text-on-surface mt-0.5">
                  {reviewingPurchase.paymentTerm === 'Cash' ? 'Contado' : 'A crédito (30 días)'}
                </div>
              </div>
              <div>
                <div className="text-[10px] mono uppercase text-on-surface-variant">Estado & Fecha de Pago</div>
                <div className="font-bold text-emerald-700 mt-0.5">
                  PAGADA
                  {reviewingPurchase.paidAt
                    ? ` · ${new Date(reviewingPurchase.paidAt).toLocaleDateString('es-DO')}`
                    : ''}
                </div>
              </div>
              <div>
                <div className="text-[10px] mono uppercase text-on-surface-variant">Moneda & Respaldo</div>
                <div className="font-semibold text-on-surface mt-0.5 truncate" title={reviewingPurchase.invoicePhotoUrl || 'Sin adjunto'}>
                  {reviewingPurchase.currency} · {reviewingPurchase.invoicePhotoUrl || 'Sin adjunto'}
                </div>
              </div>
            </div>

            <div className="border border-outline-variant/20 rounded-xl overflow-hidden">
              <div className="bg-surface-container-low px-4 py-2.5 font-bold text-on-surface border-b border-outline-variant/20">
                Productos y Lotes Recibidos ({reviewingPurchase.items.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container-low/50 text-on-surface-variant mono text-[10px] uppercase border-b border-outline-variant/15">
                      <th className="py-2.5 px-3">Insumo</th>
                      <th className="py-2.5 px-3">Lote</th>
                      <th className="py-2.5 px-3">Caducidad</th>
                      <th className="py-2.5 px-3 text-right">Cantidad</th>
                      <th className="py-2.5 px-3 text-right">Costo Unit.</th>
                      <th className="py-2.5 px-3 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/15">
                    {reviewingPurchase.items.map((item) => {
                      const supply = supplies.find((s) => s.id === item.medicalSupplyId);
                      return (
                        <tr key={item.id}>
                          <td className="py-2.5 px-3 font-semibold text-on-surface">
                            {supply?.code ? (
                              <span className="mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 mr-1.5">
                                {supply.code}
                              </span>
                            ) : null}
                            {item.supplyName}
                          </td>
                          <td className="py-2.5 px-3 mono">{item.lotNumber}</td>
                          <td className="py-2.5 px-3 mono">{item.expiryDate}</td>
                          <td className="py-2.5 px-3 text-right mono font-bold">{item.quantity}</td>
                          <td className="py-2.5 px-3 text-right mono">
                            {reviewingPurchase.currency} {item.unitCost.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-right mono font-bold">
                            {reviewingPurchase.currency} {item.subtotal.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-t border-outline-variant/20 pt-3">
              <div className="flex flex-col gap-1 min-w-[260px] bg-surface-container-low/50 p-3 rounded-xl border border-outline-variant/20">
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Subtotal</span>
                  <span className="mono font-semibold">
                    {reviewingPurchase.currency} {reviewingPurchase.subtotal.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">ITBIS</span>
                  <span className="mono font-semibold">
                    {reviewingPurchase.currency} {reviewingPurchase.taxItbis.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between border-t border-outline-variant/20 pt-1.5 text-sm font-black">
                  <span>Total Factura</span>
                  <span className="mono text-primary">
                    {reviewingPurchase.currency} {reviewingPurchase.total.toLocaleString()}
                  </span>
                </div>
                <div className="mono text-[10px] text-on-surface-variant text-right">
                  ≈ RD$ {reviewingPurchase.equivalentTotalDop.toLocaleString()}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setReviewingPurchase(null)}
                className="px-5 py-2.5 rounded-xl bg-primary-container hover:bg-primary text-white font-bold shadow-xs"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
