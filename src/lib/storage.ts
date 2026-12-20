import type { PharmacyState } from '../types/pharmacy';
import { createSeedState } from './seedData';

const STORAGE_KEY = 'dawadesk_pharmacy_state_v1';

export function loadPharmacyState(): PharmacyState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedState();
      savePharmacyState(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<PharmacyState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.settings || !Array.isArray(parsed.medicines)) {
      const seed = createSeedState();
      savePharmacyState(seed);
      return seed;
    }
    return parsed as PharmacyState;
  } catch {
    return createSeedState();
  }
}

export function savePharmacyState(state: PharmacyState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in restricted preview sessions
  }
}

export function exportStateBackup(state: PharmacyState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dawadesk-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function clearAllPharmacyData(currentSettings: PharmacyState['settings']): PharmacyState {
  const empty: PharmacyState = {
    version: 1,
    settings: currentSettings,
    medicines: [],
    patients: [],
    prescriptions: [],
    sales: [],
    suppliers: [],
    purchaseOrders: [],
  };
  savePharmacyState(empty);
  return empty;
}
