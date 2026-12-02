import { SearchBox, ToggleButton, makeStyles, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
import { STATION_TYPES, type StationFilter } from '../models/station-filter';

const useStyles = makeStyles({
  bar: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
  },
  search: { flex: '1 1 14em', maxWidth: '22em', minHeight: touchTarget.standard },
  /**
   * One row whatever the width: on a phone it scrolls sideways (a swipe) instead of wrapping onto
   * three rows above the stations.
   */
  types: {
    display: 'flex',
    flex: '1 1 20em',
    minWidth: 0,
    gap: tokens.spacingHorizontalXS,
    overflowX: 'auto',
    overscrollBehaviorX: 'contain',
    touchAction: 'pan-x',
    scrollbarWidth: 'none',
  },
  type: { minHeight: touchTarget.standard, minWidth: '5em', flexShrink: 0, userSelect: 'none' },
});

export interface StationFilterBarProps {
  readonly filter: StationFilter;
  readonly onChange: (filter: StationFilter) => void;
}

/** Search box and station-type keys above the ATC list. */
export function StationFilterBar({ filter, onChange }: StationFilterBarProps) {
  const styles = useStyles();
  return (
    <div className={styles.bar}>
      <SearchBox
        className={styles.search}
        aria-label="Search ATC by airport, callsign or frequency"
        placeholder="Search ICAO, name, callsign, frequency"
        value={filter.query}
        onChange={(_, data) => {
          onChange({ ...filter, query: data.value });
        }}
      />
      <div role="group" aria-label="Station type" className={styles.types}>
        {STATION_TYPES.map(({ value, label }) => (
          <ToggleButton
            key={value}
            className={styles.type}
            appearance={filter.type === value ? 'primary' : 'subtle'}
            checked={filter.type === value}
            onClick={() => {
              onChange({ ...filter, type: value });
            }}
          >
            {label}
          </ToggleButton>
        ))}
      </div>
    </div>
  );
}
