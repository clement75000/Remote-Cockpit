/** Single factory for React Query keys (docs/architecture/12-state-management.md §16.2). */
export const queryKeys = {
  health: () => ['health'] as const,
} as const;
