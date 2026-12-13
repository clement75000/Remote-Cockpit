import { Body1, Field, Slider, Switch } from '@fluentui/react-components';
import { TRAVEL_HOLD_MAX_SEC, TRAVEL_HOLD_MIN_SEC } from '@remote-cockpit/domain';
import { useCameraShortcutsStore } from '../state/camera-shortcuts-store';
import { useCameraTravelStore } from '../state/camera-travel-store';

/** Settings › Preferences › Cameras: card camera shortcuts, and the travelling plans' hold time. */
export function CameraSettings() {
  const follow = useCameraShortcutsStore((state) => state.follow);
  const setFollow = useCameraShortcutsStore((state) => state.setFollow);
  const holdSec = useCameraTravelStore((state) => state.holdSec);
  const setHoldSec = useCameraTravelStore((state) => state.setHoldSec);
  return (
    <>
      <Body1 as="p">
        Save camera views on any flight deck card with its camera button, then bring them up with
        one press.
      </Body1>
      <Switch
        checked={follow}
        label="Follow: show a card's first saved view when one of its controls is used"
        onChange={(_event, data) => {
          setFollow(data.checked);
        }}
      />
      <Field
        label={`Fixed views: hold each shot ${String(holdSec)} s`}
        hint="Travelling plans Fixed cuts, Seats & windows and Exterior cams (CAM › VIEWS)."
      >
        <Slider
          min={TRAVEL_HOLD_MIN_SEC}
          max={TRAVEL_HOLD_MAX_SEC}
          step={1}
          value={holdSec}
          aria-valuetext={`${String(holdSec)} seconds`}
          onChange={(_event, data) => {
            setHoldSec(data.value);
          }}
        />
      </Field>
    </>
  );
}
