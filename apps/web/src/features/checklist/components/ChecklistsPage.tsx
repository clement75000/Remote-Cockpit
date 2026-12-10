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
import { MEDIA, useMediaQuery } from '../../../shared/hooks/use-media-query';
import {
  checklistEntries,
  flightProgress,
  nextChecklist,
  previousChecklist,
} from '../models/checklist-view';
import {
  useChecklistActions,
  useChecklistDefinitions,
  useChecklistSession,
} from '../hooks/use-checklists';
import { ChecklistIndex } from './ChecklistIndex';
import { ChecklistView } from './ChecklistView';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { FocusChecklist } from './FocusChecklist';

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

/** Confirmation before wiping progress (UF-5 "reset (confirm)"). */
interface ConfirmRequest {
  readonly title: string;
  readonly detail: string;
  readonly confirmLabel: string;
  readonly onConfirm: () => void;
}

/** Operations › Checklists (FR-OPS-07…09): the index beside the checklist being read. */
export function ChecklistsPage() {
  const styles = useStyles();
  const { checklistId } = useParams();
  const definitions = useChecklistDefinitions();
  const session = useChecklistSession().data ?? null;
  const actions = useChecklistActions();
  const confirmDestructive = usePreferencesStore((state) => state.confirmDestructive);
  const [confirm, setConfirmRequest] = useState<ConfirmRequest | null>(null);
  const setConfirm = (request: ConfirmRequest | null) => {
    if (request && !confirmDestructive) request.onConfirm();
    else setConfirmRequest(request);
  };
  // Phones read checklists in focus mode by default (docs/architecture/17 §8.3.2).
  const phone = useMediaQuery(MEDIA.phone);
  const [focus, setFocus] = useState<boolean | null>(null);
  const focused = focus ?? phone;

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

  const flight = flightProgress(set, session);
  const onSetItem = (itemId: string, status: 'pending' | 'checked' | 'skipped') => {
    actions.setItem(selected.id, itemId, status);
  };
  return (
    <div className={styles.root}>
      <div className={styles.side}>
        <div className={styles.flight}>
          <span>
            FLIGHT {flight.done}/{flight.total} lists · {flight.percent} %
          </span>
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
          previous={previousChecklist(set, selected.id)}
          next={nextChecklist(set, selected.id)}
          onSetItem={onSetItem}
          onFocus={() => {
            setFocus(true);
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
      {focused ? (
        <FocusChecklist
          definition={selected}
          session={session}
          next={nextChecklist(set, selected.id)}
          onSetItem={onSetItem}
          onExit={() => {
            setFocus(false);
          }}
        />
      ) : null}
      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.title}
        detail={confirm?.detail}
        confirmLabel={confirm?.confirmLabel}
        onConfirm={() => {
          confirm?.onConfirm();
          setConfirm(null);
        }}
        onCancel={() => {
          setConfirm(null);
        }}
      />
    </div>
  );
}
