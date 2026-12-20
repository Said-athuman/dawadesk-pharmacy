import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  Patient,
  PharmacySettings,
  Prescription,
  Sale,
} from '../../types/pharmacy';
import {
  formatDateShort,
  formatDateTime,
  formatMoney,
  generateId,
  todayISO,
} from '../../lib/currency';
import { Modal } from '../ui/Modal';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface PatientsViewProps {
  patients: Patient[];
  prescriptions: Prescription[];
  sales: Sale[];
  settings: PharmacySettings;
  onAddPatient: (patient: Patient) => void;
  onUpdatePatient: (patient: Patient) => void;
  onDeletePatient: (id: string) => void;
  onViewReceipt: (sale: Sale) => void;
}

interface PatientForm {
  id?: string;
  fullName: string;
  phone: string;
  age: string;
  gender: Patient['gender'];
  address: string;
  insuranceProvider: string;
  insuranceMemberId: string;
  allergiesInput: string;
  notes: string;
}

export function PatientsView({
  patients,
  prescriptions,
  sales,
  settings,
  onAddPatient,
  onUpdatePatient,
  onDeletePatient,
  onViewReceipt,
}: PatientsViewProps) {
  const { currency, exchangeRates } = settings;
  const fmt = (tzs: number) => formatMoney(tzs, currency, exchangeRates);

  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(patients[0]?.id ?? '');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<PatientForm | null>(null);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Patient | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patients.filter((p) => {
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.insuranceProvider.toLowerCase().includes(q) ||
        p.insuranceMemberId.toLowerCase().includes(q)
      );
    });
  }, [patients, search]);

  const selected =
    patients.find((p) => p.id === selectedId) ?? filtered[0] ?? null;

  const selectedRx = selected
    ? prescriptions.filter((r) => r.patientId === selected.id)
    : [];
  const selectedSales = selected
    ? sales
        .filter((s) => s.patientId === selected.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    : [];

  const openAdd = () => {
    setFormError('');
    setForm({
      fullName: '',
      phone: '',
      age: '30',
      gender: 'Female',
      address: '',
      insuranceProvider: 'Cash / Self-Pay',
      insuranceMemberId: '',
      allergiesInput: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (p: Patient) => {
    setFormError('');
    setForm({
      id: p.id,
      fullName: p.fullName,
      phone: p.phone,
      age: String(p.age),
      gender: p.gender,
      address: p.address,
      insuranceProvider: p.insuranceProvider,
      insuranceMemberId: p.insuranceMemberId,
      allergiesInput: p.allergies.join(', '),
      notes: p.notes,
    });
    setModalOpen(true);
  };

  const handleSave = () => {
    if (!form) return;
    if (!form.fullName.trim()) {
      setFormError('Patient full name is required.');
      return;
    }
    const payload: Patient = {
      id: form.id ?? generateId('PAT'),
      fullName: form.fullName.trim(),
      phone: form.phone.trim(),
      age: Math.max(0, Math.floor(Number(form.age) || 0)),
      gender: form.gender,
      address: form.address.trim(),
      insuranceProvider: form.insuranceProvider.trim() || 'Cash / Self-Pay',
      insuranceMemberId: form.insuranceMemberId.trim(),
      allergies: form.allergiesInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      notes: form.notes.trim(),
      createdAt: form.id
        ? patients.find((p) => p.id === form.id)?.createdAt ?? todayISO()
        : todayISO(),
    };
    if (form.id) {
      onUpdatePatient(payload);
    } else {
      onAddPatient(payload);
      setSelectedId(payload.id);
    }
    setModalOpen(false);
    setForm(null);
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Patient Directory */}
      <section className="flex flex-col rounded-xl border border-slate-200 bg-white xl:col-span-5">
        <div className="space-y-3 border-b border-slate-200 p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Patient Registry ({patients.length})
            </h2>
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Patient
            </button>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, insurance..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">
              No patients match your search.
            </p>
          ) : (
            filtered.map((p) => {
              const isSelected = selected?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={`flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left transition-colors ${
                    isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50/80'
                  }`}
                >
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-medium ${
                        isSelected ? 'text-teal-900' : 'text-slate-900'
                      }`}
                    >
                      {p.fullName}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {p.gender} · {p.age} yrs · {p.insuranceProvider}
                    </p>
                    {p.allergies.length > 0 && (
                      <p className="mt-1 text-[11px] font-medium text-red-700">
                        Allergy: {p.allergies.join(', ')}
                      </p>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                    {p.phone}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Patient Profile & History */}
      <section className="rounded-xl border border-slate-200 bg-white xl:col-span-7">
        {!selected ? (
          <div className="flex h-full min-h-[280px] items-center justify-center p-8 text-sm text-slate-500">
            Select a patient to view profile, allergies, and dispensing history.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            <div className="flex flex-wrap items-start justify-between gap-4 p-6">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  {selected.fullName}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {selected.gender} · {selected.age} years · Registered{' '}
                  {formatDateShort(selected.createdAt)}
                </p>
                <div className="mt-3 grid grid-cols-1 gap-x-8 gap-y-1.5 text-xs sm:grid-cols-2">
                  <p className="text-slate-600">
                    <span className="text-slate-400">Phone:</span> {selected.phone || '—'}
                  </p>
                  <p className="text-slate-600">
                    <span className="text-slate-400">Insurance:</span>{' '}
                    {selected.insuranceProvider}
                    {selected.insuranceMemberId ? ` (${selected.insuranceMemberId})` : ''}
                  </p>
                  <p className="text-slate-600 sm:col-span-2">
                    <span className="text-slate-400">Address:</span>{' '}
                    {selected.address || '—'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(selected)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(selected)}
                  aria-label="Delete patient"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-3">
              <h3 className="text-xs font-semibold text-slate-900">
                Allergies & Clinical Notes
              </h3>
              {selected.allergies.length > 0 ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Recorded allergies: {selected.allergies.join(', ')}
                </p>
              ) : (
                <p className="text-xs text-slate-500">No known drug allergies recorded.</p>
              )}
              {selected.notes && (
                <p className="text-xs leading-relaxed text-slate-600">{selected.notes}</p>
              )}
            </div>

            <div className="p-6">
              <h3 className="text-xs font-semibold text-slate-900 mb-3">
                Prescription History ({selectedRx.length})
              </h3>
              {selectedRx.length === 0 ? (
                <p className="text-xs text-slate-500">No prescriptions recorded for this patient.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {selectedRx.map((rx) => (
                    <div key={rx.id} className="flex items-start justify-between gap-3 py-2.5 text-xs">
                      <div>
                        <p className="font-mono font-medium text-slate-900">
                          {rx.rxNumber} · <span className="font-sans text-slate-500">{rx.status}</span>
                        </p>
                        <p className="text-slate-500">
                          {rx.items.map((i) => i.medicineName).join(', ')}
                        </p>
                      </div>
                      <span className="font-mono text-slate-500 tabular-nums shrink-0">
                        {formatDateShort(rx.date)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-6">
              <h3 className="text-xs font-semibold text-slate-900 mb-3">
                Purchase History ({selectedSales.length})
              </h3>
              {selectedSales.length === 0 ? (
                <p className="text-xs text-slate-500">No purchases recorded for this patient.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {selectedSales.map((sale) => (
                    <div key={sale.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div>
                        <p className="font-mono font-medium text-slate-900">
                          {sale.receiptNumber}
                        </p>
                        <p className="text-slate-500">
                          {formatDateTime(sale.createdAt)} · {sale.paymentMethod}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {fmt(sale.totalTZS)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onViewReceipt(sale)}
                          className="font-medium text-teal-700 hover:underline"
                        >
                          Receipt
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      <Modal
        open={modalOpen && form !== null}
        onClose={() => {
          setModalOpen(false);
          setForm(null);
        }}
        title={form?.id ? 'Edit Patient Record' : 'Register New Patient'}
        maxWidthClass="max-w-lg"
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
              onClick={handleSave}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
            >
              {form?.id ? 'Save Changes' : 'Register Patient'}
            </button>
          </>
        }
      >
        {form && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {formError && (
              <p className="sm:col-span-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {formError}
              </p>
            )}
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+255 7..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Age</label>
                <input
                  type="number"
                  min={0}
                  value={form.age}
                  onChange={(e) => setForm({ ...form, age: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Gender</label>
                <select
                  value={form.gender}
                  onChange={(e) =>
                    setForm({ ...form, gender: e.target.value as Patient['gender'] })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm focus:border-teal-600 focus:outline-none"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Insurance Provider
              </label>
              <select
                value={form.insuranceProvider}
                onChange={(e) =>
                  setForm({ ...form, insuranceProvider: e.target.value })
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              >
                <option value="Cash / Self-Pay">Cash / Self-Pay</option>
                <option value="NHIF">NHIF</option>
                <option value="Jubilee Health">Jubilee Health</option>
                <option value="AAR Insurance">AAR Insurance</option>
                <option value="Strategis Insurance">Strategis Insurance</option>
                <option value="SHA / Social Health">SHA / Social Health</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Member ID
              </label>
              <input
                type="text"
                value={form.insuranceMemberId}
                onChange={(e) =>
                  setForm({ ...form, insuranceMemberId: e.target.value })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Address
              </label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Known Allergies (comma-separated)
              </label>
              <input
                type="text"
                value={form.allergiesInput}
                onChange={(e) =>
                  setForm({ ...form, allergiesInput: e.target.value })
                }
                placeholder="e.g. Penicillin, Sulfa drugs"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Clinical Notes
              </label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Patient"
        message={
          deleteTarget
            ? `Delete ${deleteTarget.fullName}'s profile? Existing sale receipts will be preserved.`
            : ''
        }
        confirmLabel="Delete"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDeletePatient(deleteTarget.id);
        }}
      />
    </div>
  );
}
