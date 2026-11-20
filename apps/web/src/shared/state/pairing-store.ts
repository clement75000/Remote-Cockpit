import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** Device pairing credentials (docs/architecture/14-security.md §18.2). Kept in its own store. */
interface PairingState {
  readonly token: string | null;
  readonly deviceId: string | null;
  setPairing: (pairing: { readonly token: string; readonly deviceId: string }) => void;
  clearPairing: () => void;
}

export const usePairingStore = create<PairingState>()(
  persist(
    (set) => ({
      token: null,
      deviceId: null,
      setPairing: ({ token, deviceId }) => {
        set({ token, deviceId });
      },
      clearPairing: () => {
        set({ token: null, deviceId: null });
      },
    }),
    {
      name: 'rc.pairing',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ token: state.token, deviceId: state.deviceId }),
      merge: (persisted, current) => {
        const p = persisted as { token?: unknown; deviceId?: unknown } | undefined;
        return typeof p?.token === 'string' && typeof p.deviceId === 'string'
          ? { ...current, token: p.token, deviceId: p.deviceId }
          : current;
      },
    },
  ),
);
