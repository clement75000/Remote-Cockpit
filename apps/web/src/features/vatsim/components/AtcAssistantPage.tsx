import {
  Body1,
  Button,
  Field,
  Input,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { StatusLight, touchTarget } from '@remote-cockpit/ui';
import { useAutoflight } from '../../flight-deck';
import { useCom1Tuning } from '../hooks/use-com1-tuning';
import { useOwnNetworkSession } from '../../../shared/api/use-network-queries';
import { clearanceChecks, type AtcAssignment, type Clearance } from '../models/clearance';
import { sessionSummary } from '../models/network-view';
import { useClearanceStore } from '../state/clearance-store';
import { useOnlineStyles } from './online-styles';
import { Card } from '../../../shared/components/Card';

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
  /** The checks are the page's answer: the largest text on it. */
  check: { fontSize: tokens.fontSizeBase400, lineHeight: tokens.lineHeightBase400 },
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

const fromAtc = (field: keyof Clearance, clearance: Clearance, assigned: AtcAssignment) =>
  (field === 'squawk' || field === 'clearedTo') &&
  assigned[field] !== null &&
  clearance[field] === assigned[field];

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
  const tuning = useCom1Tuning();
  const fcuAltitude = useAutoflight().data?.selectedAltitude ?? null;
  const member = useOwnNetworkSession().data ?? null;
  const filed = member ? sessionSummary(member).flightPlan : null;
  const checks = clearanceChecks(clearance, {
    transponder: tuning.transponder,
    fcuAltitudeFt: fcuAltitude,
    com1: tuning.com1,
  });

  return (
    // No FitHeight zoom: at 70 % it took the text under the 13 px floor. The layout fits a tablet
    // as it is; a phone scrolls the page region.
    <div className={mergeClasses(styles.page, local.frame)}>
      <Body1>
        Copy the clearance as ATC gives it; the squawk and destination fill in when ATC assigns them
        on VATSIM. The aircraft settings are checked against it.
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
                hint={fromAtc(field.key, clearance, assigned) ? 'Assigned by ATC' : null}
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
                  if (filed.arrival) setField('clearedTo', filed.arrival);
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
        <Card
          id="clearance-checks-title"
          label="Clearance checks"
          icon="fcu"
          title="Aircraft against clearance"
          titleStyle="sentence"
        >
          {checks.length === 0 ? (
            <Body1 className={styles.muted}>
              Enter a squawk, an initial climb or a departure frequency to check them.
            </Body1>
          ) : (
            <ul className={styles.list}>
              {checks.map((check) => (
                <li key={check.id}>
                  <StatusLight
                    tone={
                      check.status === 'ok'
                        ? 'normal'
                        : check.status === 'mismatch'
                          ? 'caution'
                          : 'neutral'
                    }
                    label={`${check.label}: ${check.expected}${
                      check.status === 'ok'
                        ? ' set'
                        : check.status === 'mismatch'
                          ? `, aircraft shows ${check.actual ?? '—'}`
                          : ', aircraft not read back'
                    }`}
                    labelClassName={local.check}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
