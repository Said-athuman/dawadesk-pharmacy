import { Menu, Plus } from 'lucide-react';
import type { CurrencyCode, NavSection } from '../../types/pharmacy';

interface TopHeaderProps {
  activeSection: NavSection;
  pharmacyName: string;
  currency: CurrencyCode;
  onCurrencyChange: (currency: CurrencyCode) => void;
  onOpenMobileMenu: () => void;
  onQuickSale: () => void;
}

const SECTION_TITLES: Record<NavSection, string> = {
  overview: 'Overview',
  pos: 'Point of Sale',
  inventory: 'Inventory & Batches',
  prescriptions: 'Prescriptions',
  patients: 'Patients',
  suppliers: 'Suppliers & Purchase Orders',
  gmail: 'Gmail Inbox',
  reports: 'Financial Reports',
  settings: 'Settings',
};

const CURRENCIES: CurrencyCode[] = ['TZS', 'KES', 'USD'];

export function TopHeader({
  activeSection,
  pharmacyName,
  currency,
  onCurrencyChange,
  onOpenMobileMenu,
  onQuickSale,
}: TopHeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8 no-print">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <span className="hidden truncate text-slate-500 sm:inline">{pharmacyName}</span>
          <span className="hidden text-slate-300 sm:inline" aria-hidden="true">/</span>
          <h1 className="truncate font-display text-base font-semibold text-slate-900">
            {SECTION_TITLES[activeSection]}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <div
          className="flex items-center rounded-lg bg-slate-100 p-1"
          role="group"
          aria-label="Active currency"
        >
          {CURRENCIES.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => onCurrencyChange(code)}
              className={`rounded-md px-2.5 py-1 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                currency === code
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {code}
            </button>
          ))}
        </div>

        {activeSection !== 'pos' && (
          <button
            type="button"
            onClick={onQuickSale}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            New Sale
          </button>
        )}
      </div>
    </header>
  );
}
