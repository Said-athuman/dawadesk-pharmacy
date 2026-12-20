import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  ShoppingCart,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  Medicine,
  Patient,
  PharmacySettings,
  Prescription,
  PrescriptionItem,
  PrescriptionStatus,
} from '../../types/pharmacy';
import {
  formatDateShort,
  formatMoney,
  generateId,
  todayISO,
} from '../../lib/currency';
import { Modal } from '../ui/Modal';

interface PrescriptionsViewProps {
  prescriptions: Prescription[];
  patients: Patient[];
  medicines: Medicine[];
  settings: PharmacySettings;
  onAddPrescription: (rx: Prescription) => void;
  onUpdateStatus: (id: string, status: PrescriptionStatus) => void;
  onLoadToPOS: (rx: Prescription) => void;
}

const STATUS_FILTERS: ('All' | PrescriptionStatus)[] = [
  'All',
  'Pending',
  'Verified',
  'Dispensed',
  'Cancelled',
];

export function PrescriptionsView({
  prescriptions,
  patients,
  medicines,
  settings,
  onAddPrescription,
  onUpdateStatus,
  onLoadToPOS,
}: PrescriptionsViewProps) {
  const { currency, exchangeRates } = settings;
  const fmt = (tzs: number) => formatMoney(tzs, currency, exchangeRates);

  const [statusFilter, setStatusFilter] = useState<'All' | PrescriptionStatus>('All');
  const [modalOpen, setModalOpen] = useState(false);

  const [patientId, setPatientId] = useState(patients[0]?.id ?? '');
  const [prescriberName, setPrescriberName] = useState('');
  const [facility, setFacility] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<
    { medicineId: string; quantity: number; dosage: string }[]
  >([]);
  const [formError, setFormError] = useState('');

  const openModal = () => {
    setFormError('');
    setPatientId(patients[0]?.id ?? '');
    setPrescriberName('');
    setFacility('');
    setNotes('');
    setItems(
      medicines[0]
        ? [{ medicineId: medicines[0].id, quantity: 1, dosage: '1 tab · 2x daily · 7 days' }]
        : []
    );
    setModalOpen(true);
  };

  const filtered = useMemo(() => {
    const sorted = [...prescriptions].sort((a, b) => b.date.localeCompare(a.date));
    if (statusFilter === 'All') return sorted;
    return sorted.filter((rx) => rx.status === statusFilter);
  }, [prescriptions, statusFilter]);

  const handleSave = () => {
    const patient = patients.find((p) => p.id === patientId);
    if (!patient) {
      setFormError('Select a registered patient.');
      return;
    }
    if (!prescriberName.trim()) {
      setFormError('Prescribing doctor name is required.');
      return;
    }
    if (items.length === 0) {
      setFormError('Add at least one medicine line.');
      return;
    }

    const mappedItems: PrescriptionItem[] = items
      .map((line) => {
        const med = medicines.find((m) => m.id === line.medicineId);
        if (!med) return null;
        return {
          medicineId: med.id,
          medicineName: med.name,
          quantity: Math.max(1, Math.floor(line.quantity || 1)),
          dosage: line.dosage.trim() || 'As directed',
          unitPriceTZS: med.sellingPriceTZS,
        };
      })
      .filter((x): x is PrescriptionItem => x !== null);

    const nextSeq = String(501 + prescriptions.length).padStart(4, '0');
    const year = new Date().getFullYear();

    onAddPrescription({
      id: generateId('RX'),
      rxNumber: `RX-${year}-${nextSeq}`,
      patientId: patient.id,
      patientName: patient.fullName,
      prescriberName: prescriberName.trim(),
      facility: facility.trim() || 'Outpatient Clinic',
      date: todayISO(),
      status: 'Pending',
      notes: notes.trim(),
      items: mappedItems,
      updatedAt: todayISO(),
    });
    setModalOpen(false);
  };

  const statusTextStyle = (status: PrescriptionStatus) => {
    if (status === 'Dispensed') return 'text-teal-800';
    if (status === 'Verified') return 'text-sky-800';
    if (status === 'Cancelled') return 'text-slate-400';
    return 'text-amber-700';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === st
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          New Prescription
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <p className="text-sm text-slate-500">No prescriptions in this view.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map((rx) => {
            const patient = patients.find((p) => p.id === rx.patientId);
            const totalTZS = rx.items.reduce(
              (sum, i) => sum + i.quantity * i.unitPriceTZS,
              0
            );
            const canDispense = rx.status === 'Pending' || rx.status === 'Verified';

            return (
              <article
                key={rx.id}
                className="flex flex-col rounded-xl border border-slate-200 bg-white p-5"
              >
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {rx.rxNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateShort(rx.date)}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${statusTextStyle(rx.status)}`}>
                        {rx.status}
                      </span>
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-slate-900">
                      {rx.patientName}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {rx.prescriberName} · {rx.facility}
                    </p>
                  </div>
                  <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums shrink-0">
                    {fmt(totalTZS)}
                  </p>
                </div>

                {patient && patient.allergies.length > 0 && (
                  <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Patient allergy: {patient.allergies.join(', ')}
                  </p>
                )}

                <div className="mt-3 flex-1 divide-y divide-slate-100">
                  {rx.items.map((item, idx) => (
                    <div
                      key={`${rx.id}-${item.medicineId}-${idx}`}
                      className="flex items-start justify-between gap-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800">{item.medicineName}</p>
                        <p className="text-slate-500">{item.dosage}</p>
                      </div>
                      <span className="font-mono text-slate-600 tabular-nums shrink-0">
                        Qty {item.quantity}
                      </span>
                    </div>
                  ))}
                </div>

                {rx.notes && (
                  <p className="mt-2 border-t border-slate-100 pt-2.5 text-xs leading-relaxed text-slate-600">
                    {rx.notes}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3.5">
                  {rx.status === 'Pending' && (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(rx.id, 'Verified')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Verify Rx
                    </button>
                  )}
                  {canDispense && (
                    <>
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(rx.id, 'Cancelled')}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-700 whitespace-nowrap"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => onLoadToPOS(rx)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap"
                      >
                        <ShoppingCart className="h-3.5 w-3.5" />
                        Load to POS
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New Prescription"
        subtitle="Record a doctor's prescription for verification and POS dispensing."
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
            >
              Save Prescription
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {formError}
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Patient *
              </label>
              <select
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} ({p.insuranceProvider})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Prescribing Doctor *
              </label>
              <input
                type="text"
                value={prescriberName}
                onChange={(e) => setPrescriberName(e.target.value)}
                placeholder="e.g. Dr. Samuel Mushi"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Hospital / Clinic
              </label>
              <input
                type="text"
                value={facility}
                onChange={(e) => setFacility(e.target.value)}
                placeholder="e.g. Muhimbili Outpatient Clinic"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2.5 border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-900">Prescribed Medicines</p>
              <button
                type="button"
                onClick={() =>
                  setItems([
                    ...items,
                    {
                      medicineId: medicines[0]?.id ?? '',
                      quantity: 1,
                      dosage: '1 tab · 2x daily',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900"
              >
                <Plus className="h-3.5 w-3.5" />
                Add line
              </button>
            </div>

            {items.map((line, index) => (
              <div
                key={index}
                className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-12 sm:items-center"
              >
                <div className="sm:col-span-5">
                  <select
                    value={line.medicineId}
                    onChange={(e) => {
                      const next = [...items];
                      next[index] = { ...line, medicineId: e.target.value };
                      setItems(next);
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
                  >
                    {medicines.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.stock} left)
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
                      const next = [...items];
                      next[index] = { ...line, quantity: Number(e.target.value) };
                      setItems(next);
                    }}
                    aria-label="Quantity"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-4">
                  <input
                    type="text"
                    value={line.dosage}
                    onChange={(e) => {
                      const next = [...items];
                      next[index] = { ...line, dosage: e.target.value };
                      setItems(next);
                    }}
                    placeholder="Dosage instructions"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    aria-label="Remove line"
                    onClick={() => setItems(items.filter((_, i) => i !== index))}
                    className="rounded p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Pharmacist Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Counseling instructions, refill interval, allergy checks..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
