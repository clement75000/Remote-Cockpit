import { mergeClasses } from '@fluentui/react-components';
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { SwitchOption, SwitchSelectorState } from './SwitchSelector';
import {
  detentAngles,
  nearestDetent,
  pointerAngle,
  polar,
  stepDetent,
  topBandFree,
} from './rotary-geometry';
import { KNOB_RADIUS, LEGEND_RADIUS, TICK_RADIUS, VIEW, useRotaryStyles } from './rotary-styles';
import { useSettleFlash } from './settle-flash';
import { SkirtBody, SkirtFin, SkirtScale } from './SkirtKnob';

export interface RotarySelectorProps<V extends string> {
  /** Knob name as on the panel, e.g. "IR 1". */
  readonly label: string;
  readonly accessibleLabel?: string;
  /** Positions counter-clockwise first, e.g. OFF, NAV, ATT. An empty label is a graduation only. */
  readonly options: readonly SwitchOption<V>[];
  /** Position read back from the aircraft; `null` when unknown. */
  readonly value: V | null;
  readonly onSelect: (value: V) => void;
  readonly state?: SwitchSelectorState;
  readonly disabled?: boolean;
  /** Tapping or dragging the knob never lands on the first position (OFF): only its legend does. */
  readonly protectFirst?: boolean;
  readonly hideLabel?: boolean;
  /** A smaller dial, for several knobs side by side in a narrow card. */
  readonly compact?: boolean;
  /** The smallest dial, for a knob with only its two ends printed (OFF / BRT, inHg / hPa). */
  readonly mini?: boolean;
  /** Degrees the knob turns from the first to the last detent (default 120; zone knobs 240). */
  readonly sweep?: number;
  /** The name printed in a white rectangle, as above the AIR COND zone knobs. */
  readonly framedLabel?: boolean;
  /**
   * `round` (default): a dark knob with a white pointer. `skirt`: the A320 overhead's light-grey
   * skirt knob with its pointer fin, over a printed scale arc (PACK FLOW).
   */
  readonly knob?: 'round' | 'skirt';
}

/** Drag further than this (px) and the gesture is a turn, not a tap. */
const DRAG_THRESHOLD = 8;
const pct = (value: number, of: number) => `${String((value / of) * 100)}%`;

/**
 * Rotary selector knob (ADIRS, ENG MODE…). The pointer always shows the aircraft's read-back;
 * while a command is pending a dashed ghost pointer marks the requested position. Choose a
 * position by tapping its legend, tapping the knob (one detent clockwise) or turning it.
 */
export function RotarySelector<V extends string>(props: RotarySelectorProps<V>) {
  const { label, accessibleLabel = label, options, value, onSelect } = props;
  const { state = 'idle', disabled = false, protectFirst = false, hideLabel = false } = props;
  const styles = useRotaryStyles();
  const flash = useSettleFlash(state === 'pending', state === 'failed');
  const [target, setTarget] = useState<number | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const legends = useRef<(HTMLButtonElement | null)[]>([]);
  const domeId = `knob-dome-${useId().replace(/:/g, '')}`;
  const skirt = props.knob === 'skirt';

  const angles = detentAngles(options.length, props.sweep);
  const index = options.findIndex((option) => option.value === value);
  const current = index >= 0 ? index : null;
  const choose = (next: number) => {
    const option = options[next];
    if (disabled || !option || next === current) return;
    setTarget(next);
    onSelect(option.value);
  };

  const angleAt = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return pointerAngle(
      event.clientX - (box.left + box.width / 2),
      event.clientY - (box.top + box.height / 2),
    );
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, moved: false };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (!start) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > DRAG_THRESHOLD)
      start.moved = true;
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    drag.current = null;
    if (!start) return;
    if (!start.moved) {
      choose(stepDetent(current, options.length, protectFirst));
      return;
    }
    const snapped = nearestDetent(angles, angleAt(event));
    choose(protectFirst && snapped === 0 && options.length > 2 ? 1 : snapped);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    const next = Math.min(options.length - 1, Math.max(0, (current ?? 0) + delta));
    legends.current[next]?.focus();
    choose(next);
  };

  const pending = state === 'pending';
  const ghost = pending && target !== null && target !== current ? angles[target] : undefined;
  // A framed label (zone temperature) over a dial with nothing printed at its top sits in that
  // band, close to its own knob: on a phone it read as the label of the knob above.
  const tuckLabel =
    props.framedLabel === true &&
    !props.mini &&
    topBandFree(
      angles,
      options.map((option) => option.label),
    );
  const knob = { left: VIEW.cx - KNOB_RADIUS, top: VIEW.cy - KNOB_RADIUS, size: KNOB_RADIUS * 2 };

  return (
    <div className={styles.root}>
      {hideLabel ? null : (
        <span
          className={mergeClasses(
            styles.label,
            props.framedLabel && styles.labelFramed,
            tuckLabel && (props.compact ? styles.labelTuckedCompact : styles.labelTucked),
          )}
          aria-hidden="true"
        >
          {label}
        </span>
      )}
      <div
        role="radiogroup"
        aria-label={accessibleLabel}
        aria-busy={pending}
        className={mergeClasses(
          styles.dial,
          props.compact && styles.dialCompact,
          props.mini && styles.dialMini,
        )}
      >
        <svg
          className={styles.svg}
          viewBox={`0 0 ${String(VIEW.width)} ${String(VIEW.height)}`}
          aria-hidden="true"
        >
          {skirt ? <SkirtScale angles={angles} current={current} /> : null}
          {(skirt ? [] : angles).map((angle, i) => {
            const from = polar(VIEW.cx, VIEW.cy, TICK_RADIUS.inner, angle);
            const to = polar(VIEW.cx, VIEW.cy, TICK_RADIUS.outer, angle);
            return (
              <line
                key={i}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                className={mergeClasses(styles.tick, i === current && styles.tickActive)}
              />
            );
          })}
          <g
            className={mergeClasses(state === 'failed' && styles.shake)}
            style={{ transformOrigin: `${String(VIEW.cx)}px ${String(VIEW.cy)}px` }}
          >
            {skirt ? <SkirtBody gradientId={domeId} /> : null}
            <circle
              cx={VIEW.cx}
              cy={VIEW.cy}
              r={KNOB_RADIUS}
              className={mergeClasses(
                styles.body,
                skirt && styles.bodySkirt,
                pending && styles.bodyPending,
                state === 'failed' && styles.bodyFailed,
              )}
            />
            {skirt ? null : (
              <>
                <radialGradient id={domeId} cx="0.38" cy="0.3" r="0.75">
                  <stop offset="0" className={styles.domeLight} />
                  <stop offset="1" className={styles.domeShade} />
                </radialGradient>
                <circle cx={VIEW.cx} cy={VIEW.cy} r={KNOB_RADIUS - 2.5} className={styles.knurl} />
                <circle
                  cx={VIEW.cx}
                  cy={VIEW.cy}
                  r={KNOB_RADIUS - 5}
                  fill={`url(#${domeId})`}
                  className={styles.dome}
                />
              </>
            )}
            {ghost === undefined ? null : (
              <line
                x1={VIEW.cx}
                y1={VIEW.cy}
                x2={VIEW.cx}
                y2={VIEW.cy - KNOB_RADIUS + 6}
                className={styles.ghost}
                style={{
                  transform: `rotate(${String(ghost)}deg)`,
                  transformOrigin: `${String(VIEW.cx)}px ${String(VIEW.cy)}px`,
                }}
              />
            )}
            {current === null ? null : (
              <g
                className={styles.rotor}
                style={{
                  transform: `rotate(${String(angles[current] ?? 0)}deg)`,
                  transformOrigin: `${String(VIEW.cx)}px ${String(VIEW.cy)}px`,
                }}
              >
                {skirt ? (
                  <SkirtFin gradientId={domeId} />
                ) : (
                  <line
                    x1={VIEW.cx}
                    y1={VIEW.cy - 6}
                    x2={VIEW.cx}
                    y2={VIEW.cy - KNOB_RADIUS + 4}
                    className={styles.pointer}
                  />
                )}
              </g>
            )}
            {skirt ? null : <circle cx={VIEW.cx} cy={VIEW.cy} r={8} className={styles.cap} />}
          </g>
        </svg>
        <div
          aria-hidden="true"
          data-testid="rotary-knob"
          className={mergeClasses(styles.knobHit, flash, disabled && styles.knobDisabled)}
          style={{
            left: pct(knob.left, VIEW.width),
            top: pct(knob.top, VIEW.height),
            width: pct(knob.size, VIEW.width),
            height: pct(knob.size, VIEW.height),
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            drag.current = null;
          }}
        />
        {options.map((option, i) => {
          const at = polar(VIEW.cx, VIEW.cy, LEGEND_RADIUS, angles[i] ?? 0);
          return (
            <button
              key={option.value}
              ref={(element) => {
                legends.current[i] = element;
              }}
              type="button"
              role="radio"
              aria-checked={i === current}
              tabIndex={i === (current ?? 0) ? 0 : -1}
              disabled={disabled}
              aria-label={option.label === '' ? option.value : undefined}
              className={mergeClasses(
                styles.legend,
                // A detent without a printed legend (graduations between COLD and HOT): still a
                // radio for the keyboard and screen readers, but nothing drawn and not tappable.
                option.label === '' && styles.legendUnprinted,
                i === current && styles.legendActive,
                pending && i === target && i !== current && styles.legendTarget,
              )}
              style={{ left: pct(at.x, VIEW.width), top: pct(at.y, VIEW.height) }}
              onKeyDown={onKeyDown}
              onClick={() => {
                choose(i);
              }}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
