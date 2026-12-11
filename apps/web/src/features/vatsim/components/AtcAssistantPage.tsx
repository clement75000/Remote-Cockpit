import {
  Body1,
  Button,
  Field,
  Input,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
import { useOwnNetworkSession } from '../../../shared/api/use-network-queries';
import { useClearanceChecks } from '../hooks/use-clearance-checks';
import {
  filedDeparture,
  type AtcAssignment,
  type Clearance,
  type FiledDeparture,
} from '../models/clearance';
import { sessionSummary } from '../models/network-view';
import { useClearanceStore } from '../state/clearance-store';
import { useOnlineStyles } from './online-styles';
import { Card } from '../../../shared/components/Card';
import { ClearanceChecksCard } from './ClearanceChecksCard';

const useStyles = makeStyles({
  /** The page's own width decides the layout (container query), not the screen's. */
  frame: { containerType: 'inline-size' },
  // The clearance beside its checks on a tablet, stacked on a phone.
  columns: {
    display: 'grid',
    gap: tokens.spacingHorizontalL,
    gridTemplateColumns: 'minmax(0, 1fr)',
    alignItems: 'stretch',
    '@container (min-width: 820px)': { gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)' },
  },
  // Short fields (squawk, runway, frequency): two abreast even on a phone.
  form: {
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 6.5rem), 1fr))',
  },
  // A field takes its column, never its native input's ~20 characters: in the monospace font
  // that was wider than a column on a tablet, and the inputs ran over each other and the card.
  field: { minWidth: 0 },
  // What the pilot copied is read back in flight: value size, not body size.
  input: {
    minHeight: touchTarget.standard,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase400,
    width: '100%',
    minWidth: 0,
  },
  inputElement: { width: '100%', minWidth: 0 },
  wide: { gridColumn: '1 / -1' },
  actions: { display: 'flex', gap: touchTarget.gap, flexWrap: 'wrap' },
  action: { minHeight: touchTarget.standard },
  // Clear wipes the copied clearance: kept apart from the routine key.
  clear: { minHeight: touchTarget.standard, marginInlineStart: 'auto' },
});

const FIELDS: readonly {
  key: keyof Clearance;
  label: string;
  placeholder: string;
  wide?: boolean;
}[] = [
  { key: 'clearedTo', label: 'Cleared to', placeholder: 'EGLL' },
  { key: 'runway', label: 'Runway', placeholder: '27L' },
  { key: 'sid', label: 'SID', placeholder: 'OPALE1A' },
  { key: 'initialAltitude', label: 'Initial climb', placeholder: '5000 / FL70' },
  { key: 'squawk', label: 'Squawk', placeholder: '4721' },
  { key: 'departureFrequency', label: 'Departure', placeholder: '133.375' },
  { key: 'taxi', label: 'Taxi', placeholder: 'Taxi via A B hold short 27L', wide: true },
];

/**
 * Where a field's value came from, when the network gave it: ATC's assignment, or the filed
 * plan (only what was filed: ATC may clear another runway or SID, so it is to be confirmed).
 */
function fieldSource(
  field: keyof Clearance,
  clearance: Clearance,
  assigned: AtcAssignment,
  filed: FiledDeparture,
): string | null {
  const value = clearance[field];
  if (value === '') return null;
  if ((field === 'squawk' || field === 'clearedTo') && assigned[field] === value)
    return 'Assigned by ATC';
  if ((field === 'sid' || field === 'runway') && filed[field] === value)
    return 'From filed plan, confirm with ATC';
  return null;
}

/**
 * Online › ATC assistant (FR-NET-06): the clearance as the pilot copied it, checked against the
 * aircraft (XPDR, FCU altitude, COM1). Visual only: nothing is ever sent to ATC (FR-NET-07).
 */
export function AtcAssistantPage() {
  const styles = useOnlineStyles();
  const local = useStyles();
  const clearance = useClearanceStore((state) => state.clearance);
  const setField = useClearanceStore((state) => state.setField);
  const clear = useClearanceStore((state) => state.clear);
  const assigned = useClearanceStore((state) => state.lastAssignment);
  const member = useOwnNetworkSession().data ?? null;
  const filed = member ? sessionSummary(member).flightPlan : null;
  const departure = filedDeparture(filed?.route ?? '');
  const checks = useClearanceChecks(clearance);

  return (
    // No FitHeight zoom: at 70 % it took the text under the 13 px floor. The layout fits a tablet
    // as it is; a phone scrolls the page region.
    <div className={mergeClasses(styles.page, local.frame)}>
      <Body1>
        Copy the clearance as ATC gives it. The squawk and destination fill in when ATC assigns them
        on VATSIM; the runway and SID come from your filed route until you type what ATC cleared.
        The aircraft and the departure ATIS are checked against it.
      </Body1>
      <div className={local.columns}>
        <Card id="clearance-title" icon="clearance" title="Clearance" titleStyle="sentence">
          <form
            className={local.form}
            onSubmit={(event) => {
              event.preventDefault();
            }}
          >
            {FIELDS.map((field) => (
              <Field
                key={field.key}
                label={field.label}
                className={field.wide ? mergeClasses(local.field, local.wide) : local.field}
                hint={fieldSource(field.key, clearance, assigned, departure)}
              >
                <Input
                  className={local.input}
                  input={{ className: local.inputElement }}
                  value={clearance[field.key]}
                  placeholder={field.placeholder}
                  autoComplete="off"
                  onChange={(_, data) => {
                    setField(
                      field.key,
                      field.key === 'taxi' ? data.value : data.value.toUpperCase(),
                    );
                  }}
                />
              </Field>
            ))}
          </form>
          <div className={local.actions}>
            {filed ? (
              <Button
                className={local.action}
                onClick={() => {
                  const { sid, runway } = departure;
                  if (filed.arrival) setField('clearedTo', filed.arrival);
                  if (runway) setField('runway', runway);
                  if (sid) setField('sid', sid);
                  if (filed.assignedSquawk) setField('squawk', filed.assignedSquawk);
                }}
              >
                Fill from filed plan
              </Button>
            ) : null}
            <Button className={local.clear} appearance="subtle" onClick={clear}>
              Clear
            </Button>
          </div>
        </Card>
        <ClearanceChecksCard checks={checks} />
      </div>
    </div>
  );
}
