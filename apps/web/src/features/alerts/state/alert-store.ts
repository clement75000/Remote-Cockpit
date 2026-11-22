import { create } from 'zustand';
import {
  dismissAlert,
  notifyAlert,
  syncAlerts,
  type AlertEntry,
  type AlertInput,
  type AlertSource,
} from '../models/alert-log';

/**
 * Client-side aggregation of server-originated events (ADR-0008: the sources stay in TanStack
 * Query; this only keeps what the pilot was told, and when). Not persisted.
 */
interface AlertState {
  readonly entries: readonly AlertEntry[];
  /** The alert list is open (strip counter, Home "ALL ALERTS"). */
  readonly listOpen: boolean;
  sync: (source: AlertSource, alerts: readonly AlertInput[]) => void;
  notify: (source: AlertSource, alert: AlertInput) => void;
  dismiss: (id: string) => void;
  setListOpen: (open: boolean) => void;
}

export const useAlertStore = create<AlertState>()((set) => ({
  entries: [],
  listOpen: false,
  sync: (source, alerts) => {
    set((state) => {
      const entries = syncAlerts(state.entries, source, alerts, Date.now());
      return entries === state.entries ? state : { entries };
    });
  },
  notify: (source, alert) => {
    set((state) => ({ entries: notifyAlert(state.entries, source, alert, Date.now()) }));
  },
  dismiss: (id) => {
    set((state) => ({ entries: dismissAlert(state.entries, id) }));
  },
  setListOpen: (listOpen) => {
    set({ listOpen });
  },
}));
