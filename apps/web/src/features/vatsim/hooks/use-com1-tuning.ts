import { useCallback } from 'react';
import { kilohertz } from '@remote-cockpit/domain';
import { useFlightDeckCommands, useSystems } from '../../flight-deck';

/**
 * Sets a station's frequency in COM1 standby, through the read-back commands of the Flight Deck
 * (ADR-0007). The pilot still swaps and calls: nothing is transmitted (FR-NET-07).
 */
export function useCom1Tuning() {
  const systems = useSystems().data ?? null;
  const commands = useFlightDeckCommands();
  const { send } = commands;
  const tune = useCallback(
    (frequency: number) => {
      send({ type: 'radio.setStandby', radio: 'com1', frequency: kilohertz(frequency) });
    },
    [send],
  );
  return {
    com1: systems?.radios.com1 ?? null,
    transponder: systems?.radios.transponderCode ?? null,
    /** `null` while no aircraft reads back its radios. */
    onTune: systems ? tune : null,
    lifecycle: commands.lifecycle(['radio.com1.standby']),
  };
}
