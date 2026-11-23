import { makeStyles, mergeClasses, shorthands, tokens } from '@fluentui/react-components';
import { Fragment, type ReactNode } from 'react';
import { aviationVars } from '../theme/themes';
import { touchTarget } from '../theme/sizing';
import { useSettleFlash } from './settle-flash';

export interface SwitchOption<V extends string> {
  readonly value: V;
  /** Panel legend, e.g. "AUTO". */
  readonly label: string;
}

/** `pending` = command sent, awaiting read-back; `failed` = not confirmed or refused. */
export type SwitchSelectorState = 'idle' | 'pending' | 'failed';

export interface SwitchSelectorProps<V extends string> {
  /** Switch name as on the panel, e.g. "STROBE". */
  readonly label: string;
  /** Spoken name, e.g. "Strobe lights". Defaults to the label. */
  readonly accessibleLabel?: string;
  readonly options: readonly SwitchOption<V>[];
  /** Position read back from the aircraft; `null` when unknown. */
  readonly value: V | null;
  readonly onSelect: (value: V) => void;
  readonly state?: SwitchSelectorState;
  readonly disabled?: boolean;
  /** Hides the visible legend when the enclosing card's title already names the switch. */
  readonly hideLabel?: boolean;
  /** All positions on one row, sharing the width (e.g. the thrust detents under the quadrant). */
  readonly stretch?: boolean;
}

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  label: {
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.06em',
    color: tokens.colorNeutralForeground2,
  },
  options: { display: 'flex', gap: touchTarget.gap, flexWrap: 'wrap' },
  // The row sizes its legends: on a narrow card they shrink, and wrap only between words
  // instead of spilling out of their buttons.
  stretchOptions: { flexWrap: 'nowrap', width: '100%', containerType: 'inline-size' },
  stretchOption: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 0,
    paddingInline: tokens.spacingHorizontalXXS,
    fontSize: `clamp(${tokens.fontSizeBase100}, 2.4cqi, ${tokens.fontSizeBase300})`,
    lineHeight: tokens.lineHeightBase200,
    overflowWrap: 'normal',
    wordBreak: 'keep-all',
    hyphens: 'none',
  },
  option: {
    minWidth: touchTarget.flightControl,
    minHeight: touchTarget.flightControl,
    paddingInline: tokens.spacingHorizontalM,
    border: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground2,
    color: tokens.colorNeutralForeground2,
    fontFamily: tokens.fontFamilyBase,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.04em',
    cursor: 'pointer',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
    ':disabled': { cursor: 'not-allowed', opacity: 0.5 },
  },
  selected: {
    ...shorthands.borderColor(aviationVars.avSelected),
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground1,
    fontWeight: tokens.fontWeightBold,
  },
  pending: {
    ...shorthands.borderColor(aviationVars.avSelected),
    ...shorthands.borderStyle('dashed'),
  },
  failed: { ...shorthands.borderColor(aviationVars.avCaution) },
  // Many-position selectors (ND mode, autobrake) keep the flight-control height but narrow
  // to the standard touch width, so five positions fit a 300px card on one row.
  dense: { minWidth: touchTarget.standard, paddingInline: tokens.spacingHorizontalS },
});

/**
 * A legend such as "FLX/MCT" has no space to wrap at, so on a narrow card it ran out of its
 * button: a <wbr> after each slash lets it break there without changing the accessible name.
 */
function breakAfterSlashes(label: string): ReactNode {
  const parts = label.split('/');
  return parts.map((part, index) => (
    <Fragment key={index}>
      {part}
      {index < parts.length - 1 ? (
        <>
          /<wbr />
        </>
      ) : null}
    </Fragment>
  ));
}

/** From this many positions, buttons narrow to the standard touch width. */
const DENSE_FROM = 4;

/**
 * Discrete rotary/toggle switch as a segmented control (docs/architecture/09-design-system.md
 * §12.4 `Selector`). The highlighted position is always the aircraft's read-back, never the tap.
 */
export function SwitchSelector<V extends string>(props: SwitchSelectorProps<V>) {
  const { label, accessibleLabel = label, options, value, onSelect } = props;
  const { state = 'idle', disabled = false, hideLabel = false, stretch = false } = props;
  const styles = useStyles();
  const flash = useSettleFlash(state === 'pending', state === 'failed');
  return (
    <div className={styles.root}>
      {hideLabel ? null : (
        <span className={styles.label} aria-hidden="true">
          {label}
        </span>
      )}
      <div
        role="group"
        aria-label={accessibleLabel}
        aria-busy={state === 'pending'}
        className={mergeClasses(styles.options, stretch && styles.stretchOptions)}
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              disabled={disabled}
              className={mergeClasses(
                styles.option,
                options.length >= DENSE_FROM && styles.dense,
                stretch && styles.stretchOption,
                selected && styles.selected,
                selected && state === 'pending' && styles.pending,
                selected && state === 'failed' && styles.failed,
                selected && flash,
              )}
              onClick={() => {
                onSelect(option.value);
              }}
            >
              {breakAfterSlashes(option.label)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
