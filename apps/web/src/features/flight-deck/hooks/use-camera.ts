import { useCallback, type MouseEvent } from 'react';
import {
  currentTarget,
  isShowing,
  parseTargetKey,
  targetCommand,
  type CameraDto,
  type CameraTarget,
} from '../models/camera';
import { useCameraShortcutsStore } from '../state/camera-shortcuts-store';
import { useCardViews } from './use-camera-shortcuts';
import { useCapability, useSystems } from './use-cockpit';
import { useFlightDeckCommands, type FlightDeckCommands } from './use-flight-deck-commands';

/** The simulator cameras as read back; `null` when the aircraft or the sim does not give them. */
export function useCamera(): CameraDto | null {
  const can = useCapability();
  const camera = useSystems().data?.camera ?? null;
  return can('camera') ? camera : null;
}

export interface CameraJump {
  readonly camera: CameraDto | null;
  /** Switches to a target, remembering where the camera was for RETURN. */
  readonly jump: (target: CameraTarget) => void;
  /** Back to the view before the last jump, when there is one. */
  readonly back: (() => void) | null;
}

export function useCameraJump(commands: FlightDeckCommands): CameraJump {
  const camera = useCamera();
  const previous = useCameraShortcutsStore((state) => state.previous);
  const setPrevious = useCameraShortcutsStore((state) => state.setPrevious);
  const { send } = commands;
  const jump = useCallback(
    (target: CameraTarget) => {
      if (isShowing(camera, target)) return;
      setPrevious(currentTarget(camera));
      send(targetCommand(target));
    },
    [camera, send, setPrevious],
  );
  const back =
    previous && !isShowing(camera, previous)
      ? () => {
          setPrevious(null);
          send(targetCommand(previous));
        }
      : null;
  return { camera, jump, back };
}

/**
 * FOLLOW: a press on a control of a card first brings that card's first saved view up, so the
 * pilot sees the switch move. The camera command never holds the aircraft command back.
 */
export function useCameraFollow(card: string, jump: CameraJump['jump']): (() => void) | null {
  const follow = useCameraShortcutsStore((state) => state.follow);
  const first = useCardViews(card)[0];
  const target = first === undefined ? null : parseTargetKey(first);
  return follow && target
    ? () => {
        jump(target);
      }
    : null;
}

/** Controls a press on which counts as working the card (not its camera buttons). */
const CONTROL = 'button, input, select, [role="slider"], [role="radio"], [role="switch"]';

/**
 * FOLLOW for one card: the card's capture-phase click handler, or `undefined`. It runs before
 * the control's own handler, so the camera command goes out first.
 */
export function useCardCameraFollow(card: string): ((event: MouseEvent) => void) | undefined {
  const commands = useFlightDeckCommands();
  const { jump } = useCameraJump(commands);
  const follow = useCameraFollow(card, jump);
  if (!follow) return undefined;
  return (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest('[data-camera-shortcut]') || !target.closest(CONTROL)) return;
    follow();
  };
}
