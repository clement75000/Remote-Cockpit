/** Saved card camera views: target keys by card id (ADR-0021). */
export type CardCameraViews = Readonly<Record<string, readonly string[]>>;

/** One set of card views per aircraft and simulator, keyed `FBW_A32NX@msfs2024`. */
export type CameraShortcutSets = Readonly<Record<string, CardCameraViews>>;

export interface CameraShortcutsRepository {
  /** Empty when nothing is stored, or what is stored cannot be read. */
  load(): Promise<CameraShortcutSets>;
  save(sets: CameraShortcutSets): Promise<void>;
}
