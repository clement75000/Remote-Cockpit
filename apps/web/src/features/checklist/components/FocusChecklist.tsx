import { Button, mergeClasses } from '@fluentui/react-components';
import { Dismiss24Regular } from '@fluentui/react-icons';
import { useEffect, useId } from 'react';
import { Link } from 'react-router';
import { ProgressSegments } from '@remote-cockpit/ui';
import type {
  ChecklistDefinitionDto,
  ChecklistSessionDto,
  SetChecklistItemRequest,
} from '@remote-cockpit/shared';
import {
  checklistProgress,
  checklistUrl,
  isDone,
  itemSegments,
  nextPendingItem,
  statusOf,
} from '../models/checklist-view';
import { useFocusStyles } from './focus-styles';
import { IconHeading } from '../../../shared/components/IconHeading';

export interface FocusChecklistProps {
  readonly definition: ChecklistDefinitionDto;
  readonly session: ChecklistSessionDto | null;
  readonly next: ChecklistDefinitionDto | null;
  readonly onSetItem: (itemId: string, status: SetChecklistItemRequest['status']) => void;
  readonly onExit: () => void;
}

/**
 * Focus mode (docs/architecture/17 §8.3.2): one line, huge, with the previous line above and the
 * next below; CHECK is the largest target of the app. Tap only (no swipes). Keyboard: Space or
 * Enter checks, S skips, Backspace goes back one line, Esc leaves.
 */
export function FocusChecklist({
  definition,
  session,
  next,
  onSetItem,
  onExit,
}: FocusChecklistProps) {
  const styles = useFocusStyles();
  const pending = nextPendingItem(definition, session);
  const progress = checklistProgress(definition, session);
  const index = pending ? definition.items.findIndex((item) => item.id === pending.id) : -1;
  const after = index >= 0 ? definition.items[index + 1] : undefined;
  const lastDone = definition.items.findLast((item) =>
    isDone(statusOf(session, definition.id, item.id)),
  );
  const checkId = useId();
  useEffect(() => {
    document.getElementById(checkId)?.focus();
  }, [checkId, pending?.id]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'Escape') onExit();
      else if (pending && (event.key === ' ' || event.key === 'Enter')) {
        // The focused CHECK key handles its own Enter/Space.
        if (event.target instanceof HTMLElement && event.target.id === checkId) return;
        onSetItem(pending.id, 'checked');
      } else if (pending && event.key.toLowerCase() === 's') onSetItem(pending.id, 'skipped');
      else if (event.key === 'Backspace' && lastDone) onSetItem(lastDone.id, 'pending');
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [pending, lastDone, onSetItem, onExit, checkId]);

  return (
    <section className={styles.root} role="dialog" aria-modal="false" aria-labelledby="focus-title">
      <div className={styles.header}>
        <IconHeading icon="checklist" id="focus-title" className={styles.title}>
          {definition.title}
        </IconHeading>
        <span className={styles.count}>
          {progress.done}/{progress.total}
        </span>
        <Button
          className={styles.close}
          appearance="subtle"
          icon={<Dismiss24Regular />}
          aria-label="Leave focus mode"
          onClick={onExit}
        />
      </div>
      <ProgressSegments
        segments={itemSegments(definition, session)}
        label={`${definition.title} progress`}
      />
      <div className={styles.body}>
        {pending ? (
          <>
            {lastDone ? (
              <p className={styles.dim}>
                ✓ {lastDone.challenge} … {lastDone.response}
              </p>
            ) : null}
            <p className={styles.challenge}>{pending.challenge}</p>
            <p className={mergeClasses(styles.challenge, styles.response)}>{pending.response}</p>
            {pending.sensed ? (
              <p className={styles.sensed}>ⓘ Sensed: the aircraft ticks this line by itself.</p>
            ) : null}
            {after ? (
              <p className={styles.dim}>
                next: {after.challenge} … {after.response}
              </p>
            ) : null}
          </>
        ) : (
          <p className={mergeClasses(styles.challenge, styles.complete)}>
            {definition.title} — COMPLETE ✓
          </p>
        )}
      </div>
      {pending ? (
        <>
          <Button
            id={checkId}
            className={styles.check}
            appearance="primary"
            aria-label={`Check ${pending.challenge}, ${pending.response}`}
            onClick={() => {
              onSetItem(pending.id, 'checked');
            }}
          >
            CHECK
          </Button>
          <div className={styles.row}>
            <Button
              className={styles.secondary}
              size="large"
              onClick={() => {
                onSetItem(pending.id, 'skipped');
              }}
            >
              SKIP
            </Button>
            <Button
              className={styles.secondary}
              size="large"
              disabled={!lastDone}
              onClick={() => {
                if (lastDone) onSetItem(lastDone.id, 'pending');
              }}
            >
              ◀ BACK
            </Button>
          </div>
        </>
      ) : next ? (
        <Link className={styles.next} to={checklistUrl(next.id)}>
          START {next.title} ›
        </Link>
      ) : null}
    </section>
  );
}
