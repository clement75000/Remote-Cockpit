import { Tab, TabList, makeStyles, tokens } from '@fluentui/react-components';
import type { CameraViewType } from '@remote-cockpit/domain';
import { aviationVars, visuallyHidden } from '@remote-cockpit/ui';
import { useState } from 'react';
import { ICONS, type IconName } from '../../../shared/icons';
import type { ControlLifecycle } from '../models/command-lifecycle';
import { targetKey, viewOptions, type CameraDto } from '../models/camera';
import { ControlPanel } from './ControlPanel';
import { SwitchControl } from './SwitchControl';

/** The numbered view families, in the order a pilot reaches for them. */
const FAMILIES: readonly {
  readonly type: CameraViewType;
  readonly tab: string;
  /** Spoken name of the family's keys: `Camera instruments`. */
  readonly name: string;
  readonly icon: IconName;
}[] = [
  { type: 'pilot', tab: 'SEATS', name: 'cockpit seats', icon: 'cameraSeats' },
  { type: 'instrument', tab: 'INSTRUMENTS', name: 'instruments', icon: 'cameraInstruments' },
  { type: 'quickview', tab: 'QUICKVIEWS', name: 'quickviews', icon: 'cameraQuickviews' },
  { type: 'externalQuickview', tab: 'EXTERNAL', name: 'external views', icon: 'cameraExternal' },
  { type: 'fixed', tab: 'AIRCRAFT CAMS', name: 'aircraft cameras', icon: 'cameraFixed' },
];

const useStyles = makeStyles({
  body: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM, width: '100%' },
  tabs: { flexWrap: 'wrap', marginInline: `calc(-1 * ${tokens.spacingHorizontalS})` },
  // The family the simulator shows now: a dot in the selected colour, said as "showing".
  live: {
    width: '8px',
    height: '8px',
    marginInlineStart: tokens.spacingHorizontalXS,
    borderRadius: tokens.borderRadiusCircular,
    backgroundColor: aviationVars.avSelected,
    display: 'inline-block',
    verticalAlign: 'middle',
  },
  hidden: visuallyHidden,
});

export interface CameraViewsPanelProps {
  readonly camera: CameraDto;
  readonly lifecycle: ControlLifecycle;
  /** A target key (`instrument:3`). */
  readonly onSelect: (key: string) => void;
}

/**
 * VIEWS: every numbered view the aircraft has, one family at a time behind tabs, so the page fits
 * one tablet screen. The tab opens on the family the simulator shows, and follows it when the
 * camera moves to another family (a card shortcut, FOLLOW, another device).
 */
export function CameraViewsPanel({ camera, lifecycle, onSelect }: CameraViewsPanelProps) {
  const styles = useStyles();
  const families = FAMILIES.filter(({ type }) => camera.viewCounts[type] > 0);
  const liveType = camera.view?.type ?? null;
  const [tab, setTab] = useState<CameraViewType | null>(liveType);
  const [seenLive, setSeenLive] = useState(liveType);
  if (liveType !== seenLive) {
    setSeenLive(liveType);
    if (liveType) setTab(liveType);
  }
  const family = families.find(({ type }) => type === tab) ?? families[0];
  if (!family) return null;
  const value =
    camera.view?.type === family.type
      ? targetKey({ kind: 'view', view: family.type, index: camera.view.index })
      : null;
  return (
    <ControlPanel title="VIEWS" id="camera-views-title" icon="cameraQuickviews" camera={false} top>
      <div className={styles.body}>
        <TabList
          className={styles.tabs}
          size="medium"
          selectedValue={family.type}
          onTabSelect={(_, data) => {
            const next = FAMILIES.find(({ type }) => type === data.value);
            if (next) setTab(next.type);
          }}
          aria-label="Camera view families"
        >
          {families.map(({ type, tab: label, icon }) => {
            const Icon = ICONS[icon];
            return (
              <Tab key={type} value={type} icon={<Icon />}>
                {label}
                {type === liveType ? (
                  <>
                    <span className={styles.live} aria-hidden />
                    <span className={styles.hidden}>showing now</span>
                  </>
                ) : null}
              </Tab>
            );
          })}
        </TabList>
        <div role="tabpanel" aria-label={family.tab}>
          <SwitchControl
            label={family.tab}
            accessibleLabel={`Camera ${family.name}`}
            hideLabel
            options={viewOptions(family.type, camera)}
            value={value}
            lifecycle={lifecycle}
            onSelect={onSelect}
          />
        </div>
      </div>
    </ControlPanel>
  );
}
