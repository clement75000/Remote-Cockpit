import { useMutation } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { commandTarget, type AircraftCommand, type CommandGuard } from '@remote-cockpit/domain';
import { submitCommandResponseSchema } from '@remote-cockpit/shared';
import { ApiError, postJson } from '../../../shared/api/http-client';
import { queryKeys } from '../../../shared/api/query-keys';
import { useAircraftState } from '../../../shared/api/use-telemetry-queries';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { controlLifecycle, settledIds, type ControlLifecycle } from '../models/command-lifecycle';
import { guardFor, serverGuard } from '../models/guard';
import { useCommandLog } from './use-cockpit';

interface Submission {
  readonly command: AircraftCommand;
  readonly guardConfirmed: boolean;
}

/** A guarded command waiting for the pilot's confirmation. */
export interface GuardRequest {
  readonly command: AircraftCommand;
  readonly guard: CommandGuard;
}

export interface FlightDeckCommands {
  /** Sends a command, or first asks for confirmation when it is guarded. */
  readonly send: (command: AircraftCommand) => void;
  readonly lifecycle: (targets: readonly string[]) => ControlLifecycle;
  readonly guardRequest: GuardRequest | null;
  readonly confirmGuard: () => void;
  readonly cancelGuard: () => void;
}

const without = (list: readonly string[], item: string): readonly string[] => {
  const index = list.indexOf(item);
  return index < 0 ? list : [...list.slice(0, index), ...list.slice(index + 1)];
};

/**
 * Command submission for Flight Deck controls (docs/architecture/12-state-management.md §16.3):
 * the POST in flight is the pending overlay, the server's `commands` channel then tells the
 * lifecycle, and the displayed values are always the aircraft's read-back.
 */
export function useFlightDeckCommands(): FlightDeckCommands {
  const position = useAircraftState().data?.position;
  const log = useCommandLog().data;
  const confirmDestructive = usePreferencesStore((state) => state.confirmDestructive);
  const [guardRequest, setGuardRequest] = useState<GuardRequest | null>(null);
  const [sending, setSending] = useState<readonly string[]>([]);
  /** Failures the server never saw (offline): refusals are in the server's log instead. */
  const [localErrors, setLocalErrors] = useState<ReadonlyMap<string, string>>(new Map());
  /** Commands that had already settled when this page opened (first log seen): not replayed. */
  const [past, setPast] = useState<ReadonlySet<string> | null>(null);
  if (past === null && log !== undefined) setPast(settledIds(log));

  const { mutate } = useMutation({
    mutationKey: queryKeys.submitCommand(),
    mutationFn: ({ command, guardConfirmed }: Submission) =>
      postJson('/api/v1/commands', { command, guardConfirmed }, submitCommandResponseSchema),
    onMutate: ({ command }) => {
      setSending((list) => [...list, commandTarget(command)]);
    },
    onSettled: (_data, _error, { command }) => {
      setSending((list) => without(list, commandTarget(command)));
    },
    onError: (error, { command, guardConfirmed }) => {
      if (error instanceof ApiError && error.code === 'GUARD_CONFIRMATION_REQUIRED') {
        if (guardConfirmed) return;
        if (confirmDestructive) setGuardRequest({ command, guard: serverGuard(error.message) });
        else mutate({ command, guardConfirmed: true });
        return;
      }
      if (error instanceof ApiError && error.status !== null && error.status < 500) return;
      setLocalErrors((errors) => new Map(errors).set(commandTarget(command), error.message));
    },
  });

  const submit = useCallback(
    (command: AircraftCommand, guardConfirmed: boolean) => {
      const target = commandTarget(command);
      setLocalErrors((errors) => {
        if (!errors.has(target)) return errors;
        const next = new Map(errors);
        next.delete(target);
        return next;
      });
      mutate({ command, guardConfirmed });
    },
    [mutate],
  );

  const send = useCallback(
    (command: AircraftCommand) => {
      const guard = guardFor(command, position);
      if (guard && confirmDestructive) setGuardRequest({ command, guard });
      else submit(command, guard !== null);
    },
    [position, submit, confirmDestructive],
  );

  const lifecycle = useCallback(
    (targets: readonly string[]): ControlLifecycle => {
      const current = controlLifecycle(log, targets, sending, past ?? undefined);
      const local = targets.map((target) => localErrors.get(target)).find((e) => e !== undefined);
      return local !== undefined && current.status !== 'pending'
        ? { status: 'failed', detail: local }
        : current;
    },
    [log, sending, localErrors, past],
  );

  return {
    send,
    lifecycle,
    guardRequest,
    confirmGuard: () => {
      if (guardRequest) submit(guardRequest.command, true);
      setGuardRequest(null);
    },
    cancelGuard: () => {
      setGuardRequest(null);
    },
  };
}
