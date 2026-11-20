/**
 * The four operational workspaces (docs/architecture/06-information-architecture.md).
 * Workspace ids double as top-level route segments.
 */
export const WORKSPACES = [
  { id: 'flight-deck', label: 'Flight Deck', shortLabel: 'FD' },
  { id: 'navigation', label: 'Navigation', shortLabel: 'NAV' },
  { id: 'operations', label: 'Operations', shortLabel: 'OPS' },
  { id: 'online', label: 'Online Flying', shortLabel: 'ONL' },
] as const;

export type WorkspaceId = (typeof WORKSPACES)[number]['id'];

export const DEFAULT_WORKSPACE: WorkspaceId = 'flight-deck';

export const isWorkspaceId = (value: unknown): value is WorkspaceId =>
  WORKSPACES.some((workspace) => workspace.id === value);
