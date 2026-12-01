import { mergeClasses } from '@fluentui/react-components';
import { formatAltitude } from '../models/flight-plan-format';
import type { PlacedMarker } from '../models/flight-plan-markers';

export interface ProfileMarkerRowProps {
  readonly marker: PlacedMarker;
  /** DIST column: from the row above, or from the aircraft on the active leg. */
  readonly distance: string;
  readonly cruiseAltitudeFt: number | null;
  readonly flown: boolean;
  /** Cell and row classes of the legs table, so the row lines up with the legs. */
  readonly classes: { readonly cell: string; readonly row: string; readonly flown: string };
}

/** `(T/C)` / `(T/D)` pseudo-waypoint row of the F-PLN legs table, as the MCDU shows it. */
export function ProfileMarkerRow({
  marker,
  distance,
  cruiseAltitudeFt,
  flown,
  classes,
}: ProfileMarkerRowProps) {
  const name = marker.kind === 'toc' ? 'Top of climb' : 'Top of descent';
  return (
    <tr className={mergeClasses(classes.row, flown && classes.flown)}>
      <th className={classes.cell} scope="row">
        <abbr title={name}>{marker.ident}</abbr>
      </th>
      <td className={classes.cell} />
      <td className={classes.cell} />
      <td className={classes.cell} />
      <td className={classes.cell}>{distance}</td>
      <td className={classes.cell}>{formatAltitude(cruiseAltitudeFt)}</td>
    </tr>
  );
}
