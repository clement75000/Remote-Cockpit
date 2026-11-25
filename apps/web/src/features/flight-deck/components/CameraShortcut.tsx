import {
  Button,
  Menu,
  MenuDivider,
  MenuGroup,
  MenuGroupHeader,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { ArrowUndo20Regular, Camera20Regular } from '@fluentui/react-icons';
import { touchTarget } from '@remote-cockpit/ui';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { useCameraJump } from '../hooks/use-camera';
import {
  addShortcut,
  currentTarget,
  isShowing,
  MAX_SHORTCUTS,
  parseTargetKey,
  targetKey,
  targetLabel,
  type CameraTarget,
} from '../models/camera';
import {
  useCardViews,
  useSaveCardViews,
  useUploadLocalCameraShortcuts,
} from '../hooks/use-camera-shortcuts';
import { CameraAddMenu } from './CameraAddMenu';

const useStyles = makeStyles({
  root: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalXXS },
  chip: { minWidth: 0, paddingInline: tokens.spacingHorizontalS },
  /** 44 px touch area (NFR-05) that overhangs the 24 px icon, so the card heading keeps its height. */
  menuKey: {
    minWidth: touchTarget.minimum,
    minHeight: touchTarget.minimum,
    marginBlock: `calc((24px - ${touchTarget.minimum}) / 2)`,
  },
});

export interface CameraShortcutProps {
  /** The card's heading id: where its views are saved. */
  readonly card: string;
  /** The card legend, for spoken names. */
  readonly title: string;
}

/**
 * Camera views pinned on a card: one press brings the view up in the simulator before the pilot
 * works the panel. Hidden when the simulator cameras are not available.
 */
export function CameraShortcut({ card, title }: CameraShortcutProps) {
  const styles = useStyles();
  const commands = useFlightDeckCommands();
  const { camera, jump, back } = useCameraJump(commands);
  const keys = useCardViews(card);
  const save = useSaveCardViews();
  useUploadLocalCameraShortcuts();
  const add = (target: CameraTarget) => {
    save(card, addShortcut(keys, target));
  };
  const remove = (key: string) => {
    save(
      card,
      keys.filter((candidate) => candidate !== key),
    );
  };
  if (!camera) return null;
  const targets = keys.flatMap((key) => {
    const target = parseTargetKey(key);
    return target ? [target] : [];
  });
  const current = currentTarget(camera);
  const saved = current !== null && keys.includes(targetKey(current));
  const go = (target: CameraTarget) => () => {
    jump(target);
  };

  return (
    <div className={styles.root} data-camera-shortcut="">
      {targets.slice(0, 2).map((target) => (
        <Button
          key={targetKey(target)}
          size="small"
          className={styles.chip}
          appearance={isShowing(camera, target) ? 'primary' : 'secondary'}
          aria-pressed={isShowing(camera, target)}
          aria-label={`Show ${targetLabel(target)} camera view for ${title}`}
          onClick={go(target)}
        >
          {targetLabel(target)}
        </Button>
      ))}
      <Menu>
        <MenuTrigger disableButtonEnhancement>
          <Button
            size="small"
            appearance="subtle"
            className={styles.menuKey}
            icon={<Camera20Regular />}
            aria-label={`Camera views for ${title}`}
          />
        </MenuTrigger>
        <MenuPopover>
          <MenuList>
            {targets.map((target) => (
              <MenuItem key={targetKey(target)} onClick={go(target)}>
                {targetLabel(target)}
              </MenuItem>
            ))}
            {back ? (
              <MenuItem icon={<ArrowUndo20Regular />} onClick={back}>
                Return to previous view
              </MenuItem>
            ) : null}
            {targets.length > 0 || back ? <MenuDivider /> : null}
            <MenuItem
              disabled={current === null || saved || keys.length >= MAX_SHORTCUTS}
              onClick={() => {
                if (current) add(current);
              }}
            >
              {current && !saved
                ? `Save current view (${targetLabel(current)})`
                : 'Save current view'}
            </MenuItem>
            <CameraAddMenu
              camera={camera}
              saved={keys}
              full={keys.length >= MAX_SHORTCUTS}
              onAdd={add}
            />
            {targets.length > 0 ? (
              <MenuGroup>
                <MenuGroupHeader>Remove</MenuGroupHeader>
                {targets.map((target) => (
                  <MenuItem
                    key={targetKey(target)}
                    onClick={() => {
                      remove(targetKey(target));
                    }}
                  >
                    {`Remove ${targetLabel(target)}`}
                  </MenuItem>
                ))}
              </MenuGroup>
            ) : null}
          </MenuList>
        </MenuPopover>
      </Menu>
    </div>
  );
}
