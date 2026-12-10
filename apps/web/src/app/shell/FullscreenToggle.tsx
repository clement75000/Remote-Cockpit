import { ToggleButton, makeStyles } from '@fluentui/react-components';
import { FullScreenMaximize24Regular, FullScreenMinimize24Regular } from '@fluentui/react-icons';
import { useEffect, useState } from 'react';
import { touchTarget } from '@remote-cockpit/ui';

const useStyles = makeStyles({
  button: {
    minWidth: touchTarget.standard,
    minHeight: touchTarget.standard,
    ['@media (max-width: 767px), (max-height: 499px)']: {
      minWidth: touchTarget.minimum,
      minHeight: touchTarget.minimum,
    },
    // Phone portrait: the one-row strip has no room left (Settings would leave the screen);
    // Alt+F still works, and an app added to the Home Screen opens full screen anyway.
    '@media (max-width: 599px)': { display: 'none' },
  },
});

/** The browser can put the page in full screen (iPhone Safari cannot). */
export const fullscreenSupported = (): boolean =>
  typeof document !== 'undefined' &&
  document.fullscreenEnabled &&
  typeof document.documentElement.requestFullscreen === 'function';

const isFullscreen = (): boolean =>
  typeof document !== 'undefined' && document.fullscreenElement !== null;

/** Enters or leaves full screen. A refusal (no user gesture, a policy) changes nothing. */
export function toggleFullscreen(): void {
  if (isFullscreen()) {
    void document.exitFullscreen().catch(() => undefined);
  } else {
    void document.documentElement
      .requestFullscreen({ navigationUI: 'hide' })
      .catch(() => undefined);
  }
}

/**
 * Status strip › full-screen key: hides the browser's bars, so the tablet is all cockpit. Absent
 * where the browser has no full screen (iPhone: add the app to the Home Screen instead). F11 and
 * Esc keep working; the key follows them through `fullscreenchange`.
 */
export function FullscreenToggle() {
  const styles = useStyles();
  const [on, setOn] = useState(isFullscreen);
  useEffect(() => {
    const sync = () => {
      setOn(isFullscreen());
    };
    document.addEventListener('fullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
    };
  }, []);
  if (!fullscreenSupported()) return null;
  return (
    <ToggleButton
      className={styles.button}
      appearance="subtle"
      icon={on ? <FullScreenMinimize24Regular /> : <FullScreenMaximize24Regular />}
      aria-label="Full screen"
      title={on ? 'Leave full screen' : 'Full screen'}
      checked={on}
      onClick={toggleFullscreen}
    />
  );
}
