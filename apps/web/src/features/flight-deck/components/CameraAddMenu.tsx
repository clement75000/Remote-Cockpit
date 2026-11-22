import { Menu, MenuItem, MenuList, MenuPopover, MenuTrigger } from '@fluentui/react-components';
import {
  targetGroups,
  targetKey,
  targetLabel,
  type CameraDto,
  type CameraTarget,
} from '../models/camera';

export interface CameraAddMenuProps {
  readonly camera: CameraDto;
  /** Target keys already saved on the card. */
  readonly saved: readonly string[];
  readonly full: boolean;
  readonly onAdd: (target: CameraTarget) => void;
}

/** "Add a view": any view the aircraft has, by family, without switching to it first. */
export function CameraAddMenu({ camera, saved, full, onAdd }: CameraAddMenuProps) {
  return (
    <Menu>
      <MenuTrigger disableButtonEnhancement>
        <MenuItem disabled={full}>Add a view</MenuItem>
      </MenuTrigger>
      <MenuPopover>
        <MenuList>
          {targetGroups(camera).map((group) => (
            <Menu key={group.title}>
              <MenuTrigger disableButtonEnhancement>
                <MenuItem>{group.title}</MenuItem>
              </MenuTrigger>
              <MenuPopover>
                <MenuList>
                  {group.targets.map((target) => (
                    <MenuItem
                      key={targetKey(target)}
                      disabled={saved.includes(targetKey(target))}
                      onClick={() => {
                        onAdd(target);
                      }}
                    >
                      {targetLabel(target)}
                    </MenuItem>
                  ))}
                </MenuList>
              </MenuPopover>
            </Menu>
          ))}
        </MenuList>
      </MenuPopover>
    </Menu>
  );
}
