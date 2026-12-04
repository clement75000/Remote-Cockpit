import {
  Button,
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  mergeClasses,
} from '@fluentui/react-components';
import { FullScreenMaximize24Regular, MoreHorizontal24Regular } from '@fluentui/react-icons';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { ProgressSegments } from '@remote-cockpit/ui';
import type {
  ChecklistDefinitionDto,
  ChecklistSessionDto,
  SetChecklistItemRequest,
} from '@remote-cockpit/shared';
import {
  PHASE_LABELS,
  checklistProgress,
  checklistUrl,
  itemSegments,
  nextPendingItem,
  statusOf,
  tapStatus,
} from '../models/checklist-view';
import { ChecklistItemRow } from './ChecklistItemRow';
import { useChecklistViewStyles } from './checklist-view-styles';
import { IconHeading } from '../../../shared/components/IconHeading';

export interface ChecklistViewProps {
  readonly definition: ChecklistDefinitionDto;
  readonly session: ChecklistSessionDto | null;
  readonly previous: ChecklistDefinitionDto | null;
  readonly next: ChecklistDefinitionDto | null;
  readonly onSetItem: (itemId: string, status: SetChecklistItemRequest['status']) => void;
  readonly onReset: () => void;
  readonly onFocus: () => void;
}

/**
 * One checklist (docs/architecture/17 §8.3.1): previous / current / next one touch away, the
 * progress per line, the next line marked, and the CHECK key in the thumb zone. RESET sits in the
 * ⋯ menu, never beside the primary key.
 */
export function ChecklistView(props: ChecklistViewProps) {
  const { definition, session, previous, next, onSetItem, onReset, onFocus } = props;
  const styles = useChecklistViewStyles();
  const pending = nextPendingItem(definition, session);
  const progress = checklistProgress(definition, session);
  const due = session?.due === definition.id;
  const list = useRef<HTMLUListElement>(null);
  // The next line stays in the middle third of the list.
  useEffect(() => {
    list.current
      ?.querySelector('[data-next="true"]')
      ?.scrollIntoView({ block: 'center', behavior: 'auto' });
  }, [pending?.id]);

  return (
    <section className={styles.root} aria-labelledby="checklist-title">
      <div className={styles.nav}>
        {previous ? (
          <Link className={styles.neighbour} to={checklistUrl(previous.id)}>
            ‹ <span className={styles.neighbourName}>{previous.title}</span>
          </Link>
        ) : (
          <span />
        )}
        <IconHeading icon="checklist" id="checklist-title" className={styles.title}>
          {definition.title}
        </IconHeading>
        {next ? (
          <Link
            className={mergeClasses(styles.neighbour, styles.nextLink)}
            to={checklistUrl(next.id)}
          >
            <span className={styles.neighbourName}>{next.title}</span> ›
          </Link>
        ) : (
          <span />
        )}
      </div>
      <div className={styles.meta}>
        <span>
          {PHASE_LABELS[definition.phase]}
          {due ? <span className={styles.due}> · DUE</span> : null}
        </span>
        {pending ? (
          <span>
            {progress.done} / {progress.total} · {progress.percent} %
          </span>
        ) : (
          <span className={styles.done}>
            <span aria-hidden="true">✓ </span>
            <span>Checklist complete</span>
          </span>
        )}
      </div>
      <ProgressSegments
        segments={itemSegments(definition, session)}
        label={`${definition.title} progress`}
      />
      <ul ref={list} className={styles.items} aria-label={`${definition.title} items`}>
        {definition.items.map((item) => {
          const status = statusOf(session, definition.id, item.id);
          return (
            <li key={item.id} data-next={item.id === pending?.id}>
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
              <span className={styles.primaryLabel}>
                CHECK{' '}
                <span className={styles.primaryItem}>
                  {pending.challenge} … {pending.response}
                </span>
              </span>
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
          <Link className={mergeClasses(styles.next, styles.span2)} to={checklistUrl(next.id)}>
            NEXT: {next.title} ›
          </Link>
        ) : (
          <span className={styles.span2} />
        )}
        <Button
          className={styles.secondary}
          size="large"
          icon={<FullScreenMaximize24Regular />}
          aria-label="Focus mode"
          onClick={onFocus}
        />
        <Menu>
          <MenuTrigger disableButtonEnhancement>
            <Button
              className={styles.secondary}
              size="large"
              icon={<MoreHorizontal24Regular />}
              aria-label="More checklist actions"
            />
          </MenuTrigger>
          <MenuPopover>
            <MenuList>
              <MenuItem
                className={styles.menuItem}
                disabled={progress.done === 0}
                onClick={onReset}
              >
                RESET
              </MenuItem>
            </MenuList>
          </MenuPopover>
        </Menu>
      </div>
    </section>
  );
}
