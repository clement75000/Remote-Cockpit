import { Button, makeStyles, tokens } from '@fluentui/react-components';
import { Link } from 'react-router';
import { ProgressSegments, aviationVars, touchTarget } from '@remote-cockpit/ui';
import {
  useChecklistActions,
  useChecklistDefinitions,
  useChecklistSession,
} from '../hooks/use-checklists';
import {
  checklistProgress,
  checklistUrl,
  itemSegments,
  nextChecklist,
  nextPendingItem,
  previousChecklist,
} from '../models/checklist-view';

const useStyles = makeStyles({
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    minWidth: 0,
  },
  header: { display: 'flex', alignItems: 'baseline', gap: tokens.spacingHorizontalS },
  title: {
    flexGrow: 1,
    minWidth: 0,
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase400,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.04em',
    textDecorationLine: 'none',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  count: { fontFamily: tokens.fontFamilyMonospace, color: tokens.colorNeutralForeground2 },
  line: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, auto) minmax(16px, 1fr) minmax(0, auto)',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase400,
  },
  challenge: { fontWeight: tokens.fontWeightBold },
  response: { color: aviationVars.avSelected },
  leader: { borderBottom: `${tokens.strokeWidthThin} dotted ${tokens.colorNeutralStroke1}` },
  check: {
    minHeight: touchTarget.critical,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase500,
    letterSpacing: '0.04em',
  },
  neighbours: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalS,
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
  },
  done: { color: aviationVars.avNormal, fontWeight: tokens.fontWeightBold },
  muted: { margin: 0, color: tokens.colorNeutralForeground3 },
});

/**
 * Home › CHECKLIST (docs/architecture/17 §8.1.2): the checklist due, its progress, the next line
 * and the CHECK key, so a line is checked from Home in one touch. Its title opens the checklist.
 */
export function DueChecklistCard() {
  const styles = useStyles();
  const set = useChecklistDefinitions().data;
  const session = useChecklistSession().data ?? null;
  const actions = useChecklistActions();
  if (!set) return <p className={styles.muted}>Checklists loading…</p>;
  const definition = set.checklists.find((checklist) => checklist.id === session?.due);
  if (!definition) return <p className={styles.muted}>No checklist due.</p>;
  const pending = nextPendingItem(definition, session);
  const progress = checklistProgress(definition, session);
  const previous = previousChecklist(set, definition.id);
  const next = nextChecklist(set, definition.id);
  const previousDone =
    previous === null ? false : checklistProgress(previous, session).done === previous.items.length;

  return (
    <div className={styles.card}>
      <div className={styles.header}>
        <Link className={styles.title} to={checklistUrl(definition.id)}>
          {definition.title}
        </Link>
        <span className={styles.count}>
          {progress.done} / {progress.total} · {progress.percent} %
        </span>
      </div>
      <ProgressSegments
        segments={itemSegments(definition, session)}
        label={`${definition.title} progress`}
      />
      {pending ? (
        <>
          <div className={styles.line} aria-hidden="true">
            <span className={styles.challenge}>▶ {pending.challenge}</span>
            <span className={styles.leader} />
            <span className={styles.response}>{pending.response}</span>
          </div>
          <Button
            className={styles.check}
            appearance="primary"
            aria-label={`Check ${pending.challenge}, ${pending.response}`}
            onClick={() => {
              actions.setItem(definition.id, pending.id, 'checked');
            }}
          >
            CHECK {pending.challenge}
          </Button>
        </>
      ) : (
        <span className={styles.done}>✓ {definition.title} complete</span>
      )}
      <div className={styles.neighbours}>
        <span>{previous ? `prev: ${previous.title}${previousDone ? ' ✓' : ''}` : ''}</span>
        <span>{next ? `next: ${next.title}` : ''}</span>
      </div>
    </div>
  );
}
