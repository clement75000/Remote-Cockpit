import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { useId, useState, type ReactNode } from 'react';
import { aviationVars } from '../theme/themes';
import { touchTarget } from '../theme/sizing';

export type SheetDetent = 'peek' | 'half' | 'full';

const NEXT: Readonly<Record<SheetDetent, SheetDetent>> = {
  peek: 'half',
  half: 'full',
  full: 'peek',
};

export interface BottomSheetProps {
  /** Spoken and shown on the handle, e.g. "Taxi clearance". */
  readonly title: string;
  /** Always visible on the handle row, e.g. the next leg and the distance. */
  readonly summary?: ReactNode;
  readonly children: ReactNode;
  readonly initial?: SheetDetent;
}

const useStyles = makeStyles({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 2,
    display: 'flex',
    flexDirection: 'column',
    borderTopLeftRadius: tokens.borderRadiusXLarge,
    borderTopRightRadius: tokens.borderRadiusXLarge,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground2,
    boxShadow: tokens.shadow28,
  },
  peek: { maxHeight: '96px' },
  half: { height: '50%' },
  full: { height: '88%' },
  handle: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
    minHeight: touchTarget.standard,
    paddingInline: tokens.spacingHorizontalM,
    border: 'none',
    backgroundColor: 'transparent',
    color: tokens.colorNeutralForeground1,
    textAlign: 'start',
    cursor: 'pointer',
    touchAction: 'manipulation',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '-3px' },
  },
  grip: {
    width: '36px',
    height: '5px',
    flexShrink: 0,
    borderRadius: '3px',
    backgroundColor: tokens.colorNeutralStroke1,
  },
  title: {
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
  },
  summary: { flexGrow: 1, minWidth: 0, color: tokens.colorNeutralForeground2 },
  body: {
    flexGrow: 1,
    minHeight: 0,
    overflowY: 'auto',
    padding: tokens.spacingHorizontalM,
    paddingBottom: `max(${tokens.spacingHorizontalM}, env(safe-area-inset-bottom))`,
  },
});

/**
 * A sheet over the lower part of a full-screen map (docs/architecture/17 §8.4.3), with three
 * detents: peek (the summary only), half, full. The handle steps through them, by touch or
 * keyboard; it never traps focus and the map stays usable above it.
 */
export function BottomSheet({ title, summary, children, initial = 'peek' }: BottomSheetProps) {
  const styles = useStyles();
  const [detent, setDetent] = useState<SheetDetent>(initial);
  const bodyId = useId();
  return (
    <section className={mergeClasses(styles.sheet, styles[detent])} aria-label={title}>
      <button
        type="button"
        className={styles.handle}
        aria-expanded={detent !== 'peek'}
        aria-controls={bodyId}
        aria-label={`${title}: ${detent === 'full' ? 'collapse' : 'expand'}`}
        onClick={() => {
          setDetent(NEXT[detent]);
        }}
      >
        <span className={styles.grip} aria-hidden="true" />
        <span className={styles.title}>{title}</span>
        <span className={styles.summary}>{summary}</span>
      </button>
      {detent === 'peek' ? null : (
        <div id={bodyId} className={styles.body}>
          {children}
        </div>
      )}
    </section>
  );
}
