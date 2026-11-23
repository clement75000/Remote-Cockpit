import { makeStyles } from '@fluentui/react-components';
import { useState } from 'react';
import { aviationVars } from '../theme/themes';

/** How long the green "confirmed" glow lasts. A one-shot CSS animation, so no timer. */
export const CONFIRMED_FLASH_MS = 700;

const glow = (hold: string) => ({
  '0%': { boxShadow: `0 0 0 3px ${aviationVars.avNormal}` },
  [hold]: { boxShadow: `0 0 0 3px ${aviationVars.avNormal}` },
  '100%': { boxShadow: '0 0 0 3px transparent' },
});

/**
 * Two (almost) identical animations: Griffel names keyframes by content, so they differ by 1 % to
 * get different names: switching from one to the other restarts the
 * glow on the same element, so a second confirmation flashes again without remounting (and
 * without losing focus). A box-shadow never takes layout space.
 */
export const useFlashStyles = makeStyles({
  flashA: {
    animationName: glow('60%'),
    animationDuration: `${String(CONFIRMED_FLASH_MS)}ms`,
    animationTimingFunction: 'ease-out',
  },
  flashB: {
    animationName: glow('61%'),
    animationDuration: `${String(CONFIRMED_FLASH_MS)}ms`,
    animationTimingFunction: 'ease-out',
  },
});

/**
 * Class to put on a control so it glows green once each time a command to it is confirmed: the
 * control leaves `pending` and does not end `failed`. A control that was already settled when it
 * appeared does not glow, so opening a page never flashes old confirmations.
 */
export function useSettleFlash(pending: boolean, failed: boolean): string | undefined {
  const styles = useFlashStyles();
  const [wasPending, setWasPending] = useState(pending);
  const [flashes, setFlashes] = useState(0);
  if (wasPending !== pending) {
    // Adjusting state while rendering (React's "storing information from previous renders").
    setWasPending(pending);
    if (wasPending && !failed) setFlashes(flashes + 1);
  }
  if (flashes === 0) return undefined;
  return flashes % 2 === 1 ? styles.flashA : styles.flashB;
}
