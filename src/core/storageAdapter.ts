import { createInitialSeedState, STATE_VERSION } from './seedData';
import type { AppState } from './types';

export interface StorageAdapter {
  loadState(): AppState;
  saveState(state: AppState): void;
  resetState(): AppState;
}

const STORAGE_KEY = 'mj_trading_holding_state_v1';

class LocalStorageAdapter implements StorageAdapter {
  loadState(): AppState {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seeded = createInitialSeedState();
        this.saveState(seeded);
        return seeded;
      }
      const parsed = JSON.parse(raw) as AppState;
      if (!parsed || parsed.version !== STATE_VERSION || !Array.isArray(parsed.warehouses)) {
        const seeded = createInitialSeedState();
        this.saveState(seeded);
        return seeded;
      }
      return parsed;
    } catch {
      const seeded = createInitialSeedState();
      this.saveState(seeded);
      return seeded;
    }
  }

  saveState(state: AppState): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors in restricted environments
    }
  }

  resetState(): AppState {
    const seeded = createInitialSeedState();
    this.saveState(seeded);
    return seeded;
  }
}

export const dataAdapter: StorageAdapter = new LocalStorageAdapter();
