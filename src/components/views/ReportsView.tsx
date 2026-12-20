import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PharmacyState } from '../../types/pharmacy';
import {
  downloadCSV,
  formatMoney,
  fromTZS,
  todayISO,
} from '../../lib/currency';

interface ReportsViewProps {
  state: PharmacyState;
}

type RangeKey = 'today' | '7d' | '30d' | 'all';

export function ReportsView({ state }: ReportsViewProps) {
  const { settings, sales, medicines } = state;
  const { currency, exchangeRates } = settings;
  const fmt = (tzs: number) => formatMoney(tzs, currency, exchangeRates);

  const [range, setRange] = useState<RangeKey>('7d');

  const filteredSales = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return sales.filter((s) => {
      if (range === 'all') return true;
      const saleDate = new Date(s.createdAt);
      saleDate.setHours(0, 0, 0, 0);
      const diffDays = Math.floor(
        (now.getTime() - saleDate.getTime()) / (1000 * 60 * 60 * 24)
      );
      if (range === 'today') return diffDays === 0;
      if (range === '7d') return diffDays < 7;
      if (range === '30d') return diffDays < 30;
      return true;
    });
  }, [sales, range]);

  const grossRevenueTZS = filteredSales.reduce((s, x) => s + x.totalTZS, 0);
  const taxCollectedTZS = filteredSales.reduce((s, x) => s + x.taxTZS, 0);
  const cogsTZS = filteredSales.reduce(
    (sum, sale) =>
      sum + sale.items.reduce((is, i) => is + i.unitCostTZS * i.quantity, 0),
    0
  );
  const grossProfitTZS = grossRevenueTZS - taxCollectedTZS - cogsTZS;
  const marginPct =
    grossRevenueTZS > 0 ? (grossProfitTZS / grossRevenueTZS) * 100 : 0;
  const avgBasketTZS =
    filteredSales.length > 0 ? grossRevenueTZS / filteredSales.length : 0;

  // Revenue by payment method
  const paymentBreakdown = useMemo(() => {
    const map = new Map<string, { method: string; totalTZS: number; count: number }>();
    filteredSales.forEach((sale) => {
      const prev = map.get(sale.paymentMethod) ?? {
        method: sale.paymentMethod,
        totalTZS: 0,
        count: 0,
      };
      prev.totalTZS += sale.totalTZS;
      prev.count += 1;
      map.set(sale.paymentMethod, prev);
    });
    return Array.from(map.values()).sort((a, b) => b.totalTZS - a.totalTZS);
  }, [filteredSales]);

  // Revenue by category
  const categoryBreakdown = useMemo(() => {
    const medMap = new Map(medicines.map((m) => [m.id, m.category]));
    const catTotals = new Map<string, number>();
    filteredSales.forEach((sale) => {
      sale.items.forEach((item) => {
        const cat = medMap.get(item.medicineId) ?? 'General';
        catTotals.set(cat, (catTotals.get(cat) ?? 0) + item.lineTotalTZS);
      });
    });
    return Array.from(catTotals.entries())
      .map(([category, totalTZS]) => ({
        category,
        totalTZS,
        value: Number(
          fromTZS(totalTZS, currency, exchangeRates).toFixed(
            currency === 'USD' ? 2 : 0
          )
        ),
      }))
      .sort((a, b) => b.totalTZS - a.totalTZS);
  }, [filteredSales, medicines, currency, exchangeRates]);

  // Top selling medicines
  const topMedicines = useMemo(() => {
    const map = new Map<
      string,
      { name: string; sku: string; qty: number; revenueTZS: number; profitTZS: number }
    >();
    filteredSales.forEach((sale) => {
      sale.items.forEach((item) => {
        const prev = map.get(item.medicineId) ?? {
          name: item.medicineName,
          sku: item.sku,
          qty: 0,
          revenueTZS: 0,
          profitTZS: 0,
        };
        prev.qty += item.quantity;
        prev.revenueTZS += item.lineTotalTZS;
        prev.profitTZS += (item.unitPriceTZS - item.unitCostTZS) * item.quantity;
        map.set(item.medicineId, prev);
      });
    });
    return Array.from(map.values())
      .sort((a, b) => b.revenueTZS - a.revenueTZS)
      .slice(0, 8);
  }, [filteredSales]);

  const handleExportSalesCSV = () => {
    downloadCSV(
      `dawadesk-sales-report-${range}-${todayISO()}.csv`,
      [
        'Receipt Number',
        'Date',
        'Patient',
        'Payment Method',
        'Cashier',
        'Items Count',
        `Subtotal (${currency})`,
        `Discount (${currency})`,
        `Tax (${currency})`,
        `Total (${currency})`,
      ],
      filteredSales.map((s) => [
        s.receiptNumber,
        s.createdAt,
        s.patientName,
        s.paymentMethod,
        s.cashierName,
        s.items.reduce((sum, i) => sum + i.quantity, 0),
        Number(fromTZS(s.subtotalTZS, currency, exchangeRates).toFixed(currency === 'USD' ? 2 : 0)),
        Number(fromTZS(s.discountTZS, currency, exchangeRates).toFixed(currency === 'USD' ? 2 : 0)),
        Number(fromTZS(s.taxTZS, currency, exchangeRates).toFixed(currency === 'USD' ? 2 : 0)),
        Number(fromTZS(s.totalTZS, currency, exchangeRates).toFixed(currency === 'USD' ? 2 : 0)),
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center rounded-lg bg-slate-200/70 p-1">
          {(
            [
              ['today', 'Today'],
              ['7d', 'Last 7 Days'],
              ['30d', 'Last 30 Days'],
              ['all', 'All Time'],
            ] as [RangeKey, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                range === key
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExportSalesCSV}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          Download CSV
        </button>
      </div>

      {/* Financial Summary Strip */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="p-5 sm:border-b sm:border-r lg:border-b-0 lg:border-r-0 border-slate-200">
          <p className="text-xs font-medium text-slate-500">Gross Revenue</p>
          <p className="mt-2 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {fmt(grossRevenueTZS)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {filteredSales.length} receipts issued
          </p>
        </div>
        <div className="p-5 sm:border-b lg:border-b-0 border-slate-200">
          <p className="text-xs font-medium text-slate-500">Cost of Goods Sold</p>
          <p className="mt-2 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {fmt(cogsTZS)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Wholesale unit cost</p>
        </div>
        <div className="p-5 sm:border-r lg:border-r-0 border-slate-200">
          <p className="text-xs font-medium text-slate-500">Estimated Gross Profit</p>
          <p className="mt-2 font-mono text-xl font-semibold text-teal-800 tabular-nums">
            {fmt(grossProfitTZS)}
          </p>
          <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
            {marginPct.toFixed(1)}% gross margin
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Average Basket Size</p>
          <p className="mt-2 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {fmt(avgBasketTZS)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Tax collected: {fmt(taxCollectedTZS)}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Category Revenue Chart */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-7">
          <h2 className="text-sm font-semibold text-slate-900">
            Revenue by Category ({currency})
          </h2>
          <p className="mt-0.5 mb-5 text-xs text-slate-500">
            Sales distribution across therapeutic classes
          </p>
          {categoryBreakdown.length === 0 ? (
            <div className="flex h-60 items-center justify-center text-xs text-slate-500">
              No sales data in the selected date range.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryBreakdown}
                  layout="vertical"
                  margin={{ top: 0, right: 16, left: 10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                  <XAxis
                    type="number"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748b', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                    tickFormatter={(val: number) =>
                      val >= 1000 ? `${Math.round(val / 1000)}k` : String(val)
                    }
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={110}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#334155', fontSize: 12 }}
                  />
                  <Tooltip
                    cursor={{ fill: '#f1f5f9' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const row = payload[0].payload as (typeof categoryBreakdown)[number];
                      return (
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm">
                          <p className="text-xs font-medium text-slate-900">{row.category}</p>
                          <p className="font-mono text-xs font-semibold text-teal-800 tabular-nums">
                            {fmt(row.totalTZS)}
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="value" fill="#0f766e" radius={[0, 4, 4, 0]} barSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Payment Method Breakdown */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-5">
          <h2 className="text-sm font-semibold text-slate-900">Payment Methods</h2>
          <p className="mt-0.5 mb-5 text-xs text-slate-500">
            Share of revenue by settlement channel
          </p>
          {paymentBreakdown.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500">
              No transactions recorded for this period.
            </p>
          ) : (
            <div className="space-y-4">
              {paymentBreakdown.map((row) => {
                const pct =
                  grossRevenueTZS > 0 ? (row.totalTZS / grossRevenueTZS) * 100 : 0;
                return (
                  <div key={row.method}>
                    <div className="flex items-baseline justify-between text-xs mb-1.5">
                      <span className="font-medium text-slate-800">
                        {row.method}{' '}
                        <span className="font-mono text-slate-400 tabular-nums">
                          ({row.count})
                        </span>
                      </span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {fmt(row.totalTZS)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-teal-700"
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                    <p className="mt-1 text-right font-mono text-[11px] text-slate-500 tabular-nums">
                      {pct.toFixed(1)}%
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Top-Selling Medicines */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-900">Top-Selling Medicines</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-6 py-3">Medicine</th>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3 text-right">Units Sold</th>
                <th className="px-4 py-3 text-right">Revenue ({currency})</th>
                <th className="px-6 py-3 text-right">Est. Profit ({currency})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {topMedicines.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-xs text-slate-500">
                    No sales recorded for the selected range.
                  </td>
                </tr>
              ) : (
                topMedicines.map((row) => (
                  <tr key={row.sku} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3 font-medium text-slate-900">{row.name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{row.sku}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {row.qty}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {fmt(row.revenueTZS)}
                    </td>
                    <td className="px-6 py-3 text-right font-mono text-xs font-semibold text-teal-800 tabular-nums">
                      {fmt(row.profitTZS)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
