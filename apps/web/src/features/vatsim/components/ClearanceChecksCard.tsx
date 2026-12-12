import { Body1, makeStyles, tokens } from '@fluentui/react-components';
import { StatusLight } from '@remote-cockpit/ui';
import type { ClearanceCheck } from '../models/clearance';
import { useOnlineStyles } from './online-styles';
import { Card } from '../../../shared/components/Card';

const useStyles = makeStyles({
  /** The checks are the page's answer: the largest text on it. */
  check: { fontSize: tokens.fontSizeBase400, lineHeight: tokens.lineHeightBase400 },
});

/** `FMS SID: MERSI5S set`, `ATIS K departure runway: 26L, ATIS gives 26R`. */
export function checkText(check: ClearanceCheck): string {
  const from = check.source === 'atis' ? 'ATIS gives' : 'aircraft shows';
  const tail =
    check.status === 'ok'
      ? check.source === 'atis'
        ? ' in use'
        : ' set'
      : check.status === 'mismatch'
        ? `, ${from} ${check.actual ?? '—'}`
        : ', aircraft not read back';
  return `${check.label}: ${check.expected}${tail}`;
}

/** Online › ATC assistant: each cleared item against the aircraft and the departure ATIS. */
export function ClearanceChecksCard({ checks }: { readonly checks: readonly ClearanceCheck[] }) {
  const styles = useOnlineStyles();
  const local = useStyles();
  return (
    <Card
      id="clearance-checks-title"
      label="Clearance checks"
      icon="fcu"
      title="Aircraft against clearance"
      titleStyle="sentence"
    >
      {checks.length === 0 ? (
        <Body1 className={styles.muted}>
          Enter a runway, a SID, a squawk, an initial climb or a departure frequency to check them.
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
                label={checkText(check)}
                labelClassName={local.check}
              />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
