import { Body1, Switch } from '@fluentui/react-components';
import { useCameraShortcutsStore } from '../state/camera-shortcuts-store';

/** Settings › Preferences › Cameras: how card camera shortcuts behave. */
export function CameraSettings() {
  const follow = useCameraShortcutsStore((state) => state.follow);
  const setFollow = useCameraShortcutsStore((state) => state.setFollow);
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
    </>
  );
}
