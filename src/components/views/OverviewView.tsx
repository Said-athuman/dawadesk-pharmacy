import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Receipt,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  Medicine,
  NavSection,
  PharmacyState,
  Sale,
} from '../../types/pharmacy';
import {
  daysUntilExpiry,
  formatDateShort,
  formatDateTime,
  formatMoney,
  fromTZS,
  getExpiryState,
  getStockState,
  todayISO,
} from '../../lib/currency';

interface OverviewViewProps {
  state: PharmacyState;
  onNavigate: (section: NavSection) => void;
  onViewReceipt: (sale: Sale) => void;
  onQuickRestock: (medicine: Medicine) => void;
}

export function OverviewView({
  state,
  onNavigate,
  onViewReceipt,
  onQuickRestock,
}: OverviewViewProps) {
  const { settings, medicines, prescriptions, sales } = state;
  const { currency, exchangeRates } = settings;
  const fmt = (tzs: number, compact = false) =>
    formatMoney(tzs, currency, exchangeRates, { compact });

  const today = todayISO();
  const todaySales = sales.filter((s) => s.createdAt.slice(0, 10) === today);
  const todayRevenueTZS = todaySales.reduce((sum, s) => sum + s.totalTZS, 0);
  const openRx = prescriptions.filter(
    (rx) => rx.status === 'Pending' || rx.status === 'Verified'
  );
  const lowOrOut = medicines.filter((m) => getStockState(m) !== 'in-stock');
  const expiringOrExpired = medicines.filter(
    (m) => getExpiryState(m.expiryDate) !== 'healthy'
  );
  const expiredCount = medicines.filter(
    (m) => getExpiryState(m.expiryDate) === 'expired'
  ).length;

  // Build 7-day sales revenue dataset
  const chartData = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });
    const daySales = sales.filter((s) => s.createdAt.slice(0, 10) === key);
    const totalTZS = daySales.reduce((sum, s) => sum + s.totalTZS, 0);
    return {
      date: key,
      label,
      totalTZS,
      value: Number(fromTZS(totalTZS, currency, exchangeRates).toFixed(currency === 'USD' ? 2 : 0)),
      orders: daySales.length,
    };
  });

  const sevenDayRevenueTZS = chartData.reduce((sum, d) => sum + d.totalTZS, 0);

  const urgentItems = [...medicines]
    .filter((m) => getExpiryState(m.expiryDate) !== 'healthy' || getStockState(m) !== 'in-stock')
    .sort((a, b) => {
      const score = (m: Medicine) => {
        if (getExpiryState(m.expiryDate) === 'expired') return 0;
        if (getStockState(m) === 'out-of-stock') return 1;
        if (daysUntilExpiry(m.expiryDate) <= 30) return 2;
        if (getStockState(m) === 'low-stock') return 3;
        return 4;
      };
      return score(a) - score(b);
    })
    .slice(0, 6);

  const recentSales = [...sales]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 6);

  return (
    <div className="space-y-6">
      {/* KPI strip: single hairline-divided row */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className="p-5 text-left transition-colors hover:bg-slate-50/80 sm:border-b sm:border-slate-200 lg:border-b-0 sm:border-r lg:border-r-0"
        >
          <p className="text-xs font-medium text-slate-500">Today&apos;s Revenue</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {fmt(todayRevenueTZS)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {todaySales.length} {todaySales.length === 1 ? 'sale' : 'sales'} recorded today
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('prescriptions')}
          className="p-5 text-left transition-colors hover:bg-slate-50/80 sm:border-b sm:border-slate-200 lg:border-b-0"
        >
          <p className="text-xs font-medium text-slate-500">Open Prescriptions</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {openRx.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Ready for verification or dispensing
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className="p-5 text-left transition-colors hover:bg-slate-50/80 sm:border-r sm:border-slate-200 lg:border-r-0"
        >
          <p className="text-xs font-medium text-slate-500">Low / Out of Stock</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums ${
              lowOrOut.length > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {lowOrOut.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Out of {medicines.length} tracked products
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className="p-5 text-left transition-colors hover:bg-slate-50/80"
        >
          <p className="text-xs font-medium text-slate-500">Expiry Alerts (90 days)</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums ${
              expiredCount > 0
                ? 'text-red-700'
                : expiringOrExpired.length > 0
                ? 'text-amber-700'
                : 'text-slate-900'
            }`}
          >
            {expiringOrExpired.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {expiredCount > 0
              ? `${expiredCount} expired batch needs quarantine`
              : 'No expired batches on shelf'}
          </p>
        </button>
      </section>

      {/* Main split: 7-day chart + Urgent Stock & Expiry */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                7-Day Sales Revenue
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Gross receipts displayed in {currency}
              </p>
            </div>
            <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {fmt(sevenDayRevenueTZS)}
            </p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={68}
                  tick={{ fill: '#64748b', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  tickFormatter={(val: number) => {
                    if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
                    if (val >= 1_000) return `${Math.round(val / 1_000)}k`;
                    return String(val);
                  }}
                />
                <Tooltip
                  cursor={{ fill: '#f1f5f9' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload as (typeof chartData)[number];
                    return (
                      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm">
                        <p className="text-xs font-medium text-slate-900">{row.label}</p>
                        <p className="mt-0.5 font-mono text-xs font-semibold text-teal-800 tabular-nums">
                          {fmt(row.totalTZS)}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {row.orders} {row.orders === 1 ? 'transaction' : 'transactions'}
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="value" fill="#0f766e" radius={[4, 4, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-6 xl:col-span-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Urgent Inventory Actions
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Expired batches, low stock, and near-expiry items
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {urgentItems.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-slate-200 p-6 text-center">
              <p className="text-xs text-slate-500">
                All tracked stock levels and expiry dates are healthy.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {urgentItems.map((med) => {
                const expState = getExpiryState(med.expiryDate);
                const stockState = getStockState(med);
                const days = daysUntilExpiry(med.expiryDate);
                return (
                  <div
                    key={med.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {med.name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        {expState === 'expired' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-red-700">
                            <AlertTriangle className="h-3 w-3" />
                            Expired {formatDateShort(med.expiryDate)}
                          </span>
                        ) : expState === 'expiring-soon' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                            <Clock className="h-3 w-3" />
                            Expires in {days}d
                          </span>
                        ) : null}
                        {stockState === 'out-of-stock' ? (
                          <span className="font-medium text-red-700">Out of stock</span>
                        ) : stockState === 'low-stock' ? (
                          <span className="font-mono text-amber-700 tabular-nums">
                            {med.stock} left (min {med.reorderLevel})
                          </span>
                        ) : (
                          <span className="font-mono text-slate-500 tabular-nums">
                            {med.stock} in stock
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onQuickRestock(med)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
                    >
                      Restock
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Recent Sales Table */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Recent Transactions</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Latest completed sales and dispensed prescriptions
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
          >
            Open POS
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {recentSales.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-500">No sales recorded yet.</p>
            <button
              type="button"
              onClick={() => onNavigate('pos')}
              className="mt-3 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
            >
              Record First Sale
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-6 py-3">Receipt</th>
                  <th className="px-4 py-3">Date & Time</th>
                  <th className="px-4 py-3">Patient / Customer</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Items</th>
                  <th className="px-4 py-3 text-right">Total ({currency})</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentSales.map((sale) => (
                  <tr key={sale.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-6 py-3 font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                      {sale.receiptNumber}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTime(sale.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-slate-800">
                      <span>{sale.patientName}</span>
                      {sale.rxNumber && (
                        <span className="ml-2 font-mono text-xs text-teal-700">
                          · {sale.rxNumber}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {sale.paymentMethod}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {sale.items.reduce((s, i) => s + i.quantity, 0)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {fmt(sale.totalTZS)}
                    </td>
                    <td className="px-6 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onViewReceipt(sale)}
                        className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-teal-700 transition-colors hover:bg-teal-50"
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        Receipt
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
