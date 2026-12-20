import { useEffect, useState } from 'react';
import { Download, RotateCcw, Trash2 } from 'lucide-react';
import type {
  CurrencyCode,
  PharmacySettings,
  PharmacyState,
  StaffRole,
} from '../../types/pharmacy';
import { formatMoney } from '../../lib/currency';
import { exportStateBackup } from '../../lib/storage';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface SettingsViewProps {
  state: PharmacyState;
  onSaveSettings: (settings: PharmacySettings) => void;
  onResetSampleData: () => void;
  onClearAllData: () => void;
}

const CURRENCIES: CurrencyCode[] = ['TZS', 'KES', 'USD'];
const ROLES: StaffRole[] = ['Admin', 'Pharmacist', 'Cashier'];

export function SettingsView({
  state,
  onSaveSettings,
  onResetSampleData,
  onClearAllData,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<PharmacySettings>(state.settings);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    setDraft((prev) => ({ ...prev, currency: state.settings.currency }));
  }, [state.settings.currency]);

  const handleSave = () => {
    const cleanRates = {
      KES: Math.max(1, Number(draft.exchangeRates.KES) || 20),
      USD: Math.max(1, Number(draft.exchangeRates.USD) || 2600),
    };
    onSaveSettings({
      ...draft,
      exchangeRates: cleanRates,
      taxRatePercent: Math.min(50, Math.max(0, Number(draft.taxRatePercent) || 0)),
      lowStockThresholdDefault: Math.max(
        1,
        Math.floor(Number(draft.lowStockThresholdDefault) || 20)
      ),
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <div className="max-w-4xl space-y-6">
      {/* Pharmacy Profile */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Pharmacy Profile</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Printed on customer receipts and financial exports.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Pharmacy Name
            </label>
            <input
              type="text"
              value={draft.pharmacyName}
              onChange={(e) => setDraft({ ...draft, pharmacyName: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              License / Registration No.
            </label>
            <input
              type="text"
              value={draft.licenseNumber}
              onChange={(e) => setDraft({ ...draft, licenseNumber: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Street Address & City
            </label>
            <input
              type="text"
              value={draft.address}
              onChange={(e) => setDraft({ ...draft, address: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
            <input
              type="text"
              value={draft.phone}
              onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              value={draft.email}
              onChange={(e) => setDraft({ ...draft, email: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Active Staff Name
            </label>
            <input
              type="text"
              value={draft.activeStaffName}
              onChange={(e) => setDraft({ ...draft, activeStaffName: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Active Staff Role
            </label>
            <select
              value={draft.activeRole}
              onChange={(e) =>
                setDraft({ ...draft, activeRole: e.target.value as StaffRole })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Receipt Footer Note
            </label>
            <textarea
              rows={2}
              value={draft.receiptFooter}
              onChange={(e) => setDraft({ ...draft, receiptFooter: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Multi-Currency & Tax */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Currency & Exchange Rates (TZS / KES / USD)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Base inventory prices are stored in TZS. Switching currencies recalculates all displays, carts, and reports instantly.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Default Display Currency
            </label>
            <select
              value={draft.currency}
              onChange={(e) =>
                setDraft({ ...draft, currency: e.target.value as CurrencyCode })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              1 KES in TZS
            </label>
            <input
              type="number"
              min={1}
              step="0.5"
              value={draft.exchangeRates.KES}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  exchangeRates: {
                    ...draft.exchangeRates,
                    KES: Number(e.target.value),
                  },
                })
              }
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              1 USD in TZS
            </label>
            <input
              type="number"
              min={1}
              step="10"
              value={draft.exchangeRates.USD}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  exchangeRates: {
                    ...draft.exchangeRates,
                    USD: Number(e.target.value),
                  },
                })
              }
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-4 text-xs sm:grid-cols-3">
          {CURRENCIES.map((c) => (
            <div key={c}>
              <p className="text-slate-500">Sample TZS 10,000 in {c}</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {formatMoney(10000, c, draft.exchangeRates)}
              </p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Sales Tax / VAT Rate (%)
            </label>
            <input
              type="number"
              min={0}
              max={50}
              step="0.5"
              value={draft.taxRatePercent}
              onChange={(e) =>
                setDraft({ ...draft, taxRatePercent: Number(e.target.value) })
              }
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Default Low-Stock Alert Threshold
            </label>
            <input
              type="number"
              min={1}
              value={draft.lowStockThresholdDefault}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  lowStockThresholdDefault: Number(e.target.value),
                })
              }
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
          {savedNotice && (
            <span className="text-xs font-medium text-teal-700">
              Settings saved
            </span>
          )}
          <button
            type="button"
            onClick={handleSave}
            className="rounded-lg bg-teal-700 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800"
          >
            Save Settings
          </button>
        </div>
      </section>

      {/* Local Data & Backup */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Data Storage & Backups</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            All records are persisted locally in your browser. Download JSON backups regularly for safekeeping.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => exportStateBackup(state)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON Backup
          </button>
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restore Demo Data
          </button>
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear All Records
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmReset}
        title="Restore Demo Data"
        message="This will replace your current records with the initial sample pharmacy catalog, patients, prescriptions, and sales history."
        confirmLabel="Restore Demo Data"
        onCancel={() => setConfirmReset(false)}
        onConfirm={onResetSampleData}
      />

      <ConfirmDialog
        open={confirmClear}
        title="Clear All Records"
        message="This will permanently delete all medicines, sales, prescriptions, patients, suppliers, and purchase orders saved in this browser. Your store settings will be kept."
        confirmLabel="Clear Everything"
        danger
        onCancel={() => setConfirmClear(false)}
        onConfirm={onClearAllData}
      />
    </div>
  );
}
