import { Button, Caption1, Title3, makeStyles, tokens } from '@fluentui/react-components';
import { Link } from 'react-router';
import { StatusLight, aviationVars, touchTarget } from '@remote-cockpit/ui';
import type {
  ChecklistDefinitionDto,
  ChecklistSessionDto,
  SetChecklistItemRequest,
} from '@remote-cockpit/shared';
import {
  PHASE_LABELS,
  checklistUrl,
  isDone,
  nextPendingItem,
  statusOf,
  tapStatus,
} from '../models/checklist-view';
import { ChecklistItemRow } from './ChecklistItemRow';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS, minHeight: 0 },
  header: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: tokens.spacingHorizontalM,
  },
  title: { fontFamily: tokens.fontFamilyMonospace, letterSpacing: '0.06em' },
  meta: { color: tokens.colorNeutralForeground3 },
  spacer: { flexGrow: 1 },
  items: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    flexGrow: 1,
    minHeight: 0,
    overflowY: 'auto',
    margin: 0,
    padding: 0,
    listStyle: 'none',
  },
  footer: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalS },
  primary: {
    flexGrow: 1,
    minHeight: touchTarget.flightControl,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase400,
  },
  secondary: { minHeight: touchTarget.flightControl, minWidth: '112px' },
  next: {
    display: 'grid',
    placeItems: 'center',
    flexGrow: 1,
    minHeight: touchTarget.flightControl,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThick} solid ${aviationVars.avSelected}`,
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    textDecorationLine: 'none',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
});

export interface ChecklistViewProps {
  readonly definition: ChecklistDefinitionDto;
  readonly session: ChecklistSessionDto | null;
  readonly next: ChecklistDefinitionDto | null;
  readonly onSetItem: (itemId: string, status: SetChecklistItemRequest['status']) => void;
  readonly onReset: () => void;
}

/** One checklist, read top to bottom; the big key always checks the next line. */
export function ChecklistView({
  definition,
  session,
  next,
  onSetItem,
  onReset,
}: ChecklistViewProps) {
  const styles = useStyles();
  const pending = nextPendingItem(definition, session);
  const done = definition.items.filter((item) => isDone(statusOf(session, definition.id, item.id)));
  const due = session?.due === definition.id;
  return (
    <section className={styles.root} aria-labelledby="checklist-title">
      <div className={styles.header}>
        <Title3 as="h2" id="checklist-title" className={styles.title}>
          {definition.title}
        </Title3>
        <Caption1 className={styles.meta}>{PHASE_LABELS[definition.phase]}</Caption1>
        <span className={styles.spacer} />
        {pending ? (
          <StatusLight
            tone={due ? 'normal' : 'neutral'}
            label={`${String(done.length)} / ${String(definition.items.length)}${due ? ' · due' : ''}`}
          />
        ) : (
          <StatusLight tone="normal" label="Checklist complete" />
        )}
      </div>
      <ul className={styles.items} aria-label={`${definition.title} items`}>
        {definition.items.map((item) => {
          const status = statusOf(session, definition.id, item.id);
          return (
            <li key={item.id}>
              <ChecklistItemRow
                item={item}
                status={status}
                isNext={item.id === pending?.id}
                onToggle={() => {
                  onSetItem(item.id, tapStatus(status));
                }}
              />
            </li>
          );
        })}
      </ul>
      <div className={styles.footer}>
        {pending ? (
          <>
            <Button
              className={styles.primary}
              appearance="primary"
              size="large"
              onClick={() => {
                onSetItem(pending.id, 'checked');
              }}
            >
              CHECK {pending.challenge} … {pending.response}
            </Button>
            <Button
              className={styles.secondary}
              size="large"
              onClick={() => {
                onSetItem(pending.id, 'skipped');
              }}
            >
              SKIP
            </Button>
          </>
        ) : next ? (
          <Link className={styles.next} to={checklistUrl(next.id)}>
            NEXT: {next.title} ›
          </Link>
        ) : null}
        <Button
          className={styles.secondary}
          size="large"
          disabled={done.length === 0}
          onClick={onReset}
        >
          RESET
        </Button>
      </div>
    </section>
  );
}
