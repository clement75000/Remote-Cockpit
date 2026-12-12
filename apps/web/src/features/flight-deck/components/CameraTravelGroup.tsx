import { Button } from '@fluentui/react-components';
import { travelPlanDurationSec, withHold, type CameraTravelPlan } from '@remote-cockpit/domain';
import { sharedReason, type RunningTravel } from '../models/camera';
import { groupWidth, useTravelStyles } from './camera-travel-styles';

export interface CameraTravelGroupProps {
  /** GROUND, IN FLIGHT, INTERIOR. */
  readonly title: string;
  readonly plans: readonly CameraTravelPlan[];
  /** Why a plan can't play now, `null` when it can. */
  readonly reasonOf: (plan: CameraTravelPlan) => string | null;
  readonly holdSec: number;
  readonly running: RunningTravel | null;
  /** ABOUT: what each plan does, written under its key. */
  readonly showAbout: boolean;
  readonly onPlay: (plan: CameraTravelPlan) => void;
}

/**
 * One group of travelling plans: its legend (with the reason all its plans share, said once) and
 * one key per plan. In a greyed key, why that plan alone can't play; under it, with ABOUT, what it
 * does. Both describe the key to a screen reader, the hidden note too.
 */
export function CameraTravelGroup({
  title,
  plans,
  reasonOf,
  holdSec,
  running,
  showAbout,
  onPlay,
}: CameraTravelGroupProps) {
  const styles = useTravelStyles();
  const shared = sharedReason(plans.map(reasonOf));
  return (
    <div className={styles.group} style={groupWidth(plans.length)}>
      <span className={styles.legend}>
        <span className={styles.legendText}>{title}</span>
        {shared ? <span className={styles.note}>{shared}</span> : null}
      </span>
      <div className={styles.keys}>
        {plans.map((p) => {
          const why = reasonOf(p);
          const own = why !== null && why !== shared ? why : null;
          const noteId = `camera-travel-${p.id}-note`;
          const reasonId = `camera-travel-${p.id}-reason`;
          return (
            <div key={p.id} className={styles.tile}>
              <Button
                className={styles.key}
                appearance={running?.plan.id === p.id ? 'primary' : 'secondary'}
                disabled={why !== null}
                title={why ?? p.description}
                aria-pressed={running?.plan.id === p.id}
                aria-describedby={own ? `${reasonId} ${noteId}` : noteId}
                onClick={() => {
                  onPlay(p);
                }}
              >
                <span>
                  {`${p.label} · `}
                  <span className={styles.duration}>
                    {`${String(travelPlanDurationSec(withHold(p, holdSec)))} s`}
                  </span>
                </span>
                {own ? (
                  <span id={reasonId} className={styles.keyReason} aria-hidden>
                    {own}
                  </span>
                ) : null}
              </Button>
              <span id={noteId} className={styles.note} hidden={!showAbout}>
                {p.description}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
