import {
  Body1,
  Button,
  MessageBar,
  MessageBarBody,
  Spinner,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { useState } from 'react';
import { useParams } from 'react-router';
import { PHASE_LABELS, checklistEntries, nextChecklist } from '../models/checklist-view';
import {
  useChecklistActions,
  useChecklistDefinitions,
  useChecklistSession,
} from '../hooks/use-checklists';
import { ChecklistIndex } from './ChecklistIndex';
import { ChecklistView } from './ChecklistView';
import { ConfirmDialog, type ConfirmRequest } from './ConfirmDialog';

const useStyles = makeStyles({
  // Fits the screen: the index and the items scroll inside, never the page (in flight).
  root: {
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    height: '100%',
    minHeight: 0,
    gridTemplateRows: 'auto minmax(0, 1fr)',
    // One column on narrow screens, never wider than the screen (the index strip scrolls).
    gridTemplateColumns: 'minmax(0, 1fr)',
    '@media (min-width: 900px)': {
      gridTemplateRows: '100%',
      gridTemplateColumns: 'minmax(240px, 300px) minmax(0, 1fr)',
    },
  },
  side: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    minHeight: 0,
    minWidth: 0,
  },
  flight: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    color: tokens.colorNeutralForeground3,
  },
});

/** Operations › Checklists (FR-OPS-07…09): the index beside the checklist being read. */
export function ChecklistsPage() {
  const styles = useStyles();
  const { checklistId } = useParams();
  const definitions = useChecklistDefinitions();
  const session = useChecklistSession().data ?? null;
  const actions = useChecklistActions();
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const set = definitions.data;
  if (!set) {
    return definitions.isError ? (
      <MessageBar intent="error">
        <MessageBarBody>Checklists unavailable: {definitions.error.message}</MessageBarBody>
      </MessageBar>
    ) : (
      <Spinner label="Loading checklists…" />
    );
  }
  const selected =
    set.checklists.find((definition) => definition.id === checklistId) ??
    set.checklists.find((definition) => definition.id === session?.due) ??
    set.checklists[0];
  // Without a checklist in the URL, the one due is shown (rendered, never redirected: a
  // redirect after paint would undo a tap on another workspace).
  if (!selected) return <Body1>No checklists for this aircraft.</Body1>;

  return (
    <div className={styles.root}>
      <div className={styles.side}>
        <div className={styles.flight}>
          <span>{session?.phase ? `Phase: ${PHASE_LABELS[session.phase]}` : 'Phase unknown'}</span>
          <Button
            appearance="subtle"
            onClick={() => {
              setConfirm({
                title: 'Start a new flight?',
                detail: 'Every checklist goes back to pending, on every device.',
                confirmLabel: 'New flight',
                onConfirm: actions.newFlight,
              });
            }}
          >
            New flight
          </Button>
        </div>
        <ChecklistIndex entries={checklistEntries(set, session)} selectedId={selected.id} />
      </div>
      <div className={styles.side}>
        {actions.error ? (
          <MessageBar intent="warning">
            <MessageBarBody>Not saved: {actions.error.message}</MessageBarBody>
          </MessageBar>
        ) : null}
        <ChecklistView
          definition={selected}
          session={session}
          next={nextChecklist(set, selected.id)}
          onSetItem={(itemId, status) => {
            actions.setItem(selected.id, itemId, status);
          }}
          onReset={() => {
            setConfirm({
              title: `Reset ${selected.title}?`,
              detail: 'Every item of this checklist goes back to pending.',
              confirmLabel: 'Reset',
              onConfirm: () => {
                actions.reset(selected.id);
              },
            });
          }}
        />
      </div>
      <ConfirmDialog
        request={confirm}
        onClose={() => {
          setConfirm(null);
        }}
      />
    </div>
  );
}
