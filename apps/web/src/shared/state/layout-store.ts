import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { DEFAULT_WORKSPACE, isWorkspaceId, type WorkspaceId } from '../workspaces';

interface LayoutState {
  readonly lastWorkspace: WorkspaceId;
  setLastWorkspace: (workspace: WorkspaceId) => void;
}

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set) => ({
      lastWorkspace: DEFAULT_WORKSPACE,
      setLastWorkspace: (lastWorkspace) => {
        set({ lastWorkspace });
      },
    }),
    {
      name: 'rc.layout',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ lastWorkspace: state.lastWorkspace }),
      merge: (persisted, current) => {
        const last = (persisted as { lastWorkspace?: unknown } | undefined)?.lastWorkspace;
        return isWorkspaceId(last) ? { ...current, lastWorkspace: last } : current;
      },
    },
  ),
);
