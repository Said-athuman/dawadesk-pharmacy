import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Download,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  DosageForm,
  Medicine,
  MedicineCategory,
  PharmacySettings,
  Supplier,
} from '../../types/pharmacy';
import {
  addDaysISO,
  daysUntilExpiry,
  downloadCSV,
  formatDateShort,
  formatMoney,
  formatPlainInputAmount,
  fromTZS,
  generateId,
  getExpiryState,
  getStockState,
  todayISO,
  toTZS,
} from '../../lib/currency';
import { Modal } from '../ui/Modal';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface InventoryViewProps {
  medicines: Medicine[];
  suppliers: Supplier[];
  settings: PharmacySettings;
  onAddMedicine: (med: Medicine) => void;
  onUpdateMedicine: (med: Medicine) => void;
  onDeleteMedicine: (id: string) => void;
  restockTarget: Medicine | null;
  onClearRestockTarget: () => void;
}

const CATEGORIES: MedicineCategory[] = [
  'Antibiotics',
  'Analgesics',
  'Antimalarials',
  'Cardiovascular',
  'Diabetes',
  'Respiratory',
  'Gastrointestinal',
  'Vitamins',
  'Dermatology',
  'Pediatric',
];

const FORMS: DosageForm[] = [
  'Tablet',
  'Capsule',
  'Syrup',
  'Injection',
  'Cream',
  'Drops',
  'Inhaler',
  'Sachet',
];

type StatusFilter =
  | 'all'
  | 'in-stock'
  | 'low-stock'
  | 'out-of-stock'
  | 'expiring'
  | 'expired';

interface MedicineFormState {
  id?: string;
  name: string;
  genericName: string;
  sku: string;
  category: MedicineCategory;
  form: DosageForm;
  strength: string;
  unitLabel: string;
  batchNumber: string;
  expiryDate: string;
  supplierId: string;
  stock: string;
  reorderLevel: string;
  costPrice: string;
  sellingPrice: string;
  requiresPrescription: boolean;
  storageNotes: string;
}

export function InventoryView({
  medicines,
  suppliers,
  settings,
  onAddMedicine,
  onUpdateMedicine,
  onDeleteMedicine,
  restockTarget,
  onClearRestockTarget,
}: InventoryViewProps) {
  const { currency, exchangeRates } = settings;
  const fmt = (tzs: number) => formatMoney(tzs, currency, exchangeRates);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState<MedicineFormState | null>(null);

  const [activeRestock, setActiveRestock] = useState<Medicine | null>(null);
  const [restockQty, setRestockQty] = useState('30');
  const [restockBatch, setRestockBatch] = useState('');
  const [restockExpiry, setRestockExpiry] = useState(addDaysISO(365));

  const [deleteTarget, setDeleteTarget] = useState<Medicine | null>(null);

  // Sync external quick restock trigger from Overview
  const currentRestock = activeRestock ?? restockTarget;
  const openRestock = (med: Medicine) => {
    setActiveRestock(med);
    setRestockQty(String(Math.max(20, med.reorderLevel * 2)));
    setRestockBatch(`${med.batchNumber}-R`);
    setRestockExpiry(addDaysISO(365));
  };

  const closeRestock = () => {
    setActiveRestock(null);
    onClearRestockTarget();
  };

  const openAddModal = () => {
    setFormError('');
    setForm({
      name: '',
      genericName: '',
      sku: '',
      category: 'Antibiotics',
      form: 'Tablet',
      strength: '',
      unitLabel: 'Strip of 10',
      batchNumber: `BT-${Math.floor(100 + Math.random() * 899)}`,
      expiryDate: addDaysISO(365),
      supplierId: suppliers[0]?.id ?? '',
      stock: '50',
      reorderLevel: String(settings.lowStockThresholdDefault || 20),
      costPrice: '',
      sellingPrice: '',
      requiresPrescription: false,
      storageNotes: 'Store below 25°C in a dry place.',
    });
    setModalOpen(true);
  };

  const openEditModal = (med: Medicine) => {
    setFormError('');
    setForm({
      id: med.id,
      name: med.name,
      genericName: med.genericName,
      sku: med.sku,
      category: med.category,
      form: med.form,
      strength: med.strength,
      unitLabel: med.unitLabel,
      batchNumber: med.batchNumber,
      expiryDate: med.expiryDate,
      supplierId: med.supplierId,
      stock: String(med.stock),
      reorderLevel: String(med.reorderLevel),
      costPrice: formatPlainInputAmount(med.costPriceTZS, currency, exchangeRates),
      sellingPrice: formatPlainInputAmount(med.sellingPriceTZS, currency, exchangeRates),
      requiresPrescription: med.requiresPrescription,
      storageNotes: med.storageNotes,
    });
    setModalOpen(true);
  };

  const handleSaveMedicine = () => {
    if (!form) return;
    if (!form.name.trim()) {
      setFormError('Medicine name is required.');
      return;
    }
    const costNum = parseFloat(form.costPrice);
    const sellNum = parseFloat(form.sellingPrice);
    if (Number.isNaN(costNum) || costNum < 0 || Number.isNaN(sellNum) || sellNum <= 0) {
      setFormError(`Enter valid cost and selling prices in ${currency}.`);
      return;
    }
    const stockNum = Math.max(0, Math.floor(Number(form.stock) || 0));
    const reorderNum = Math.max(0, Math.floor(Number(form.reorderLevel) || 0));

    const payload: Medicine = {
      id: form.id ?? generateId('MED'),
      sku: form.sku.trim() || `SKU-${Math.floor(1000 + Math.random() * 8999)}`,
      name: form.name.trim(),
      genericName: form.genericName.trim() || form.name.trim(),
      category: form.category,
      form: form.form,
      strength: form.strength.trim(),
      unitLabel: form.unitLabel.trim() || 'Unit',
      batchNumber: form.batchNumber.trim() || `BT-${Date.now().toString().slice(-4)}`,
      expiryDate: form.expiryDate || addDaysISO(365),
      supplierId: form.supplierId,
      stock: stockNum,
      reorderLevel: reorderNum,
      costPriceTZS: toTZS(costNum, currency, exchangeRates),
      sellingPriceTZS: toTZS(sellNum, currency, exchangeRates),
      requiresPrescription: form.requiresPrescription,
      storageNotes: form.storageNotes.trim(),
      updatedAt: todayISO(),
    };

    if (form.id) {
      onUpdateMedicine(payload);
    } else {
      onAddMedicine(payload);
    }
    setModalOpen(false);
    setForm(null);
  };

  const handleConfirmRestock = () => {
    if (!currentRestock) return;
    const qty = Math.floor(Number(restockQty) || 0);
    if (qty <= 0) return;
    onUpdateMedicine({
      ...currentRestock,
      stock: currentRestock.stock + qty,
      batchNumber: restockBatch.trim() || currentRestock.batchNumber,
      expiryDate: restockExpiry || currentRestock.expiryDate,
      updatedAt: todayISO(),
    });
    closeRestock();
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return medicines.filter((m) => {
      if (categoryFilter !== 'All' && m.category !== categoryFilter) return false;
      const stockState = getStockState(m);
      const expState = getExpiryState(m.expiryDate);
      if (statusFilter === 'in-stock' && stockState !== 'in-stock') return false;
      if (statusFilter === 'low-stock' && stockState !== 'low-stock') return false;
      if (statusFilter === 'out-of-stock' && stockState !== 'out-of-stock') return false;
      if (statusFilter === 'expiring' && expState !== 'expiring-soon') return false;
      if (statusFilter === 'expired' && expState !== 'expired') return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.genericName.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.batchNumber.toLowerCase().includes(q)
      );
    });
  }, [medicines, search, categoryFilter, statusFilter]);

  const totalValuationCostTZS = medicines.reduce(
    (sum, m) => sum + m.stock * m.costPriceTZS,
    0
  );
  const totalValuationRetailTZS = medicines.reduce(
    (sum, m) => sum + m.stock * m.sellingPriceTZS,
    0
  );

  const handleExportCSV = () => {
    downloadCSV(
      `dawadesk-inventory-${todayISO()}.csv`,
      [
        'SKU',
        'Name',
        'Generic Name',
        'Category',
        'Form',
        'Batch',
        'Expiry Date',
        'Stock',
        'Reorder Level',
        `Cost (${currency})`,
        `Selling Price (${currency})`,
        'Rx Required',
      ],
      filtered.map((m) => [
        m.sku,
        m.name,
        m.genericName,
        m.category,
        m.form,
        m.batchNumber,
        m.expiryDate,
        m.stock,
        m.reorderLevel,
        Number(fromTZS(m.costPriceTZS, currency, exchangeRates).toFixed(currency === 'USD' ? 2 : 0)),
        Number(fromTZS(m.sellingPriceTZS, currency, exchangeRates).toFixed(currency === 'USD' ? 2 : 0)),
        m.requiresPrescription ? 'Yes' : 'No',
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Valuation summary bar */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-3 sm:divide-y-0 sm:divide-x">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Tracked Products</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {medicines.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {medicines.reduce((s, m) => s + m.stock, 0).toLocaleString()} total units on shelf
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Stock Cost Value</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {fmt(totalValuationCostTZS)}
          </p>
          <p className="mt-1 text-xs text-slate-500">At purchase cost ({currency})</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Potential Retail Value</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-teal-800 tabular-nums">
            {fmt(totalValuationRetailTZS)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Projected margin: {fmt(totalValuationRetailTZS - totalValuationCostTZS)}
          </p>
        </div>
      </section>

      {/* Main Inventory Table Card */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-4 border-b border-slate-200 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[240px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by medicine, generic, SKU, batch..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-none"
              >
                <option value="All">All Categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleExportCSV}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Download CSV
              </button>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Medicine
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                ['all', 'All Items'],
                ['in-stock', 'In Stock'],
                ['low-stock', 'Low Stock'],
                ['out-of-stock', 'Out of Stock'],
                ['expiring', 'Expiring ≤90d'],
                ['expired', 'Expired'],
              ] as [StatusFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === key
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Medicine</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Batch / Expiry</th>
                <th className="px-4 py-3 text-right">Stock</th>
                <th className="px-4 py-3 text-right">Cost ({currency})</th>
                <th className="px-4 py-3 text-right">Price ({currency})</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-sm text-slate-500">
                    No inventory records match your filters.
                  </td>
                </tr>
              ) : (
                filtered.map((med) => {
                  const stockState = getStockState(med);
                  const expState = getExpiryState(med.expiryDate);
                  const days = daysUntilExpiry(med.expiryDate);
                  return (
                    <tr key={med.id} className="transition-colors hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-900">{med.name}</p>
                        <p className="text-xs text-slate-500">
                          {med.genericName} · <span className="font-mono">{med.sku}</span>
                          {med.requiresPrescription ? ' · Rx' : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {med.category}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-mono text-xs text-slate-800">{med.batchNumber}</p>
                        <p
                          className={`mt-0.5 flex items-center gap-1 font-mono text-[11px] tabular-nums ${
                            expState === 'expired'
                              ? 'font-medium text-red-700'
                              : expState === 'expiring-soon'
                              ? 'font-medium text-amber-700'
                              : 'text-slate-500'
                          }`}
                        >
                          {expState === 'expired' && <AlertTriangle className="h-3 w-3" />}
                          {expState === 'expiring-soon' && <Clock className="h-3 w-3" />}
                          {formatDateShort(med.expiryDate)}
                          {expState === 'expired'
                            ? ' (Expired)'
                            : expState === 'expiring-soon'
                            ? ` (${days}d)`
                            : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <p
                          className={`font-mono text-xs font-semibold tabular-nums ${
                            stockState === 'out-of-stock'
                              ? 'text-red-700'
                              : stockState === 'low-stock'
                              ? 'text-amber-700'
                              : 'text-slate-900'
                          }`}
                        >
                          {med.stock}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {stockState === 'out-of-stock'
                            ? 'Out of stock'
                            : stockState === 'low-stock'
                            ? `Low (min ${med.reorderLevel})`
                            : `Min ${med.reorderLevel}`}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {fmt(med.costPriceTZS)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {fmt(med.sellingPriceTZS)}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openRestock(med)}
                            title="Restock batch"
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Restock
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(med)}
                            aria-label={`Edit ${med.name}`}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(med)}
                            aria-label={`Delete ${med.name}`}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add / Edit Medicine Modal */}
      <Modal
        open={modalOpen && form !== null}
        onClose={() => {
          setModalOpen(false);
          setForm(null);
        }}
        title={form?.id ? 'Edit Medicine' : 'Add New Medicine'}
        subtitle={`Prices entered in ${currency} are automatically stored in base TZS.`}
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setForm(null);
              }}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveMedicine}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
            >
              {form?.id ? 'Save Changes' : 'Add to Inventory'}
            </button>
          </>
        }
      >
        {form && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {formError && (
              <div className="sm:col-span-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {formError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Brand / Product Name *
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Amoxicillin 500mg"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Generic Name
              </label>
              <input
                type="text"
                value={form.genericName}
                onChange={(e) => setForm({ ...form, genericName: e.target.value })}
                placeholder="e.g. Amoxicillin Trihydrate"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as MedicineCategory })
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Form</label>
                <select
                  value={form.form}
                  onChange={(e) =>
                    setForm({ ...form, form: e.target.value as DosageForm })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                >
                  {FORMS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">SKU</label>
                <input
                  type="text"
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  placeholder="AMX-500"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Strength & Pack Unit
              </label>
              <input
                type="text"
                value={form.unitLabel}
                onChange={(e) => setForm({ ...form, unitLabel: e.target.value })}
                placeholder="e.g. Strip of 10"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Supplier</label>
              <select
                value={form.supplierId}
                onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              >
                <option value="">Unassigned</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Batch Number
              </label>
              <input
                type="text"
                value={form.batchNumber}
                onChange={(e) => setForm({ ...form, batchNumber: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Expiry Date
              </label>
              <input
                type="date"
                value={form.expiryDate}
                onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Current Stock (Units)
              </label>
              <input
                type="number"
                min={0}
                value={form.stock}
                onChange={(e) => setForm({ ...form, stock: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Reorder Threshold
              </label>
              <input
                type="number"
                min={0}
                value={form.reorderLevel}
                onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cost Price ({currency}) *
              </label>
              <input
                type="number"
                min={0}
                step={currency === 'USD' ? '0.01' : '1'}
                value={form.costPrice}
                onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Selling Price ({currency}) *
              </label>
              <input
                type="number"
                min={0}
                step={currency === 'USD' ? '0.01' : '1'}
                value={form.sellingPrice}
                onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Storage Notes
              </label>
              <input
                type="text"
                value={form.storageNotes}
                onChange={(e) => setForm({ ...form, storageNotes: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.requiresPrescription}
                  onChange={(e) =>
                    setForm({ ...form, requiresPrescription: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                Requires valid doctor prescription (Rx-only)
              </label>
            </div>
          </div>
        )}
      </Modal>

      {/* Restock Modal */}
      <Modal
        open={currentRestock !== null}
        onClose={closeRestock}
        title="Restock Medicine Batch"
        subtitle={
          currentRestock
            ? `${currentRestock.name} — currently ${currentRestock.stock} units`
            : undefined
        }
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={closeRestock}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmRestock}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
            >
              Receive Stock
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Quantity to Add
            </label>
            <input
              type="number"
              min={1}
              value={restockQty}
              onChange={(e) => setRestockQty(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              New Batch Number
            </label>
            <input
              type="text"
              value={restockBatch}
              onChange={(e) => setRestockBatch(e.target.value)}
              placeholder={currentRestock?.batchNumber}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Batch Expiry Date
            </label>
            <input
              type="date"
              value={restockExpiry}
              onChange={(e) => setRestockExpiry(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Medicine"
        message={
          deleteTarget
            ? `Remove ${deleteTarget.name} (Batch ${deleteTarget.batchNumber}) from inventory? Historical receipts will remain intact.`
            : ''
        }
        confirmLabel="Delete"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDeleteMedicine(deleteTarget.id);
        }}
      />
    </div>
  );
}
