import { makeStyles, mergeClasses, shorthands, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import type { ChecklistDefinitionDto, ItemStatusDto } from '@remote-cockpit/shared';
import { STATUS_LABELS, isDone } from '../models/checklist-view';

type Item = ChecklistDefinitionDto['items'][number];

/** Phone portrait: no leader and a narrow tag column, so the challenge keeps its width. */
const PHONE = '@media (max-width: 599px)';

const useStyles = makeStyles({
  row: {
    display: 'grid',
    gridTemplateColumns: '28px minmax(0, auto) minmax(16px, 1fr) minmax(0, auto) 72px',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    width: '100%',
    minHeight: '56px',
    paddingInline: tokens.spacingHorizontalM,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase400,
    textAlign: 'start',
    cursor: 'pointer',
    ':hover': { backgroundColor: tokens.colorNeutralBackground1Hover },
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
    [PHONE]: {
      gridTemplateColumns: '24px minmax(0, 1fr) auto auto',
      columnGap: tokens.spacingHorizontalS,
      paddingInline: tokens.spacingHorizontalS,
      paddingBlock: tokens.spacingVerticalXS,
      fontSize: tokens.fontSizeBase300,
    },
  },
  /** The next item to do. */
  next: { border: `${tokens.strokeWidthThick} solid ${aviationVars.avSelected}` },
  box: {
    display: 'grid',
    placeItems: 'center',
    width: '24px',
    height: '24px',
    borderRadius: tokens.borderRadiusSmall,
    border: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
    fontWeight: tokens.fontWeightBold,
  },
  boxDone: { color: aviationVars.avNormal, ...shorthands.borderColor(aviationVars.avNormal) },
  leader: {
    borderBottom: `${tokens.strokeWidthThin} dotted ${tokens.colorNeutralStroke1}`,
    [PHONE]: { display: 'none' },
  },
  challenge: { fontWeight: tokens.fontWeightSemibold },
  /** Done lines read like an ECAM checklist: completed items in green. */
  done: { color: aviationVars.avNormal },
  skipped: { color: tokens.colorNeutralForeground3, textDecorationLine: 'line-through' },
  tag: {
    justifySelf: 'end',
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: tokens.colorNeutralForeground3,
    [PHONE]: { fontSize: tokens.fontSizeBase100 },
  },
});

export interface ChecklistItemRowProps {
  readonly item: Item;
  readonly status: ItemStatusDto;
  readonly isNext: boolean;
  readonly onToggle: () => void;
}

/** One challenge/response line; the whole row is the touch target. */
export function ChecklistItemRow({ item, status, isNext, onToggle }: ChecklistItemRowProps) {
  const styles = useStyles();
  const done = isDone(status);
  const tone = status === 'skipped' ? styles.skipped : done ? styles.done : undefined;
  // Pending items the aircraft can tick show it, so the pilot knows the flow will do them.
  const tag = status === 'pending' ? (item.sensed ? 'Sensed' : '') : STATUS_LABELS[status];
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={`${item.challenge}, ${item.response}`}
      aria-describedby={`item-status-${item.id}`}
      className={mergeClasses(styles.row, isNext && styles.next)}
      onClick={onToggle}
    >
      <span className={mergeClasses(styles.box, done && styles.boxDone)} aria-hidden="true">
        {status === 'skipped' ? '–' : done ? '✓' : ''}
      </span>
      <span className={mergeClasses(styles.challenge, tone)}>{item.challenge}</span>
      <span className={styles.leader} aria-hidden="true" />
      <span className={tone}>{item.response}</span>
      <span id={`item-status-${item.id}`} className={styles.tag}>
        {tag}
      </span>
    </button>
  );
}
