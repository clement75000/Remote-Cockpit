import { Button, makeStyles, mergeClasses } from '@fluentui/react-components';
import { Add20Regular, Subtract20Regular } from '@fluentui/react-icons';
import { VIEWS_3D, type View3d } from '../models/view-3d';
import { RecenterKey } from './RecenterKey';
import { useMapControlStyles } from './map-control-styles';

// One column of equal keys: Fluent caps the width of a key that has only an icon.
const useStyles = makeStyles({ key: { maxWidth: 'none' } });

export interface Path3dControlsProps {
  readonly view: View3d;
  readonly onSelectView: (view: View3d) => void;
  readonly follow: boolean;
  readonly onRecenter: () => void;
  readonly onZoomIn: () => void;
  readonly onZoomOut: () => void;
}

/** The keys of the 3D vertical path: how to look at it, zoom, and back to the aircraft. */
export function Path3dControls(props: Path3dControlsProps) {
  const styles = useMapControlStyles();
  const key = mergeClasses(styles.button, styles.labelled, useStyles().key);
  return (
    <>
      {props.follow ? null : <RecenterKey onRecenter={props.onRecenter} />}
      <div
        className={styles.root}
        role="toolbar"
        aria-label="3D view controls"
        aria-orientation="vertical"
      >
        {VIEWS_3D.map(({ id, label, name }) => {
          // A map the pilot turned by hand shows none of the views.
          const shown = props.follow && props.view === id;
          return (
            <Button
              key={id}
              className={key}
              appearance={shown ? 'primary' : 'secondary'}
              aria-label={name}
              aria-pressed={shown}
              onClick={() => {
                props.onSelectView(id);
              }}
            >
              {label}
            </Button>
          );
        })}
        <Button
          className={key}
          icon={<Add20Regular />}
          aria-label="Zoom in"
          onClick={props.onZoomIn}
        />
        <Button
          className={key}
          icon={<Subtract20Regular />}
          aria-label="Zoom out"
          onClick={props.onZoomOut}
        />
      </div>
    </>
  );
}
