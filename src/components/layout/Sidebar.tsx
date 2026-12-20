import {
  BarChart3,
  ClipboardList,
  Cross,
  LayoutDashboard,
  Mail,
  Package,
  Settings,
  ShoppingCart,
  Truck,
  Users,
  X,
} from 'lucide-react';
import type { NavSection, PharmacySettings } from '../../types/pharmacy';

interface SidebarProps {
  activeSection: NavSection;
  onSelect: (section: NavSection) => void;
  settings: PharmacySettings;
  pendingRxCount: number;
  lowStockCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavGroup {
  label: string;
  items: {
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    counter?: number;
  }[];
}

export function Sidebar({
  activeSection,
  onSelect,
  settings,
  pendingRxCount,
  lowStockCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const groups: NavGroup[] = [
    {
      label: 'Operations',
      items: [
        { id: 'overview', label: 'Overview', icon: LayoutDashboard },
        { id: 'pos', label: 'Point of Sale', icon: ShoppingCart },
        {
          id: 'inventory',
          label: 'Inventory',
          icon: Package,
          counter: lowStockCount > 0 ? lowStockCount : undefined,
        },
        {
          id: 'prescriptions',
          label: 'Prescriptions',
          icon: ClipboardList,
          counter: pendingRxCount > 0 ? pendingRxCount : undefined,
        },
      ],
    },
    {
      label: 'Records & Supply',
      items: [
        { id: 'patients', label: 'Patients', icon: Users },
        { id: 'suppliers', label: 'Suppliers & Orders', icon: Truck },
        { id: 'gmail', label: 'Gmail', icon: Mail },
        { id: 'reports', label: 'Reports', icon: BarChart3 },
      ],
    },
    {
      label: 'System',
      items: [{ id: 'settings', label: 'Settings', icon: Settings }],
    },
  ];

  const initials = settings.activeStaffName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase();

  const content = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
        <button
          type="button"
          onClick={() => {
            onSelect('overview');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
            <Cross className="h-4 w-4 stroke-[2.6]" />
          </span>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            DawaDesk
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Main navigation">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="px-3 mb-2 text-[11px] font-medium text-slate-400">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item.id);
                      onCloseMobile();
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-teal-50 text-teal-800'
                        : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-teal-700' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.counter !== undefined && (
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          active ? 'text-teal-700' : 'text-slate-400'
                        }`}
                      >
                        {item.counter}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-200 p-4">
        <button
          type="button"
          onClick={() => {
            onSelect('settings');
            onCloseMobile();
          }}
          className="flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-slate-50"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-semibold text-white">
            {initials || 'PH'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-slate-900">
              {settings.activeStaffName}
            </p>
            <p className="truncate text-[11px] text-slate-500">
              {settings.activeRole} · {settings.currency}
            </p>
          </div>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64 no-print">
        {content}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full shadow-xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
