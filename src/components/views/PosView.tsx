import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Medicine,
  MedicineCategory,
  Patient,
  PaymentMethod,
  PharmacySettings,
  Prescription,
  Sale,
} from '../../types/pharmacy';
import {
  formatMoney,
  formatPlainInputAmount,
  fromTZS,
  generateId,
  getExpiryState,
  getStockState,
  toTZS,
} from '../../lib/currency';

export interface CartItem {
  medicineId: string;
  quantity: number;
}

interface PosViewProps {
  medicines: Medicine[];
  patients: Patient[];
  settings: PharmacySettings;
  cart: CartItem[];
  onCartChange: (cart: CartItem[]) => void;
  linkedPrescription: Prescription | null;
  onClearPrescription: () => void;
  selectedPatientId: string;
  onSelectPatientId: (id: string) => void;
  onCompleteSale: (sale: Sale) => void;
  saleCount: number;
}

const PAYMENT_METHODS: PaymentMethod[] = [
  'Cash',
  'Mobile Money',
  'Card',
  'Insurance',
];

export function PosView({
  medicines,
  patients,
  settings,
  cart,
  onCartChange,
  linkedPrescription,
  onClearPrescription,
  selectedPatientId,
  onSelectPatientId,
  onCompleteSale,
  saleCount,
}: PosViewProps) {
  const { currency, exchangeRates, taxRatePercent } = settings;
  const fmt = (tzs: number) => formatMoney(tzs, currency, exchangeRates);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [tenderedInput, setTenderedInput] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const categories = useMemo(() => {
    const set = new Set<MedicineCategory>();
    medicines.forEach((m) => set.add(m.category));
    return ['All', ...Array.from(set).sort()];
  }, [medicines]);

  const filteredMedicines = useMemo(() => {
    const q = search.trim().toLowerCase();
    return medicines.filter((m) => {
      if (categoryFilter !== 'All' && m.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.genericName.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.batchNumber.toLowerCase().includes(q)
      );
    });
  }, [medicines, search, categoryFilter]);

  const cartDetails = useMemo(() => {
    return cart
      .map((entry) => {
        const medicine = medicines.find((m) => m.id === entry.medicineId);
        if (!medicine) return null;
        return {
          ...entry,
          medicine,
          lineTotalTZS: medicine.sellingPriceTZS * entry.quantity,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [cart, medicines]);

  const subtotalTZS = cartDetails.reduce((sum, item) => sum + item.lineTotalTZS, 0);
  const clampedDiscount = Math.min(100, Math.max(0, Number.isFinite(discountPercent) ? discountPercent : 0));
  const discountTZS = Math.round((subtotalTZS * clampedDiscount) / 100);
  const taxableTZS = subtotalTZS - discountTZS;
  const taxTZS = Math.round((taxableTZS * taxRatePercent) / 100);
  const totalTZS = taxableTZS + taxTZS;

  const tenderedTZS =
    tenderedInput.trim() === ''
      ? 0
      : toTZS(parseFloat(tenderedInput) || 0, currency, exchangeRates);
  const changeTZS = Math.max(0, tenderedTZS - totalTZS);

  const selectedPatient = patients.find((p) => p.id === selectedPatientId) ?? null;

  const addToCart = (med: Medicine) => {
    setErrorMsg('');
    if (getExpiryState(med.expiryDate) === 'expired') {
      setErrorMsg(`${med.name} (Batch ${med.batchNumber}) is expired and cannot be dispensed.`);
      return;
    }
    if (med.stock <= 0) {
      setErrorMsg(`${med.name} is currently out of stock.`);
      return;
    }
    const existing = cart.find((c) => c.medicineId === med.id);
    if (existing) {
      if (existing.quantity >= med.stock) {
        setErrorMsg(`Only ${med.stock} units of ${med.name} available in stock.`);
        return;
      }
      onCartChange(
        cart.map((c) =>
          c.medicineId === med.id ? { ...c, quantity: c.quantity + 1 } : c
        )
      );
    } else {
      onCartChange([...cart, { medicineId: med.id, quantity: 1 }]);
    }
  };

  const updateQty = (medicineId: string, nextQty: number) => {
    setErrorMsg('');
    if (nextQty <= 0) {
      onCartChange(cart.filter((c) => c.medicineId !== medicineId));
      return;
    }
    const med = medicines.find((m) => m.id === medicineId);
    if (med && nextQty > med.stock) {
      setErrorMsg(`Only ${med.stock} units of ${med.name} available.`);
      return;
    }
    onCartChange(
      cart.map((c) => (c.medicineId === medicineId ? { ...c, quantity: nextQty } : c))
    );
  };

  const handleCheckout = () => {
    setErrorMsg('');
    if (cartDetails.length === 0) {
      setErrorMsg('Add at least one medicine to the cart before completing checkout.');
      return;
    }

    for (const line of cartDetails) {
      if (getExpiryState(line.medicine.expiryDate) === 'expired') {
        setErrorMsg(`Cannot dispense expired batch: ${line.medicine.name}.`);
        return;
      }
      if (line.quantity > line.medicine.stock) {
        setErrorMsg(`Insufficient stock for ${line.medicine.name} (${line.medicine.stock} available).`);
        return;
      }
    }

    if (paymentMethod === 'Cash' && tenderedInput.trim() !== '' && tenderedTZS < totalTZS) {
      setErrorMsg('Amount tendered is less than the total due.');
      return;
    }

    const nextSeq = String(901 + saleCount).padStart(4, '0');
    const year = new Date().getFullYear();
    const effectiveTenderedTZS =
      paymentMethod === 'Cash' && tenderedInput.trim() !== '' ? tenderedTZS : totalTZS;

    const sale: Sale = {
      id: generateId('SAL'),
      receiptNumber: `RCP-${year}-${nextSeq}`,
      createdAt: new Date().toISOString(),
      patientId: selectedPatient?.id,
      patientName: selectedPatient?.fullName ?? 'Walk-in Customer',
      prescriptionId: linkedPrescription?.id,
      rxNumber: linkedPrescription?.rxNumber,
      paymentMethod,
      checkoutCurrency: currency,
      subtotalTZS,
      discountPercent: clampedDiscount,
      discountTZS,
      taxRatePercent,
      taxTZS,
      totalTZS,
      tenderedTZS: effectiveTenderedTZS,
      changeTZS: Math.max(0, effectiveTenderedTZS - totalTZS),
      cashierName: settings.activeStaffName,
      items: cartDetails.map((line) => ({
        medicineId: line.medicine.id,
        medicineName: line.medicine.name,
        sku: line.medicine.sku,
        batchNumber: line.medicine.batchNumber,
        quantity: line.quantity,
        unitPriceTZS: line.medicine.sellingPriceTZS,
        unitCostTZS: line.medicine.costPriceTZS,
        lineTotalTZS: line.lineTotalTZS,
      })),
    };

    onCompleteSale(sale);
    setTenderedInput('');
    setDiscountPercent(0);
    setErrorMsg('');
  };

  const quickTenderAmounts = useMemo(() => {
    const base = fromTZS(totalTZS, currency, exchangeRates);
    if (base <= 0) return [];
    if (currency === 'USD') {
      const rounded = Math.ceil(base);
      const next5 = Math.ceil(base / 5) * 5;
      const next10 = Math.ceil(base / 10) * 10;
      return Array.from(new Set([Number(base.toFixed(2)), rounded, next5, next10])).slice(0, 4);
    }
    const step = currency === 'TZS' ? 5000 : 100;
    const exact = Math.round(base);
    const up1 = Math.ceil(exact / step) * step;
    const up2 = up1 + step;
    const up3 = Math.ceil(exact / (step * 2)) * (step * 2);
    return Array.from(new Set([exact, up1, up3, up2])).sort((a, b) => a - b).slice(0, 4);
  }, [totalTZS, currency, exchangeRates]);

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Product Catalog */}
      <section className="flex flex-col rounded-xl border border-slate-200 bg-white xl:col-span-7 2xl:col-span-8">
        <div className="space-y-3 border-b border-slate-200 p-4 sm:p-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search medicine name, generic, SKU, or batch..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === cat
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
          {filteredMedicines.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No medicines match your current search.
            </div>
          ) : (
            filteredMedicines.map((med) => {
              const expState = getExpiryState(med.expiryDate);
              const stockState = getStockState(med);
              const disabled = expState === 'expired' || stockState === 'out-of-stock';
              const inCart = cart.find((c) => c.medicineId === med.id)?.quantity ?? 0;

              return (
                <div
                  key={med.id}
                  className={`flex items-center justify-between gap-4 px-5 py-3.5 transition-colors ${
                    disabled ? 'bg-slate-50/70 opacity-75' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <p className="text-sm font-medium text-slate-900">{med.name}</p>
                      <span className="text-xs text-slate-500">
                        {med.form} · {med.unitLabel}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 truncate">
                      {med.genericName} · Batch {med.batchNumber}
                      {med.requiresPrescription ? ' · Rx' : ''}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs">
                      {expState === 'expired' ? (
                        <span className="font-medium text-red-700">
                          Expired — do not dispense
                        </span>
                      ) : stockState === 'out-of-stock' ? (
                        <span className="font-medium text-red-700">Out of stock</span>
                      ) : (
                        <span
                          className={`font-mono tabular-nums ${
                            stockState === 'low-stock'
                              ? 'text-amber-700 font-medium'
                              : 'text-slate-500'
                          }`}
                        >
                          {med.stock} in stock
                        </span>
                      )}
                      {expState === 'expiring-soon' && (
                        <span className="text-amber-700">Expiring soon</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {fmt(med.sellingPriceTZS)}
                    </span>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => addToCart(med)}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        disabled
                          ? 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400'
                          : inCart > 0
                          ? 'bg-teal-700 text-white hover:bg-teal-800'
                          : 'border border-slate-200 bg-white text-slate-800 hover:border-teal-600 hover:text-teal-800'
                      }`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {inCart > 0 ? `Add (${inCart})` : 'Add'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Active Cart & Checkout Panel */}
      <section className="flex flex-col rounded-xl border border-slate-200 bg-white xl:col-span-5 2xl:col-span-4">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingCart className="h-4 w-4 text-teal-700" />
            <h2 className="text-sm font-semibold text-slate-900">
              Current Sale
            </h2>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              ({cartDetails.reduce((s, c) => s + c.quantity, 0)} units)
            </span>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onCartChange([]);
                onClearPrescription();
              }}
              className="text-xs font-medium text-slate-500 hover:text-red-700 whitespace-nowrap"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex-1 space-y-4 p-5">
          {linkedPrescription && (
            <div className="flex items-start justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50/70 px-3.5 py-2.5 text-xs">
              <div>
                <p className="font-medium text-teal-900">
                  Linked Rx: {linkedPrescription.rxNumber}
                </p>
                <p className="text-teal-800/80">
                  Completing this sale marks the prescription as Dispensed.
                </p>
              </div>
              <button
                type="button"
                onClick={onClearPrescription}
                aria-label="Unlink prescription"
                className="text-teal-700 hover:text-teal-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Customer Selector */}
          <div>
            <label
              htmlFor="pos-patient"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Patient / Customer
            </label>
            <select
              id="pos-patient"
              value={selectedPatientId}
              onChange={(e) => onSelectPatientId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              <option value="">Walk-in Customer</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName} — {p.insuranceProvider}
                </option>
              ))}
            </select>
            {selectedPatient && selectedPatient.allergies.length > 0 && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                Allergy alert: {selectedPatient.allergies.join(', ')}
              </p>
            )}
          </div>

          {/* Cart Items */}
          <div className="border-y border-slate-200 divide-y divide-slate-100 max-h-60 overflow-y-auto">
            {cartDetails.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Select medicines from the catalog to build an order.
              </div>
            ) : (
              cartDetails.map((line) => (
                <div key={line.medicineId} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {line.medicine.name}
                    </p>
                    <p className="font-mono text-xs text-slate-500 tabular-nums">
                      {fmt(line.medicine.sellingPriceTZS)} each
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center rounded-lg border border-slate-200">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${line.medicine.name}`}
                        onClick={() => updateQty(line.medicineId, line.quantity - 1)}
                        className="flex h-7 w-7 items-center justify-center text-slate-600 hover:bg-slate-100 rounded-l-lg"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-7 text-center font-mono text-xs font-medium tabular-nums">
                        {line.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${line.medicine.name}`}
                        onClick={() => updateQty(line.medicineId, line.quantity + 1)}
                        className="flex h-7 w-7 items-center justify-center text-slate-600 hover:bg-slate-100 rounded-r-lg"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <span className="w-24 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {fmt(line.lineTotalTZS)}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${line.medicine.name}`}
                      onClick={() => updateQty(line.medicineId, 0)}
                      className="p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Payment Method */}
          <div>
            <p className="text-xs font-medium text-slate-600 mb-1.5">Payment Method</p>
            <div className="grid grid-cols-2 gap-1.5">
              {PAYMENT_METHODS.map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPaymentMethod(method)}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    paymentMethod === method
                      ? 'border-teal-700 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {method}
                </button>
              ))}
            </div>
          </div>

          {/* Discount & Cash Tendered */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="pos-discount"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Discount (%)
              </label>
              <input
                id="pos-discount"
                type="number"
                min={0}
                max={100}
                value={discountPercent}
                onChange={(e) => setDiscountPercent(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
              />
            </div>

            {paymentMethod === 'Cash' && (
              <div>
                <label
                  htmlFor="pos-tendered"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Tendered ({currency})
                </label>
                <input
                  id="pos-tendered"
                  type="number"
                  min={0}
                  step={currency === 'USD' ? '0.01' : '1'}
                  value={tenderedInput}
                  onChange={(e) => setTenderedInput(e.target.value)}
                  placeholder={formatPlainInputAmount(totalTZS, currency, exchangeRates)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
                />
              </div>
            )}
          </div>

          {paymentMethod === 'Cash' && quickTenderAmounts.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {quickTenderAmounts.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setTenderedInput(String(amt))}
                  className="rounded-md bg-slate-100 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-700 hover:bg-slate-200 tabular-nums"
                >
                  {currency === 'USD' ? `$${amt.toFixed(2)}` : `${currency} ${amt.toLocaleString()}`}
                </button>
              ))}
            </div>
          )}

          {/* Totals */}
          <div className="space-y-1.5 rounded-lg bg-slate-50 p-4 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Subtotal</span>
              <span className="font-mono tabular-nums text-slate-700">{fmt(subtotalTZS)}</span>
            </div>
            {discountTZS > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-500">Discount ({clampedDiscount}%)</span>
                <span className="font-mono tabular-nums text-red-700">-{fmt(discountTZS)}</span>
              </div>
            )}
            {taxRatePercent > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-500">Tax ({taxRatePercent}%)</span>
                <span className="font-mono tabular-nums text-slate-700">{fmt(taxTZS)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
              <span>Total</span>
              <span className="font-mono tabular-nums">{fmt(totalTZS)}</span>
            </div>
            {currency !== 'TZS' && totalTZS > 0 && (
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>Base currency (TZS)</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(totalTZS, 'TZS', exchangeRates)}
                </span>
              </div>
            )}
            {paymentMethod === 'Cash' && tenderedInput.trim() !== '' && tenderedTZS >= totalTZS && (
              <div className="flex justify-between border-t border-slate-200 pt-2 text-xs font-semibold text-teal-800">
                <span>Change due</span>
                <span className="font-mono tabular-nums">{fmt(changeTZS)}</span>
              </div>
            )}
          </div>

          {errorMsg && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {errorMsg}
            </p>
          )}

          <button
            type="button"
            onClick={handleCheckout}
            disabled={cartDetails.length === 0}
            className="w-full rounded-lg bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            Complete Sale & Print Receipt
          </button>
        </div>
      </section>
    </div>
  );
}
