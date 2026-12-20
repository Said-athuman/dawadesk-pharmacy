import { Mail, Printer, X } from 'lucide-react';
import type { PharmacySettings, Sale } from '../../types/pharmacy';
import { formatDateTime, formatMoney } from '../../lib/currency';

interface ReceiptModalProps {
  sale: Sale | null;
  settings: PharmacySettings;
  onClose: () => void;
  onEmailReceipt?: (sale: Sale) => void;
}

export function ReceiptModal({
  sale,
  settings,
  onClose,
  onEmailReceipt,
}: ReceiptModalProps) {
  if (!sale) return null;

  const { currency, exchangeRates } = settings;
  const fmt = (amountTZS: number) => formatMoney(amountTZS, currency, exchangeRates);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sale Receipt"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 no-print">
          <h2 className="text-sm font-semibold text-slate-900">Sale Receipt</h2>
          <div className="flex items-center gap-2">
            {onEmailReceipt && (
              <button
                type="button"
                onClick={() => {
                  onEmailReceipt(sale);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Mail className="h-3.5 w-3.5" />
                Email
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Receipt
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-5">
          <div
            id="printable-receipt"
            className="mx-auto w-full rounded-lg border border-dashed border-slate-300 bg-white p-5 text-slate-900"
          >
            <div className="border-b border-dashed border-slate-300 pb-4 text-center">
              <h3 className="text-base font-bold tracking-tight text-slate-900">
                {settings.pharmacyName}
              </h3>
              <p className="mt-1 text-xs text-slate-600">{settings.address}</p>
              <p className="text-xs text-slate-600">
                Tel: {settings.phone} · Lic: {settings.licenseNumber}
              </p>
            </div>

            <div className="space-y-1 border-b border-dashed border-slate-300 py-3 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Receipt No.</span>
                <span className="font-mono font-medium tabular-nums">{sale.receiptNumber}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Date & Time</span>
                <span className="font-mono tabular-nums">{formatDateTime(sale.createdAt)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Patient</span>
                <span className="font-medium">{sale.patientName}</span>
              </div>
              {sale.rxNumber && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Prescription</span>
                  <span className="font-mono tabular-nums">{sale.rxNumber}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Payment</span>
                <span>{sale.paymentMethod}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Served by</span>
                <span>{sale.cashierName}</span>
              </div>
            </div>

            <div className="border-b border-dashed border-slate-300 py-3">
              <div className="mb-2 flex justify-between text-[11px] font-medium text-slate-500">
                <span>Item / Qty</span>
                <span>Amount</span>
              </div>
              <div className="space-y-2.5">
                {sale.items.map((item) => (
                  <div key={`${item.medicineId}-${item.batchNumber}`} className="flex justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">{item.medicineName}</p>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {item.quantity} × {fmt(item.unitPriceTZS)} · Batch {item.batchNumber}
                      </p>
                    </div>
                    <span className="font-mono font-medium tabular-nums shrink-0">
                      {fmt(item.lineTotalTZS)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 border-b border-dashed border-slate-300 py-3 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Subtotal</span>
                <span className="font-mono tabular-nums">{fmt(sale.subtotalTZS)}</span>
              </div>
              {sale.discountTZS > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Discount ({sale.discountPercent}%)</span>
                  <span className="font-mono tabular-nums">-{fmt(sale.discountTZS)}</span>
                </div>
              )}
              {sale.taxTZS > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Tax ({sale.taxRatePercent}%)</span>
                  <span className="font-mono tabular-nums">{fmt(sale.taxTZS)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                <span>Total ({currency})</span>
                <span className="font-mono tabular-nums">{fmt(sale.totalTZS)}</span>
              </div>
              {currency !== 'TZS' && (
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>Base equivalent</span>
                  <span className="font-mono tabular-nums">
                    {formatMoney(sale.totalTZS, 'TZS', exchangeRates)}
                  </span>
                </div>
              )}
              {sale.paymentMethod === 'Cash' && sale.tenderedTZS > 0 && (
                <>
                  <div className="flex justify-between pt-1 text-xs">
                    <span className="text-slate-500">Tendered</span>
                    <span className="font-mono tabular-nums">{fmt(sale.tenderedTZS)}</span>
                  </div>
                  <div className="flex justify-between text-xs font-medium text-teal-800">
                    <span>Change</span>
                    <span className="font-mono tabular-nums">{fmt(sale.changeTZS)}</span>
                  </div>
                </>
              )}
            </div>

            <p className="pt-3 text-center text-[11px] leading-relaxed text-slate-500">
              {settings.receiptFooter}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
