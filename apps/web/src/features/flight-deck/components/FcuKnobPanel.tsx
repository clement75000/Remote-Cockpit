import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { StepKey } from '@remote-cockpit/ui';
import type { FcuKnob } from '@remote-cockpit/domain';
import { useKnobTurn } from '../hooks/use-knob-turn';
import type { ControlLifecycle } from '../models/command-lifecycle';
import { fcuSegmentText, type FcuWindowView } from '../models/fcu';
import { detentStep, turnText } from '../models/knob-turn';
import { lifecycleBorder } from './FcuWindow';
import { useFcuStyles } from './fcu-styles';
import { SegmentDisplay } from './SegmentDisplay';

const useStyles = makeStyles({
  strip: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.3fr) minmax(0, 1fr)',
    gap: tokens.spacingHorizontalXS,
  },
  /** A compact tile's LCD: just tall enough for the legend and the digits. */
  tileWell: {
    alignSelf: 'stretch',
    minHeight: 0,
    paddingInline: tokens.spacingHorizontalXS,
    paddingBlock: tokens.spacingVerticalXS,
  },
  label: { fontSize: tokens.fontSizeBase200, lineHeight: tokens.lineHeightBase200 },
  panelHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  headWell: { flexDirection: 'row', minHeight: 0, gap: tokens.spacingHorizontalM },
});

export interface FcuKnobPanelProps {
  readonly views: readonly FcuWindowView[];
  readonly selected: FcuKnob;
  readonly onSelect: (knob: FcuKnob) => void;
  readonly lifecycle: (view: FcuWindowView) => ControlLifecycle;
  readonly onStep: (view: FcuWindowView, delta: number, accelerated: boolean) => void;
  readonly onPush: (view: FcuWindowView) => void;
  readonly onPull: (view: FcuWindowView) => void;
  readonly haptics: boolean;
}

/**
 * Phones (docs/architecture/17 §8.2.2): the four windows stay live in a compact strip, and the
 * one the pilot taps gets the large knob below, so the FCU fits the screen without a scroll.
 */
export function FcuKnobPanel(props: FcuKnobPanelProps) {
  const styles = useStyles();
  const fcu = useFcuStyles();
  const view = props.views.find((candidate) => candidate.knob === props.selected);
  const turn = useKnobTurn(
    (detents) => {
      if (view) props.onStep(view, detents * detentStep(view), false);
    },
    false,
    props.haptics,
  );
  return (
    <>
      <div className={styles.strip} role="group" aria-label="FCU windows">
        {props.views.map((candidate) => (
          <button
            key={candidate.knob}
            type="button"
            aria-pressed={candidate.knob === props.selected}
            aria-label={`${candidate.accessibleLabel}: ${candidate.accessibleValue}, show its knob`}
            className={mergeClasses(
              fcu.compact,
              candidate.knob === props.selected && fcu.compactActive,
              lifecycleBorder(fcu, props.lifecycle(candidate)),
            )}
            onClick={() => {
              props.onSelect(candidate.knob);
            }}
          >
            <span className={mergeClasses(fcu.well, styles.tileWell)}>
              <span className={mergeClasses(fcu.legends, styles.label)}>{candidate.label}</span>
              <span className={mergeClasses(fcu.readout, fcu.readoutCompact)}>
                <SegmentDisplay variant="fcu" text={fcuSegmentText(candidate)} />
                {candidate.managed ? <span className={fcu.dot} aria-hidden="true" /> : null}
              </span>
            </span>
          </button>
        ))}
      </div>
      {view ? (
        <div
          role="group"
          aria-label={`${view.label} knob`}
          className={mergeClasses(fcu.window, lifecycleBorder(fcu, props.lifecycle(view)))}
        >
          <div className={styles.panelHead}>
            {/* The window is the knob for a finger: a vertical drag on it turns the knob. */}
            <output
              className={mergeClasses(fcu.well, styles.headWell, fcu.turnable)}
              aria-label={`${view.accessibleLabel}: ${view.accessibleValue}`}
              title="Drag up or down to turn the knob"
              {...turn.handlers}
            >
              <span className={fcu.legends}>{view.label}</span>
              <span className={mergeClasses(fcu.readout, fcu.readoutCompact)}>
                <SegmentDisplay variant="fcu" text={fcuSegmentText(view)} />
                {view.managed ? <span className={fcu.dot} aria-hidden="true" /> : null}
              </span>
            </output>
            <span className={fcu.actual}>
              {turn.detents !== 0
                ? `TURN ${turnText(view, turn.detents)}`
                : view.actual
                  ? `actual ${view.actual}`
                  : ''}
            </span>
          </div>
          <div className={fcu.stepRow}>
            {view.steps.map((step) => (
              <StepKey
                key={step.label}
                accessibleLabel={`${view.accessibleLabel}: ${step.accessibleLabel}`}
                haptics={props.haptics}
                onStep={(accelerated) => {
                  props.onStep(view, step.delta, accelerated);
                }}
              >
                {step.label}
              </StepKey>
            ))}
          </div>
          <div className={fcu.stepRow}>
            <button
              type="button"
              className={fcu.knob}
              aria-label={`Push ${view.label} knob`}
              onClick={() => {
                props.onPush(view);
              }}
            >
              PUSH<span className={fcu.hint}>{view.pushHint}</span>
            </button>
            <button
              type="button"
              className={fcu.knob}
              aria-label={`Pull ${view.label} knob`}
              onClick={() => {
                props.onPull(view);
              }}
            >
              PULL<span className={fcu.hint}>{view.pullHint}</span>
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
