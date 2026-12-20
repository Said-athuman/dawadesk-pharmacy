import { useEffect, useState } from 'react';
import type {
  CurrencyCode,
  Medicine,
  NavSection,
  Patient,
  PharmacySettings,
  PharmacyState,
  Prescription,
  PrescriptionStatus,
  PurchaseOrder,
  Sale,
  Supplier,
} from './types/pharmacy';
import { getStockState, todayISO } from './lib/currency';
import { createSeedState } from './lib/seedData';
import {
  clearAllPharmacyData,
  loadPharmacyState,
  savePharmacyState,
} from './lib/storage';
import { Sidebar } from './components/layout/Sidebar';
import { TopHeader } from './components/layout/TopHeader';
import { ReceiptModal } from './components/ui/ReceiptModal';
import { OverviewView } from './components/views/OverviewView';
import { PosView, type CartItem } from './components/views/PosView';
import { InventoryView } from './components/views/InventoryView';
import { PrescriptionsView } from './components/views/PrescriptionsView';
import { PatientsView } from './components/views/PatientsView';
import { SuppliersView } from './components/views/SuppliersView';
import { ReportsView } from './components/views/ReportsView';
import { SettingsView } from './components/views/SettingsView';

export default function App() {
  const [state, setState] = useState<PharmacyState>(() => loadPharmacyState());
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Shared cross-view workflows
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);
  const [restockTarget, setRestockTarget] = useState<Medicine | null>(null);
  const [posCart, setPosCart] = useState<CartItem[]>([]);
  const [linkedPrescription, setLinkedPrescription] = useState<Prescription | null>(null);
  const [posPatientId, setPosPatientId] = useState<string>('');
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    savePharmacyState(state);
  }, [state]);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3000);
  };

  const handleCurrencyChange = (currency: CurrencyCode) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, currency },
    }));
  };

  const handleSaveSettings = (settings: PharmacySettings) => {
    setState((prev) => ({ ...prev, settings }));
    showToast('Pharmacy settings updated.');
  };

  const handleAddMedicine = (med: Medicine) => {
    setState((prev) => ({
      ...prev,
      medicines: [med, ...prev.medicines],
    }));
    showToast(`Added ${med.name} to inventory.`);
  };

  const handleUpdateMedicine = (med: Medicine) => {
    setState((prev) => ({
      ...prev,
      medicines: prev.medicines.map((m) => (m.id === med.id ? med : m)),
    }));
    showToast(`Updated ${med.name}.`);
  };

  const handleDeleteMedicine = (id: string) => {
    setState((prev) => ({
      ...prev,
      medicines: prev.medicines.filter((m) => m.id !== id),
    }));
    showToast('Medicine removed from inventory.');
  };

  const handleCompleteSale = (sale: Sale) => {
    setState((prev) => {
      const updatedMedicines = prev.medicines.map((med) => {
        const line = sale.items.find((i) => i.medicineId === med.id);
        if (!line) return med;
        return {
          ...med,
          stock: Math.max(0, med.stock - line.quantity),
          updatedAt: todayISO(),
        };
      });

      const updatedPrescriptions = sale.prescriptionId
        ? prev.prescriptions.map((rx) =>
            rx.id === sale.prescriptionId
              ? {
                  ...rx,
                  status: 'Dispensed' as PrescriptionStatus,
                  dispensedSaleId: sale.id,
                  updatedAt: todayISO(),
                }
              : rx
          )
        : prev.prescriptions;

      return {
        ...prev,
        medicines: updatedMedicines,
        prescriptions: updatedPrescriptions,
        sales: [sale, ...prev.sales],
      };
    });

    setPosCart([]);
    setLinkedPrescription(null);
    setPosPatientId('');
    setReceiptSale(sale);
    showToast(`Completed sale ${sale.receiptNumber}.`);
  };

  const handleAddPrescription = (rx: Prescription) => {
    setState((prev) => ({
      ...prev,
      prescriptions: [rx, ...prev.prescriptions],
    }));
    showToast(`Created prescription ${rx.rxNumber}.`);
  };

  const handleUpdatePrescriptionStatus = (id: string, status: PrescriptionStatus) => {
    setState((prev) => ({
      ...prev,
      prescriptions: prev.prescriptions.map((rx) =>
        rx.id === id ? { ...rx, status, updatedAt: todayISO() } : rx
      ),
    }));
    showToast(`Prescription marked ${status}.`);
  };

  const handleLoadPrescriptionToPOS = (rx: Prescription) => {
    const newCart: CartItem[] = rx.items
      .filter((item) => state.medicines.some((m) => m.id === item.medicineId && m.stock > 0))
      .map((item) => {
        const med = state.medicines.find((m) => m.id === item.medicineId);
        const qty = med ? Math.min(item.quantity, med.stock) : item.quantity;
        return { medicineId: item.medicineId, quantity: Math.max(1, qty) };
      });

    setPosCart(newCart);
    setPosPatientId(rx.patientId);
    setLinkedPrescription(rx);
    setActiveSection('pos');
    showToast(`Loaded ${rx.rxNumber} into Point of Sale.`);
  };

  const handleAddPatient = (patient: Patient) => {
    setState((prev) => ({
      ...prev,
      patients: [patient, ...prev.patients],
    }));
    showToast(`Registered ${patient.fullName}.`);
  };

  const handleUpdatePatient = (patient: Patient) => {
    setState((prev) => ({
      ...prev,
      patients: prev.patients.map((p) => (p.id === patient.id ? patient : p)),
    }));
    showToast(`Updated ${patient.fullName}.`);
  };

  const handleDeletePatient = (id: string) => {
    setState((prev) => ({
      ...prev,
      patients: prev.patients.filter((p) => p.id !== id),
    }));
    showToast('Patient record deleted.');
  };

  const handleAddSupplier = (supplier: Supplier) => {
    setState((prev) => ({
      ...prev,
      suppliers: [supplier, ...prev.suppliers],
    }));
    showToast(`Added supplier ${supplier.name}.`);
  };

  const handleAddPurchaseOrder = (po: PurchaseOrder) => {
    setState((prev) => ({
      ...prev,
      purchaseOrders: [po, ...prev.purchaseOrders],
    }));
    showToast(`Created order ${po.poNumber}.`);
  };

  const handleReceivePurchaseOrder = (poId: string) => {
    setState((prev) => {
      const target = prev.purchaseOrders.find((p) => p.id === poId);
      if (!target || target.status === 'Received') return prev;

      const updatedMedicines = prev.medicines.map((med) => {
        const line = target.items.find((i) => i.medicineId === med.id);
        if (!line) return med;
        return {
          ...med,
          stock: med.stock + line.quantity,
          batchNumber: line.batchNumber,
          expiryDate: line.expiryDate,
          updatedAt: todayISO(),
        };
      });

      return {
        ...prev,
        medicines: updatedMedicines,
        purchaseOrders: prev.purchaseOrders.map((p) =>
          p.id === poId
            ? { ...p, status: 'Received' as const, receivedDate: todayISO() }
            : p
        ),
      };
    });
    showToast('Purchase order received and inventory updated.');
  };

  const handleCancelPurchaseOrder = (poId: string) => {
    setState((prev) => ({
      ...prev,
      purchaseOrders: prev.purchaseOrders.map((p) =>
        p.id === poId ? { ...p, status: 'Cancelled' as const } : p
      ),
    }));
    showToast('Purchase order cancelled.');
  };

  const handleQuickRestock = (med: Medicine) => {
    setRestockTarget(med);
    setActiveSection('inventory');
  };

  const handleResetSampleData = () => {
    const fresh = createSeedState();
    setState(fresh);
    setPosCart([]);
    setLinkedPrescription(null);
    setPosPatientId('');
    showToast('Sample pharmacy data restored.');
  };

  const handleClearAllData = () => {
    const empty = clearAllPharmacyData(state.settings);
    setState(empty);
    setPosCart([]);
    setLinkedPrescription(null);
    setPosPatientId('');
    showToast('All records cleared.');
  };

  const pendingRxCount = state.prescriptions.filter(
    (rx) => rx.status === 'Pending' || rx.status === 'Verified'
  ).length;
  const lowStockCount = state.medicines.filter(
    (m) => getStockState(m) !== 'in-stock'
  ).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        activeSection={activeSection}
        onSelect={setActiveSection}
        settings={state.settings}
        pendingRxCount={pendingRxCount}
        lowStockCount={lowStockCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="lg:pl-64 flex min-h-screen flex-col">
        <TopHeader
          activeSection={activeSection}
          pharmacyName={state.settings.pharmacyName}
          currency={state.settings.currency}
          onCurrencyChange={handleCurrencyChange}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onQuickSale={() => setActiveSection('pos')}
        />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto">
          {activeSection === 'overview' && (
            <OverviewView
              state={state}
              onNavigate={setActiveSection}
              onViewReceipt={setReceiptSale}
              onQuickRestock={handleQuickRestock}
            />
          )}

          {activeSection === 'pos' && (
            <PosView
              medicines={state.medicines}
              patients={state.patients}
              settings={state.settings}
              cart={posCart}
              onCartChange={setPosCart}
              linkedPrescription={linkedPrescription}
              onClearPrescription={() => setLinkedPrescription(null)}
              selectedPatientId={posPatientId}
              onSelectPatientId={setPosPatientId}
              onCompleteSale={handleCompleteSale}
              saleCount={state.sales.length}
            />
          )}

          {activeSection === 'inventory' && (
            <InventoryView
              medicines={state.medicines}
              suppliers={state.suppliers}
              settings={state.settings}
              onAddMedicine={handleAddMedicine}
              onUpdateMedicine={handleUpdateMedicine}
              onDeleteMedicine={handleDeleteMedicine}
              restockTarget={restockTarget}
              onClearRestockTarget={() => setRestockTarget(null)}
            />
          )}

          {activeSection === 'prescriptions' && (
            <PrescriptionsView
              prescriptions={state.prescriptions}
              patients={state.patients}
              medicines={state.medicines}
              settings={state.settings}
              onAddPrescription={handleAddPrescription}
              onUpdateStatus={handleUpdatePrescriptionStatus}
              onLoadToPOS={handleLoadPrescriptionToPOS}
            />
          )}

          {activeSection === 'patients' && (
            <PatientsView
              patients={state.patients}
              prescriptions={state.prescriptions}
              sales={state.sales}
              settings={state.settings}
              onAddPatient={handleAddPatient}
              onUpdatePatient={handleUpdatePatient}
              onDeletePatient={handleDeletePatient}
              onViewReceipt={setReceiptSale}
            />
          )}

          {activeSection === 'suppliers' && (
            <SuppliersView
              suppliers={state.suppliers}
              purchaseOrders={state.purchaseOrders}
              medicines={state.medicines}
              settings={state.settings}
              onAddSupplier={handleAddSupplier}
              onAddPurchaseOrder={handleAddPurchaseOrder}
              onReceivePurchaseOrder={handleReceivePurchaseOrder}
              onCancelPurchaseOrder={handleCancelPurchaseOrder}
            />
          )}

          {activeSection === 'reports' && <ReportsView state={state} />}

          {activeSection === 'settings' && (
            <SettingsView
              state={state}
              onSaveSettings={handleSaveSettings}
              onResetSampleData={handleResetSampleData}
              onClearAllData={handleClearAllData}
            />
          )}
        </main>
      </div>

      <ReceiptModal
        sale={receiptSale}
        settings={state.settings}
        onClose={() => setReceiptSale(null)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg no-print"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
