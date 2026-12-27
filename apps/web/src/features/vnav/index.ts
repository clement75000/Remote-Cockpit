/**
 * Feature public API (Phase 6, VNAV). Folder layout follows
 * docs/architecture/10-folder-structure.md (components, hooks, models, tests).
 */
export { VnavPage, type Path3dSlot } from './components/VnavPage';
export { useVnav, useVnavMapMarkers } from './hooks/use-vnav';
// The 3D view of the path (navigation owns the map) words and measures it like the side view.
export { profileAltitudeAt } from './models/profile-chart';
export {
  deviationView,
  formatAltitudeConstraint,
  formatLevel,
  referenceSourceLabel,
  type DeviationView,
} from './models/vnav-view';
