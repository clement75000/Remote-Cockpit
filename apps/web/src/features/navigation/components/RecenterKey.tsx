import { Button } from '@fluentui/react-components';
import { Target24Regular } from '@fluentui/react-icons';
import { useMapControlStyles } from './map-control-styles';

/** Shown once the pilot has moved the map away from the aircraft: back to it, and follow. */
export function RecenterKey({ onRecenter }: { readonly onRecenter: () => void }) {
  const styles = useMapControlStyles();
  return (
    <Button
      className={styles.recenter}
      appearance="primary"
      icon={<Target24Regular />}
      aria-label="Recenter on aircraft"
      onClick={onRecenter}
    >
      RECENTER
    </Button>
  );
}
