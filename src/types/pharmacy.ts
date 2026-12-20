export type CurrencyCode = 'TZS' | 'KES' | 'USD';

export type StaffRole = 'Admin' | 'Pharmacist' | 'Cashier';

export type NavSection =
  | 'overview'
  | 'pos'
  | 'inventory'
  | 'prescriptions'
  | 'patients'
  | 'suppliers'
  | 'gmail'
  | 'reports'
  | 'settings';

export type MedicineCategory =
  | 'Antibiotics'
  | 'Analgesics'
  | 'Antimalarials'
  | 'Cardiovascular'
  | 'Diabetes'
  | 'Respiratory'
  | 'Gastrointestinal'
  | 'Vitamins'
  | 'Dermatology'
  | 'Pediatric';

export type DosageForm =
  | 'Tablet'
  | 'Capsule'
  | 'Syrup'
  | 'Injection'
  | 'Cream'
  | 'Drops'
  | 'Inhaler'
  | 'Sachet';

export type PaymentMethod = 'Cash' | 'Mobile Money' | 'Card' | 'Insurance';

export type PrescriptionStatus = 'Pending' | 'Verified' | 'Dispensed' | 'Cancelled';

export type PurchaseOrderStatus = 'Ordered' | 'Received' | 'Cancelled';

export interface ExchangeRates {
  /** Number of TZS equal to 1 KES */
  KES: number;
  /** Number of TZS equal to 1 USD */
  USD: number;
}

export interface PharmacySettings {
  pharmacyName: string;
  licenseNumber: string;
  address: string;
  phone: string;
  email: string;
  currency: CurrencyCode;
  exchangeRates: ExchangeRates;
  taxRatePercent: number;
  receiptFooter: string;
  activeStaffName: string;
  activeRole: StaffRole;
  lowStockThresholdDefault: number;
}

export interface Medicine {
  id: string;
  sku: string;
  name: string;
  genericName: string;
  category: MedicineCategory;
  form: DosageForm;
  strength: string;
  unitLabel: string;
  batchNumber: string;
  expiryDate: string; // YYYY-MM-DD
  supplierId: string;
  stock: number;
  reorderLevel: number;
  /** Canonical unit cost stored in TZS */
  costPriceTZS: number;
  /** Canonical unit selling price stored in TZS */
  sellingPriceTZS: number;
  requiresPrescription: boolean;
  storageNotes: string;
  updatedAt: string;
}

export interface Patient {
  id: string;
  fullName: string;
  phone: string;
  age: number;
  gender: 'Female' | 'Male' | 'Other';
  address: string;
  insuranceProvider: string;
  insuranceMemberId: string;
  allergies: string[];
  notes: string;
  createdAt: string;
}

export interface PrescriptionItem {
  medicineId: string;
  medicineName: string;
  quantity: number;
  dosage: string;
  unitPriceTZS: number;
}

export interface Prescription {
  id: string;
  rxNumber: string;
  patientId: string;
  patientName: string;
  prescriberName: string;
  facility: string;
  date: string; // YYYY-MM-DD
  status: PrescriptionStatus;
  notes: string;
  items: PrescriptionItem[];
  dispensedSaleId?: string;
  updatedAt: string;
}

export interface SaleItem {
  medicineId: string;
  medicineName: string;
  sku: string;
  batchNumber: string;
  quantity: number;
  unitPriceTZS: number;
  unitCostTZS: number;
  lineTotalTZS: number;
}

export interface Sale {
  id: string;
  receiptNumber: string;
  createdAt: string; // ISO string
  patientId?: string;
  patientName: string;
  prescriptionId?: string;
  rxNumber?: string;
  paymentMethod: PaymentMethod;
  /** Currency selected at checkout time */
  checkoutCurrency: CurrencyCode;
  subtotalTZS: number;
  discountPercent: number;
  discountTZS: number;
  taxRatePercent: number;
  taxTZS: number;
  totalTZS: number;
  tenderedTZS: number;
  changeTZS: number;
  cashierName: string;
  items: SaleItem[];
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  paymentTerms: string;
  categories: MedicineCategory[];
}

export interface PurchaseOrderItem {
  medicineId: string;
  medicineName: string;
  quantity: number;
  unitCostTZS: number;
  batchNumber: string;
  expiryDate: string;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  orderDate: string;
  expectedDate: string;
  receivedDate?: string;
  status: PurchaseOrderStatus;
  notes: string;
  items: PurchaseOrderItem[];
  totalCostTZS: number;
}

export interface PharmacyState {
  version: number;
  settings: PharmacySettings;
  medicines: Medicine[];
  patients: Patient[];
  prescriptions: Prescription[];
  sales: Sale[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
}
