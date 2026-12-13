import React, { useState } from 'react';
import { api, MedicalSupplyDto, SupplierPurchaseDto } from '../api';
import { PurchasesView } from './PurchasesView';

interface Props {
  supplies: MedicalSupplyDto[];
  purchases: SupplierPurchaseDto[];
  onRefresh: () => Promise<void>;
}

export const InventoryAndPurchasesView: React.FC<Props> = ({
  supplies,
  purchases,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<'refrigerador' | 'compras'>('refrigerador');
  const [showNewSupplyModal, setShowNewSupplyModal] = useState(false);
  const [onSupplyCreatedCallback, setOnSupplyCreatedCallback] = useState<
    ((s: MedicalSupplyDto) => void) | null
  >(null);

  const [newSupply, setNewSupply] = useState({
    code: '',
    name: '',
    category: 'Biostimulator' as MedicalSupplyDto['category'],
    unitName: 'viales',
    storageLocation: '',
    preferredSupplier: '',
    currentLotNumber: '',
    currentLotExpiry: '',
    initialStock: 0,
    minStockThreshold: 0,
    unitCostUsd: 0,
    patientPriceUsd: 0,
  });

  const handleOpenNewSupplyModal = (cb?: (s: MedicalSupplyDto) => void) => {
    setOnSupplyCreatedCallback(() => cb ?? null);
    // Formulario limpio — sin datos dummy precargados
    setNewSupply({
      code: '',
      name: '',
      category: 'Biostimulator' as MedicalSupplyDto['category'],
      unitName: 'viales',
      storageLocation: '',
      preferredSupplier: '',
      currentLotNumber: '',
      currentLotExpiry: '',
      initialStock: 0,
      minStockThreshold: 0,
      unitCostUsd: 0,
      patientPriceUsd: 0,
    });
    setShowNewSupplyModal(true);
  };

  const handleCreateSupply = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createSupply(newSupply);
      await onRefresh();
      if (onSupplyCreatedCallback) onSupplyCreatedCallback(created);
      setShowNewSupplyModal(false);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const totalInventoryValueUsd = supplies.reduce(
    (sum, s) => sum + s.stockQuantity * s.unitCostUsd,
    0
  );
  const criticalCount = supplies.filter((s) => s.stockStatus === 'STOCK_CRITICO').length;
  const warnCount = supplies.filter((s) => s.stockStatus === 'PEDIR_PRONTO').length;
  const pendingInvoices = purchases.filter((p) => p.paymentStatus === 'Pending').length;

  return (
    <div className="flex flex-col gap-6">
      {/* SUB-NAVIGATION BAR UNIFICADA */}
      <div className="bg-white p-2 rounded-2xl border border-outline-variant/20 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('refrigerador')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              subTab === 'refrigerador'
                ? 'bg-primary-container text-white shadow-xs'
                : 'text-on-surface-variant hover:bg-surface-container-low'
            }`}
          >
            <span className="material-symbols-outlined text-base">kitchen</span>
            <span>1. Stock en Refrigerador ({supplies.length} insumos)</span>
            {criticalCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-200 text-rose-900 text-[10px] mono">
                {criticalCount} crítico
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSubTab('compras')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              subTab === 'compras'
                ? 'bg-primary-container text-white shadow-xs'
                : 'text-on-surface-variant hover:bg-surface-container-low'
            }`}
          >
            <span className="material-symbols-outlined text-base">local_shipping</span>
            <span>2. Compras & Facturas de Proveedores ({purchases.length})</span>
            {pendingInvoices > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-200 text-amber-900 text-[10px] mono">
                {pendingInvoices} por pagar
              </span>
            )}
          </button>
        </div>

        <div className="text-xs text-on-surface-variant px-3 mono">
          Valor en Refrigerador:{' '}
          <b className="text-primary">US$ {totalInventoryValueUsd.toLocaleString()}</b>
        </div>
      </div>

      {/* SUB-TAB 1: STOCK EN REFRIGERADOR */}
      {subTab === 'refrigerador' && (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-primary text-xs font-bold uppercase tracking-wider mb-1">
                <span className="material-symbols-outlined text-sm">kitchen</span>
                <span>Kárdex de Viales, Toxinas y Material Quirúrgico</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight">
                Stock en Refrigerador & Alertas de Reposición
              </h1>
              <p className="text-xs text-on-surface-variant mt-0.5">
                El stock sube automáticamente al registrar una compra a proveedor y se descuenta al completar cada cita en cabina.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleOpenNewSupplyModal()}
                className="inline-flex items-center gap-1.5 bg-white border border-outline-variant/40 hover:bg-surface-container-low px-3.5 py-2 rounded-full text-xs font-semibold shadow-2xs"
              >
                <span className="material-symbols-outlined text-base text-primary">add_circle</span>
                <span>+ Nuevo Insumo</span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('compras')}
                className="inline-flex items-center gap-1.5 bg-primary-container hover:bg-primary text-white px-4 py-2 rounded-full text-xs font-bold shadow-sm"
              >
                <span className="material-symbols-outlined text-base">add_shopping_cart</span>
                <span>+ Reabastecer Stock (Compras)</span>
              </button>
            </div>
          </div>

          {/* 3 KPIs DE INVENTARIO */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-outline-variant/20 shadow-xs">
              <span className="text-xs text-on-surface-variant">Valor Total en Refrigerador</span>
              <div className="text-2xl font-bold text-on-surface mono mt-1">
                US$ {totalInventoryValueUsd.toLocaleString()}
              </div>
              <div className="text-[11px] text-emerald-700 mt-0.5">
                ≈ RD$ {(totalInventoryValueUsd * 60).toLocaleString()} a costo promedio
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-outline-variant/20 shadow-xs">
              <span className="text-xs text-on-surface-variant">Alertas de Stock Bajo</span>
              <div className="text-2xl font-bold text-rose-700 mono mt-1">
                {criticalCount} Críticos / {warnCount} Por Pedir
              </div>
              <div className="text-[11px] text-on-surface-variant mt-0.5">
                Basado en el umbral mínimo de cada insumo
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-outline-variant/20 shadow-xs">
              <span className="text-xs text-on-surface-variant">Insumos Catalogados</span>
              <div className="text-2xl font-bold text-primary mono mt-1">
                {supplies.length} Productos Activos
              </div>
              <div className="text-[11px] text-on-surface-variant mt-0.5">
                Con trazabilidad de lote y fecha de caducidad
              </div>
            </div>
          </div>

          {/* TABLA COMPLETA DEL REFRIGERADOR */}
          <div className="bg-white rounded-2xl border border-outline-variant/20 shadow-xs overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-container-low text-on-surface-variant mono text-[10px] uppercase">
                  <th className="py-3.5 px-4">Código & Insumo</th>
                  <th className="py-3.5 px-4">Ubicación</th>
                  <th className="py-3.5 px-4">Lote Activo & Caducidad</th>
                  <th className="py-3.5 px-4 text-right">Costo Compra</th>
                  <th className="py-3.5 px-4 text-right">Precio Paciente</th>
                  <th className="py-3.5 px-4 text-right">Stock Actual</th>
                  <th className="py-3.5 px-4">Estado</th>
                  <th className="py-3.5 px-4 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/15">
                {supplies.map((s) => {
                  const isCrit = s.stockStatus === 'STOCK_CRITICO';
                  const isWarn = s.stockStatus === 'PEDIR_PRONTO';
                  return (
                    <tr
                      key={s.id}
                      className={isCrit ? 'bg-rose-50/40' : 'hover:bg-surface-container-low/40'}
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs border ${
                              isCrit
                                ? 'bg-rose-100 text-rose-800 border-rose-300'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {s.code}
                          </span>
                          <div>
                            <div className="font-bold text-on-surface">{s.name}</div>
                            <div className="text-[10px] text-on-surface-variant">
                              Proveedor: {s.preferredSupplier ?? 'General'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-medium">{s.storageLocation}</td>
                      <td className="py-3.5 px-4 mono text-[11px]">
                        <div>{s.currentLotNumber ?? 'S/L'}</div>
                        <div className="text-[10px] text-on-surface-variant">
                          Cad: {s.currentLotExpiry ?? 'N/A'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right mono">US$ {s.unitCostUsd}</td>
                      <td className="py-3.5 px-4 text-right mono font-bold">
                        US$ {s.patientPriceUsd}
                      </td>
                      <td className="py-3.5 px-4 text-right mono font-black text-sm">
                        {s.stockQuantity}{' '}
                        <span className="font-normal text-[11px] text-on-surface-variant">
                          {s.unitName}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] mono font-bold ${
                            isCrit
                              ? 'bg-rose-200 text-rose-900'
                              : isWarn
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {s.stockStatus.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => setSubTab('compras')}
                          className="text-primary font-bold hover:underline"
                        >
                          + Comprar Lote
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: COMPRAS Y PROVEEDORES (TABLA + MODAL DE CREAR/EDITAR) */}
      {subTab === 'compras' && (
        <PurchasesView
          supplies={supplies}
          purchases={purchases}
          onRefresh={onRefresh}
          onOpenNewSupplyModal={handleOpenNewSupplyModal}
        />
      )}

      {/* MODAL COMPARTIDO PARA CREAR NUEVO INSUMO EN CATÁLOGO */}
      {showNewSupplyModal && (
        <div className="fixed inset-0 bg-black/45 backdrop-blur-xs z-[60] flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSupply}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl flex flex-col gap-4 text-xs"
          >
            <div className="flex items-center justify-between border-b pb-2.5">
              <h3 className="text-base font-bold text-on-surface">+ Crear Nuevo Insumo en Catálogo</h3>
              <button type="button" onClick={() => setShowNewSupplyModal(false)}>
                ✕
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-on-surface-variant font-medium">Código (2-4 letras)</label>
                <input
                  required
                  value={newSupply.code}
                  onChange={(e) => setNewSupply({ ...newSupply, code: e.target.value })}
                  className="mt-1 w-full border rounded-lg px-2.5 py-1.5 mono"
                />
              </div>
              <div>
                <label className="text-on-surface-variant font-medium">Categoría</label>
                <select
                  value={newSupply.category}
                  onChange={(e) =>
                    setNewSupply({
                      ...newSupply,
                      category: e.target.value as MedicalSupplyDto['category'],
                    })
                  }
                  className="mt-1 w-full border rounded-lg px-2.5 py-1.5"
                >
                  <option value="HyaluronicAcid">Ácido Hialurónico</option>
                  <option value="BotulinumToxin">Toxina Botulínica</option>
                  <option value="Biostimulator">Bioestimulador</option>
                  <option value="SurgicalMaterial">Material Quirúrgico</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="text-on-surface-variant font-medium">Nombre y Presentación</label>
                <input
                  required
                  value={newSupply.name}
                  onChange={(e) => setNewSupply({ ...newSupply, name: e.target.value })}
                  className="mt-1 w-full border rounded-lg px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="text-on-surface-variant font-medium">Costo Compra (US$)</label>
                <input
                  type="number"
                  required
                  value={newSupply.unitCostUsd}
                  onChange={(e) =>
                    setNewSupply({ ...newSupply, unitCostUsd: Number(e.target.value) })
                  }
                  className="mt-1 w-full border rounded-lg px-2.5 py-1.5 mono"
                />
              </div>
              <div>
                <label className="text-on-surface-variant font-medium">Precio Paciente (US$)</label>
                <input
                  type="number"
                  required
                  value={newSupply.patientPriceUsd}
                  onChange={(e) =>
                    setNewSupply({ ...newSupply, patientPriceUsd: Number(e.target.value) })
                  }
                  className="mt-1 w-full border rounded-lg px-2.5 py-1.5 mono"
                />
              </div>
              <div>
                <label className="text-on-surface-variant font-medium">Stock Mínimo Alerta</label>
                <input
                  type="number"
                  required
                  value={newSupply.minStockThreshold}
                  onChange={(e) =>
                    setNewSupply({ ...newSupply, minStockThreshold: Number(e.target.value) })
                  }
                  className="mt-1 w-full border rounded-lg px-2.5 py-1.5 mono"
                />
              </div>
              <div>
                <label className="text-on-surface-variant font-medium">Ubicación</label>
                <input
                  required
                  value={newSupply.storageLocation}
                  onChange={(e) =>
                    setNewSupply({ ...newSupply, storageLocation: e.target.value })
                  }
                  className="mt-1 w-full border rounded-lg px-2.5 py-1.5"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewSupplyModal(false)}
                className="px-4 py-2 rounded-lg border"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-primary-container text-white font-bold"
              >
                Guardar Insumo
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
