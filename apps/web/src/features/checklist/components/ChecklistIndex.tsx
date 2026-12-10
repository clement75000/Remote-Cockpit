import { makeStyles, mergeClasses, shorthands, tokens } from '@fluentui/react-components';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { PHASE_LABELS, checklistUrl, type ChecklistEntry } from '../models/checklist-view';

const STATE_LABELS: Readonly<Record<ChecklistEntry['state'], string>> = {
  complete: 'Done',
  due: 'Due',
  missed: 'Not done',
  open: '',
};

/** Shapes, not only colours: done, due, missed, partly done, not started. */
const GLYPHS = { complete: '✓', due: '●', missed: '⚠', partial: '◐', open: '○' } as const;

/** Phone portrait: the strip's chips keep to one line (title and state), the phase drops out. */
const PHONE = '@media (max-width: 599px)';

const useStyles = makeStyles({
  // A column beside the checklist on wide screens, a scrolling strip above it on narrow ones.
  list: {
    display: 'flex',
    gap: tokens.spacingHorizontalXS,
    margin: 0,
    padding: 0,
    listStyle: 'none',
    overflowX: 'auto',
    '@media (min-width: 900px)': {
      flexDirection: 'column',
      overflowX: 'visible',
      overflowY: 'auto',
    },
  },
  link: {
    display: 'grid',
    // minmax(0, …): a long title wraps (or, in the phone strip, ends in …) instead of pushing the
    // state out of its column, so every state sits on one right edge.
    gridTemplateColumns: 'minmax(0, 1fr) auto',
    alignItems: 'center',
    columnGap: tokens.spacingHorizontalS,
    minHeight: touchTarget.standard,
    minWidth: '180px',
    paddingBlock: tokens.spacingVerticalXS,
    paddingInline: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground2,
    color: tokens.colorNeutralForeground1,
    textDecorationLine: 'none',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
    [PHONE]: { minHeight: touchTarget.minimum, minWidth: 0, paddingBlock: 0 },
  },
  active: {
    backgroundColor: tokens.colorNeutralBackground3,
    ...shorthands.borderColor(aviationVars.avSelected),
  },
  title: {
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    fontSize: tokens.fontSizeBase300,
    minWidth: 0,
    overflowWrap: 'anywhere',
    // The scrolling strip of narrow screens keeps one line per chip.
    '@media (max-width: 899px)': {
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    },
  },
  meta: {
    fontSize: tokens.fontSizeBase200,
    color: tokens.colorNeutralForeground3,
    [PHONE]: { display: 'none' },
  },
  state: {
    gridRow: 'span 2',
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
    whiteSpace: 'nowrap',
    justifySelf: 'end',
    textAlign: 'end',
    [PHONE]: { gridRow: 'auto' },
  },
  complete: { color: aviationVars.avNormal },
  due: { color: aviationVars.avSelected },
  missed: { color: aviationVars.avCaution },
});

/** Every checklist in reading order, with its progress and whether it is due. */
export function ChecklistIndex({
  entries,
  selectedId,
}: {
  readonly entries: readonly ChecklistEntry[];
  readonly selectedId: string;
}) {
  const styles = useStyles();
  const selected = useRef<HTMLAnchorElement>(null);
  // The selected checklist is always in view, also in the scrolling strip of narrow screens.
  useEffect(() => {
    selected.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selectedId]);
  const stateClass = {
    complete: styles.complete,
    due: styles.due,
    missed: styles.missed,
    open: undefined,
  };
  return (
    <nav aria-label="Checklists">
      <ul className={styles.list}>
        {entries.map((entry) => (
          <li key={entry.id}>
            <Link
              ref={entry.id === selectedId ? selected : undefined}
              to={checklistUrl(entry.id)}
              aria-current={entry.id === selectedId ? 'page' : undefined}
              aria-label={`${entry.title}, ${String(entry.done)} of ${String(entry.total)}${STATE_LABELS[entry.state] ? `, ${STATE_LABELS[entry.state]}` : ''}`}
              className={mergeClasses(styles.link, entry.id === selectedId && styles.active)}
            >
              <span className={styles.title}>
                <span className={stateClass[entry.state]} aria-hidden="true">
                  {GLYPHS[entry.state === 'open' && entry.done > 0 ? 'partial' : entry.state]}{' '}
                </span>
                {entry.title}
              </span>
              <span className={mergeClasses(styles.state, stateClass[entry.state])}>
                {STATE_LABELS[entry.state]}
              </span>
              <span className={styles.meta}>
                {PHASE_LABELS[entry.phase]} · {entry.done}/{entry.total}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
