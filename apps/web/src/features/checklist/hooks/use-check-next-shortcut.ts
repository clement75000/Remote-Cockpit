import { useEffect } from 'react';
import { nextPendingItem } from '../models/checklist-view';
import {
  useChecklistActions,
  useChecklistDefinitions,
  useChecklistSession,
} from './use-checklists';

/** Alt+C, from any page: checks the next line of the checklist due (docs/architecture/17 §4.2). */
export function useCheckNextShortcut(): void {
  const set = useChecklistDefinitions().data;
  const session = useChecklistSession().data ?? null;
  const actions = useChecklistActions();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.code !== 'KeyC') return;
      const definition = set?.checklists.find((checklist) => checklist.id === session?.due);
      const pending = definition ? nextPendingItem(definition, session) : null;
      if (!definition || !pending) return;
      event.preventDefault();
      actions.setItem(definition.id, pending.id, 'checked');
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [set, session, actions]);
}
