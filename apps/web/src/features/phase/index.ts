/** Phase of flight awareness (docs/architecture/17-pilot-ux-redesign.md §5). */
export { PhaseChip } from './components/PhaseChip';
export { PhaseTimeline } from './components/PhaseTimeline';
export { usePhaseContext, type PhaseContext } from './hooks/use-phase-context';
export {
  OPERATIONAL_PHASE_LABELS,
  TIMELINE,
  timelineIndex,
  type OperationalPhase,
} from './models/operational-phase';
export {
  SHORTCUT_TARGETS,
  pendingSuggestions,
  type PhaseProfile,
  type ShortcutId,
  type Suggestion,
} from './models/phase-profile';
