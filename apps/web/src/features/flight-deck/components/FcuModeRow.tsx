import { makeStyles, tokens } from '@fluentui/react-components';
import type { AutoflightDto, SystemsDto } from '@remote-cockpit/shared';
import { AnnunciatorButton, touchTarget } from '@remote-cockpit/ui';
import type { AircraftCommand } from '@remote-cockpit/domain';
import type { ReactNode } from 'react';
import { annunciator, type ControlLifecycle } from '../models/command-lifecycle';

const useStyles = makeStyles({
  row: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: touchTarget.gap,
    alignItems: 'center',
  },
  spacer: { flexGrow: 1 },
  caption: {
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    color: tokens.colorNeutralForeground3,
  },
});

export interface FcuModeRowProps {
  readonly autoflight: NonNullable<AutoflightDto>;
  readonly systems: SystemsDto;
  readonly fcu: boolean;
  readonly efis: boolean;
  readonly lifecycle: (targets: readonly string[]) => ControlLifecycle;
  readonly send: (command: AircraftCommand) => void;
  /** The glareshield's MASTER WARN and MASTER CAUT, beside FD · LS on the same row. */
  readonly masters?: ReactNode;
}

/**
 * The EFIS side of the glareshield and the FCU mode keys (docs/architecture/17 §8.2.1): FD and LS
 * on the left with MASTER WARN and MASTER CAUT beside them, then SPD/MACH, HDG-V/S / TRK-FPA and the ALT increment.
 */
export function FcuModeRow({
  autoflight: a,
  systems,
  fcu,
  efis,
  lifecycle,
  send,
  masters,
}: FcuModeRowProps) {
  const styles = useStyles();
  const fd = annunciator(a.flightDirector, lifecycle(['autoflight.fd']));
  const ls = systems?.efis.capt.ls ?? null;
  const lsShown = ls === null ? null : annunciator(ls, lifecycle(['efis.capt.ls']));
  const unit = annunciator(false, lifecycle(['fcu.speedUnit']));
  const trk = annunciator(a.trkFpa, lifecycle(['fcu.trkFpa']));
  const inc = annunciator(a.altitudeIncrement === 1000, lifecycle(['fcu.altitudeIncrement']));
  return (
    <div className={styles.row}>
      <AnnunciatorButton
        label="FD"
        accessibleName="Flight directors"
        state={fd.state}
        lit={fd.lit}
        onPress={() => {
          send({ type: 'autoflight.set', button: 'fd', on: !a.flightDirector });
        }}
      />
      {efis && lsShown && ls !== null ? (
        <AnnunciatorButton
          label="LS"
          accessibleName="Captain LS"
          state={lsShown.state}
          lit={lsShown.lit}
          onPress={() => {
            send({ type: 'efis.ls', side: 'capt', on: !ls });
          }}
        />
      ) : null}
      {masters}
      <span className={styles.spacer} />
      {fcu ? (
        <>
          <AnnunciatorButton
            label="SPD/MACH"
            accessibleName={`Speed or Mach, now ${a.speedUnit === 'mach' ? 'Mach' : 'knots'}`}
            state={unit.state}
            lit={false}
            onPress={() => {
              send({ type: 'fcu.setSpeedUnit', unit: a.speedUnit === 'mach' ? 'kt' : 'mach' });
            }}
          />
          <AnnunciatorButton
            label={a.trkFpa ? 'TRK-FPA' : 'HDG-V/S'}
            accessibleName={`Heading and vertical speed, or track and flight path angle, now ${a.trkFpa ? 'track' : 'heading'}`}
            state={trk.state}
            lit={false}
            onPress={() => {
              send({ type: 'fcu.setTrkFpa', on: !a.trkFpa });
            }}
          />
          <AnnunciatorButton
            label={`ALT ${String(a.altitudeIncrement)}`}
            accessibleName={`Altitude increment, now ${String(a.altitudeIncrement)} feet`}
            state={inc.state}
            lit={false}
            onPress={() => {
              send({
                type: 'fcu.setAltitudeIncrement',
                increment: a.altitudeIncrement === 1000 ? 100 : 1000,
              });
            }}
          />
        </>
      ) : null}
    </div>
  );
}
