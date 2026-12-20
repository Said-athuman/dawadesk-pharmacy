import { useState } from 'react';
import { CheckCircle2, Mail, Plus, Trash2 } from 'lucide-react';
import type {
  Medicine,
  PharmacySettings,
  PurchaseOrder,
  PurchaseOrderItem,
  Supplier,
} from '../../types/pharmacy';
import {
  addDaysISO,
  formatDateShort,
  formatMoney,
  generateId,
  todayISO,
} from '../../lib/currency';
import { Modal } from '../ui/Modal';

interface SuppliersViewProps {
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  medicines: Medicine[];
  settings: PharmacySettings;
  onAddSupplier: (supplier: Supplier) => void;
  onAddPurchaseOrder: (po: PurchaseOrder) => void;
  onReceivePurchaseOrder: (poId: string) => void;
  onCancelPurchaseOrder: (poId: string) => void;
  onEmailPurchaseOrder?: (po: PurchaseOrder) => void;
  onEmailSupplier?: (supplier: Supplier) => void;
}

export function SuppliersView({
  suppliers,
  purchaseOrders,
  medicines,
  settings,
  onAddSupplier,
  onAddPurchaseOrder,
  onReceivePurchaseOrder,
  onCancelPurchaseOrder,
  onEmailPurchaseOrder,
  onEmailSupplier,
}: SuppliersViewProps) {
  const { currency, exchangeRates } = settings;
  const fmt = (tzs: number) => formatMoney(tzs, currency, exchangeRates);

  const [tab, setTab] = useState<'orders' | 'suppliers'>('orders');

  // Supplier modal
  const [supModalOpen, setSupModalOpen] = useState(false);
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supCity, setSupCity] = useState('');
  const [supTerms, setSupTerms] = useState('Net 30');
  const [supError, setSupError] = useState('');

  // PO modal
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poSupplierId, setPoSupplierId] = useState(suppliers[0]?.id ?? '');
  const [poExpectedDate, setPoExpectedDate] = useState(addDaysISO(5));
  const [poNotes, setPoNotes] = useState('');
  const [poItems, setPoItems] = useState<
    { medicineId: string; quantity: number; batchNumber: string; expiryDate: string }[]
  >([]);
  const [poError, setPoError] = useState('');

  const openSupplierModal = () => {
    setSupError('');
    setSupName('');
    setSupContact('');
    setSupPhone('');
    setSupEmail('');
    setSupCity('');
    setSupTerms('Net 30');
    setSupModalOpen(true);
  };

  const handleSaveSupplier = () => {
    if (!supName.trim()) {
      setSupError('Supplier company name is required.');
      return;
    }
    onAddSupplier({
      id: generateId('SUP'),
      name: supName.trim(),
      contactPerson: supContact.trim() || 'Sales Desk',
      phone: supPhone.trim(),
      email: supEmail.trim(),
      city: supCity.trim(),
      paymentTerms: supTerms,
      categories: ['Antibiotics', 'Analgesics'],
    });
    setSupModalOpen(false);
  };

  const openPoModal = () => {
    setPoError('');
    setPoSupplierId(suppliers[0]?.id ?? '');
    setPoExpectedDate(addDaysISO(5));
    setPoNotes('');
    setPoItems(
      medicines[0]
        ? [
            {
              medicineId: medicines[0].id,
              quantity: 30,
              batchNumber: `BT-${Math.floor(100 + Math.random() * 899)}`,
              expiryDate: addDaysISO(450),
            },
          ]
        : []
    );
    setPoModalOpen(true);
  };

  const handleSavePO = () => {
    const supplier = suppliers.find((s) => s.id === poSupplierId);
    if (!supplier) {
      setPoError('Select a supplier.');
      return;
    }
    if (poItems.length === 0) {
      setPoError('Add at least one medicine to order.');
      return;
    }
    const items: PurchaseOrderItem[] = poItems
      .map((line) => {
        const med = medicines.find((m) => m.id === line.medicineId);
        if (!med) return null;
        return {
          medicineId: med.id,
          medicineName: med.name,
          quantity: Math.max(1, Math.floor(line.quantity || 1)),
          unitCostTZS: med.costPriceTZS,
          batchNumber: line.batchNumber.trim() || `BT-${Date.now().toString().slice(-4)}`,
          expiryDate: line.expiryDate || addDaysISO(365),
        };
      })
      .filter((x): x is PurchaseOrderItem => x !== null);

    const totalCostTZS = items.reduce((s, i) => s + i.quantity * i.unitCostTZS, 0);
    const nextSeq = String(301 + purchaseOrders.length).padStart(4, '0');
    const year = new Date().getFullYear();

    onAddPurchaseOrder({
      id: generateId('PO'),
      poNumber: `PO-${year}-${nextSeq}`,
      supplierId: supplier.id,
      supplierName: supplier.name,
      orderDate: todayISO(),
      expectedDate: poExpectedDate,
      status: 'Ordered',
      notes: poNotes.trim(),
      items,
      totalCostTZS,
    });
    setPoModalOpen(false);
  };

  const sortedOrders = [...purchaseOrders].sort((a, b) =>
    b.orderDate.localeCompare(a.orderDate)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'orders'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Purchase Orders ({purchaseOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('suppliers')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'suppliers'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Suppliers ({suppliers.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openSupplierModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Supplier
          </button>
          <button
            type="button"
            onClick={openPoModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            New Purchase Order
          </button>
        </div>
      </div>

      {tab === 'orders' ? (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Order</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Expected</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Total Cost ({currency})</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-sm text-slate-500">
                      No purchase orders created yet.
                    </td>
                  </tr>
                ) : (
                  sortedOrders.map((po) => (
                    <tr key={po.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <p className="font-mono text-xs font-semibold text-slate-900">
                          {po.poNumber}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          Ordered {formatDateShort(po.orderDate)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-slate-800">
                        {po.supplierName}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {po.items
                          .map((i) => `${i.medicineName} (×${i.quantity})`)
                          .join(', ')}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {formatDateShort(po.expectedDate)}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold whitespace-nowrap">
                        <span
                          className={
                            po.status === 'Received'
                              ? 'text-teal-800'
                              : po.status === 'Cancelled'
                              ? 'text-slate-400'
                              : 'text-amber-700'
                          }
                        >
                          {po.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {fmt(po.totalCostTZS)}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {onEmailPurchaseOrder && (
                            <button
                              type="button"
                              onClick={() => onEmailPurchaseOrder(po)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Mail className="h-3.5 w-3.5" />
                              Email
                            </button>
                          )}
                          {po.status === 'Ordered' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onReceivePurchaseOrder(po.id)}
                                className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Receive Stock
                              </button>
                              <button
                                type="button"
                                onClick={() => onCancelPurchaseOrder(po.id)}
                                className="text-xs text-slate-500 hover:text-red-700"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <span className="text-xs text-slate-400">
                              {po.receivedDate ? formatDateShort(po.receivedDate) : '—'}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {suppliers.map((s) => (
            <article
              key={s.id}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{s.name}</h3>
                  <p className="text-xs text-slate-500">
                    {s.city} · Terms: {s.paymentTerms}
                  </p>
                </div>
                <span className="font-mono text-xs text-slate-400">{s.id}</span>
              </div>
              <div className="border-t border-slate-100 pt-2.5 text-xs text-slate-600 space-y-1">
                <p>Contact: {s.contactPerson}</p>
                <p className="font-mono">{s.phone}</p>
                <p>{s.email}</p>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <p className="text-xs text-slate-500">
                  Supplies: {s.categories.join(' · ')}
                </p>
                {onEmailSupplier && s.email && (
                  <button
                    type="button"
                    onClick={() => onEmailSupplier(s)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Email
                  </button>
                )}
              </div>
            </article>
          ))}
        </section>
      )}

      {/* Add Supplier Modal */}
      <Modal
        open={supModalOpen}
        onClose={() => setSupModalOpen(false)}
        title="Add Supplier"
        maxWidthClass="max-w-lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setSupModalOpen(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveSupplier}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
            >
              Save Supplier
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {supError && (
            <p className="sm:col-span-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {supError}
            </p>
          )}
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Company Name *
            </label>
            <input
              type="text"
              value={supName}
              onChange={(e) => setSupName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Contact Person
            </label>
            <input
              type="text"
              value={supContact}
              onChange={(e) => setSupContact(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
            <input
              type="text"
              value={supCity}
              onChange={(e) => setSupCity(e.target.value)}
              placeholder="Dar es Salaam / Nairobi"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
            <input
              type="text"
              value={supPhone}
              onChange={(e) => setSupPhone(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Payment Terms
            </label>
            <select
              value={supTerms}
              onChange={(e) => setSupTerms(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            >
              <option value="Cash on Delivery">Cash on Delivery</option>
              <option value="Net 15">Net 15</option>
              <option value="Net 30">Net 30</option>
              <option value="Net 45">Net 45</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              value={supEmail}
              onChange={(e) => setSupEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>
      </Modal>

      {/* New Purchase Order Modal */}
      <Modal
        open={poModalOpen}
        onClose={() => setPoModalOpen(false)}
        title="Create Purchase Order"
        subtitle="When marked Received, stock quantities and batch expiries update automatically."
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPoModalOpen(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSavePO}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
            >
              Submit Order
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {poError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {poError}
            </p>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Supplier *
              </label>
              <select
                value={poSupplierId}
                onChange={(e) => setPoSupplierId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Expected Delivery Date
              </label>
              <input
                type="date"
                value={poExpectedDate}
                onChange={(e) => setPoExpectedDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-900">Order Lines</p>
              <button
                type="button"
                onClick={() =>
                  setPoItems([
                    ...poItems,
                    {
                      medicineId: medicines[0]?.id ?? '',
                      quantity: 25,
                      batchNumber: `BT-${Math.floor(100 + Math.random() * 899)}`,
                      expiryDate: addDaysISO(450),
                    },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Add line
              </button>
            </div>
            {poItems.map((line, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-12 sm:items-center"
              >
                <div className="sm:col-span-5">
                  <select
                    value={line.medicineId}
                    onChange={(e) => {
                      const next = [...poItems];
                      next[idx] = { ...line, medicineId: e.target.value };
                      setPoItems(next);
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {medicines.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <input
                    type="number"
                    min={1}
                    value={line.quantity}
                    onChange={(e) => {
                      const next = [...poItems];
                      next[idx] = { ...line, quantity: Number(e.target.value) };
                      setPoItems(next);
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs tabular-nums"
                  />
                </div>
                <div className="sm:col-span-4">
                  <input
                    type="date"
                    value={line.expiryDate}
                    onChange={(e) => {
                      const next = [...poItems];
                      next[idx] = { ...line, expiryDate: e.target.value };
                      setPoItems(next);
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs"
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    aria-label="Remove order line"
                    onClick={() => setPoItems(poItems.filter((_, i) => i !== idx))}
                    className="p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <input
              type="text"
              value={poNotes}
              onChange={(e) => setPoNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
