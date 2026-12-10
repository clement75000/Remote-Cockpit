import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import type { CSSProperties, ReactNode } from 'react';

/**
 * The networks printed on a panel (FUEL feed, HYD systems, ELEC buses, AIR COND ducts): boxed
 * names, lines, arrows and brackets over the keys, as on the A320 overhead. Decoration: each
 * control names itself, so the drawing is hidden from screen readers and left out on phones.
 *
 * A diagram is a grid whose columns abut (no gap), so a line drawn across neighbouring cells is
 * unbroken. Each piece is placed by `column` and `row`. Below the width the diagram needs (the
 * card's own width, not the screen's), the grid becomes a wrapping row and only the controls stay.
 */
const COMPACT = '@container (max-width: 29.99rem)';
const COMPACT_WIDE = '@container (max-width: 45.99rem)';
/** Marks the drawing, which a compact grid hides. */
const DRAWING = { 'data-schematic': '' } as const;
const compact = {
  display: 'flex',
  flexWrap: 'wrap',
  // Evenly, not between: a key or knob alone on its line (a phone) sits in the middle, not left.
  justifyContent: 'space-evenly',
  gap: tokens.spacingHorizontalM,
  '& [data-schematic]': { display: 'none' },
  // A key raised onto a line (BUS TIE) sits back in the row with the others.
  '& [data-raised]': { marginTop: 0, alignSelf: 'auto' },
  // A key named by the box over it (PTU) sits in the row, its own title back on.
  '& [data-boxed]': { alignSelf: 'auto' },
  '& [data-top]': { alignSelf: 'auto' },
  '& [data-boxed] [data-legend]': { display: 'flex' },
} as const;

const W = tokens.strokeWidthThicker;
/** The panel's printed line colour (green on the A320), else its lettering. */
const LINE = `var(--rc-panel-line, ${aviationVars.avPanelLegend})`;
const HEAD = '6px';
const HEAD_LENGTH = '9px';
/**
 * Half a framed key (its lens and frame) plus the small gap the panel leaves: where a line that
 * leads to a key stops.
 */
const KEY_HALF = `calc(${touchTarget.flightControl} / 2 + 4px + 6px)`;
/** The gap an arrowhead leaves before what it points at (a box, a knob's readout). */
const ARROW_GAP = '4px';
/** Where a line crosses another without joining: the gap left in the crossing line. */
const HOP = '6px';
/** A framed key's height: its lens inside the frame's padding and border (PushbuttonControl). */
const KEY_HEIGHT = `calc(${touchTarget.flightControl} + 2 * (${tokens.spacingHorizontalXXS} + ${tokens.strokeWidthThick}))`;
/** A ] bracket's height. */
const STUB = '14px';
/** A row of lines only: a line cell's height, which such a row keeps. */
const LINE_ROW = '22px';
/** A line at key height, low (APU GEN, EXT PWR to BUS TIE): a third of a key up from its bottom. */
const LOW = `calc(${KEY_HEIGHT} / 3)`;
/** Where BUS TIE's legs meet its bottom edge: either side of its centre. */
const LEG = `calc(${touchTarget.flightControl} / 4)`;
/** A key's printed title: two lines' room (PushbuttonGroup). */
const TITLE = `calc(${tokens.lineHeightBase200} * 2)`;

const useStyles = makeStyles({
  container: { width: '100%', containerType: 'inline-size' },
  grid: {
    width: '100%',
    display: 'grid',
    alignItems: 'end',
    justifyItems: 'center',
    // The box over the key is its name: the key's own title shows only without the drawing.
    '& [data-boxed] [data-legend]': { display: 'none' },
    [COMPACT]: compact,
  },
  gridWide: { [COMPACT_WIDE]: compact },
  /** A valve on a line (X BLEED): a ring the line runs into. */
  valve: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: '18px',
    height: '18px',
    transform: 'translate(-50%, -50%)',
    borderRadius: '50%',
    border: `${W} solid currentColor`,
    backgroundColor: tokens.colorNeutralBackground2,
  },
  cell: {
    position: 'relative',
    alignSelf: 'stretch',
    justifySelf: 'stretch',
    minHeight: LINE_ROW,
    color: LINE,
    pointerEvents: 'none',
  },
  h: {
    position: 'absolute',
    top: `calc(50% - ${W} / 2)`,
    height: W,
    backgroundColor: 'currentColor',
  },
  hFull: { left: 0, right: 0 },
  hLeft: { left: 0, right: `calc(50% - ${W} / 2)` },
  hRight: { left: `calc(50% - ${W} / 2)`, right: 0 },
  hLeftClear: { left: 0, right: `calc(50% + ${KEY_HALF})` },
  hRightClear: { left: `calc(50% + ${KEY_HALF})`, right: 0 },
  hLow: { top: 'auto', bottom: `calc(${LOW} - ${W} / 2)` },
  /** Under a raised key: a line in from each side, turning up into its bottom edge. */
  hLegLeft: { left: 0, right: `calc(50% + ${LEG} - ${W} / 2)` },
  hLegRight: { left: `calc(50% + ${LEG} - ${W} / 2)`, right: 0 },
  /**
   * From the raised key's frame (its bottom edge, no further: the frame is open inside) down to
   * the low line. The key's top is at the line row's top (`raised`), so its bottom is a key's
   * height down, less that row. It starts a border's width up, under the frame's border (drawn
   * over it): browsers snap a zoomed border to whole pixels, so the edge itself can't be computed.
   */
  vLeg: {
    position: 'absolute',
    top: `calc(${KEY_HEIGHT} - ${LINE_ROW} - ${tokens.strokeWidthThick})`,
    bottom: `calc(${LOW} - ${W} / 2)`,
    width: W,
    backgroundColor: 'currentColor',
  },
  vLegLeft: { left: `calc(50% - ${LEG} - ${W} / 2)` },
  vLegRight: { left: `calc(50% + ${LEG} - ${W} / 2)` },
  v: {
    position: 'absolute',
    left: `calc(50% - ${W} / 2)`,
    width: W,
    backgroundColor: 'currentColor',
  },
  vUp: { top: 0, bottom: '50%' },
  /** Ending in an arrowhead: it stops short of what it points at. */
  vUpArrow: { top: ARROW_GAP },
  vDown: { top: '50%', bottom: 0 },
  vUpHop: { top: 0, bottom: `calc(50% + ${HOP})` },
  vDownHop: { top: `calc(50% + ${HOP})`, bottom: 0 },
  /** The bridge a vertical line makes over a horizontal one it crosses: a half-ring to the right. */
  hopArc: {
    position: 'absolute',
    top: `calc(50% - ${HOP} - ${W} / 2)`,
    left: `calc(50% - ${W} / 2)`,
    width: HOP,
    height: `calc(2 * ${HOP} + ${W})`,
    boxSizing: 'border-box',
    border: `${W} solid currentColor`,
    borderLeftStyle: 'none',
    borderRadius: `0 ${HOP} ${HOP} 0`,
  },
  /** A ] printed after lettering (RAT MAN ON), a line leaving its middle to the right. */
  stub: {
    position: 'absolute',
    top: `calc(50% - ${STUB} / 2)`,
    width: `calc(${STUB} / 2)`,
    height: STUB,
    boxSizing: 'border-box',
    border: `${W} solid currentColor`,
    borderLeftStyle: 'none',
  },
  stubLine: { right: 0 },
  head: { position: 'absolute', width: 0, height: 0 },
  headUp: {
    top: ARROW_GAP,
    left: `calc(50% - ${HEAD})`,
    borderLeft: `${HEAD} solid transparent`,
    borderRight: `${HEAD} solid transparent`,
    borderBottom: `${HEAD_LENGTH} solid currentColor`,
  },
  headDown: {
    bottom: 0,
    left: `calc(50% - ${HEAD})`,
    borderLeft: `${HEAD} solid transparent`,
    borderRight: `${HEAD} solid transparent`,
    borderTop: `${HEAD_LENGTH} solid currentColor`,
  },
  headLeft: {
    top: `calc(50% - ${HEAD})`,
    borderTop: `${HEAD} solid transparent`,
    borderBottom: `${HEAD} solid transparent`,
    borderRight: `${HEAD_LENGTH} solid currentColor`,
  },
  headRight: {
    top: `calc(50% - ${HEAD})`,
    borderTop: `${HEAD} solid transparent`,
    borderBottom: `${HEAD} solid transparent`,
    borderLeft: `${HEAD_LENGTH} solid currentColor`,
  },
  box: {
    position: 'relative',
    zIndex: 1,
    alignSelf: 'center',
    paddingInline: tokens.spacingHorizontalS,
    border: `${tokens.strokeWidthThin} solid ${aviationVars.avPanelLegend}`,
    backgroundColor: tokens.colorNeutralBackground2,
    color: aviationVars.avPanelLegend,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    lineHeight: tokens.lineHeightBase300,
    letterSpacing: '0.08em',
    whiteSpace: 'nowrap',
  },
  boxEnd: { alignSelf: 'end' },
  /** An arrowhead on a box's edge, where a line meets it: before (left) or after (right). */
  boxArrow: { color: LINE },
  boxArrowBefore: { right: '100%' },
  boxArrowAfter: { left: '100%' },
  /** A line cell with room for an arrow between two boxes in neighbouring rows. */
  cellTall: { minHeight: '48px' },
  /** Printed lettering without a box (X FEED, START). */
  label: {
    alignSelf: 'end',
    color: aviationVars.avPanelLegend,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    lineHeight: tokens.lineHeightBase200,
    letterSpacing: '0.08em',
    whiteSpace: 'nowrap',
  },
  /** A control sitting on a line (X FEED): the line stops at its edge. */
  onLine: {
    position: 'relative',
    zIndex: 1,
    alignSelf: 'center',
    backgroundColor: tokens.colorNeutralBackground2,
  },
  group: { display: 'inline-flex', flexDirection: 'column', alignItems: 'stretch' },
  /** ┌──┐ over a set of keys, fed from the line above its middle. */
  bracket: {
    position: 'relative',
    height: '8px',
    marginInline: `calc(-1 * ${tokens.spacingHorizontalXS})`,
    marginBottom: tokens.spacingVerticalXXS,
    borderTop: `${W} solid ${LINE}`,
    borderLeft: `${W} solid ${LINE}`,
    borderRight: `${W} solid ${LINE}`,
  },
  /** Lettering printed on a bracket's line, beside the keys (CTR TK): it sits just past the corner. */
  bracketLabel: {
    position: 'absolute',
    top: `calc(-1 * ${tokens.lineHeightBase200} / 2 - ${W} / 2)`,
    paddingInline: tokens.spacingHorizontalXS,
    backgroundColor: tokens.colorNeutralBackground2,
    color: aviationVars.avPanelLegend,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    lineHeight: tokens.lineHeightBase200,
    letterSpacing: '0.08em',
    whiteSpace: 'nowrap',
  },
  bracketLabelEnd: { left: '100%' },
  bracketLabelStart: { right: '100%' },
  /**
   * Up on the line of the row above (BUS TIE): the key's top at that row's top, so the line runs
   * into its side near the top; its title goes above. Over the lines, which stop at its edges.
   * The row above must hold lines only (LINE_ROW tall) and the title fit TITLE: the tie line and
   * the legs (`vLeg`) are placed from those two heights.
   */
  raised: {
    position: 'relative',
    zIndex: 1,
    alignSelf: 'start',
    marginTop: `calc(-1 * ${TITLE})`,
  },
  top: { alignSelf: 'start' },
  content: { display: 'flex', justifyContent: 'center' },
});

const at = (column: number, row: number, span = 1, rows = 1): CSSProperties => ({
  gridColumn: `${String(column)} / span ${String(span)}`,
  gridRow: `${String(row)} / span ${String(rows)}`,
});

export function SchematicGrid({
  columns,
  wide = false,
  children,
}: {
  /** `grid-template-columns`: the columns abut, so size them with fr and max-content. */
  readonly columns: string;
  /** The diagram needs 46rem of card, not 30rem (ELEC, AIR COND). */
  readonly wide?: boolean;
  readonly children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <div className={styles.container}>
      <div
        className={mergeClasses(styles.grid, wide && styles.gridWide)}
        style={{ gridTemplateColumns: columns }}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * A flow arrowhead on a cell's horizontal line, `left` from the cell's left edge: where the line
 * ends at a junction (an arrow ending at a box goes on the box, `SchematicBox` `arrows`).
 */
export interface Flow {
  readonly left: string;
  readonly to: 'left' | 'right';
}

export interface LineCellProps {
  readonly column: number;
  readonly row: number;
  readonly span?: number;
  /** The horizontal line through the cell's middle: all of it, or one half. */
  readonly across?: 'full' | 'left' | 'right';
  /** Up from the middle: a plain line, or one ending in an arrowhead (into a box). */
  readonly up?: 'line' | 'arrow';
  /** Down from the middle: a plain line, or one ending in an arrowhead. */
  readonly down?: 'line' | 'arrow';
  /** The vertical crosses the horizontal without joining it (a gap where they meet). */
  readonly hop?: boolean;
  readonly flows?: readonly Flow[];
  /** A valve ring where the vertical meets the line. */
  readonly valve?: boolean;
  /**
   * The cell's key sits on the horizontal line: the line stops just short of the key's edges, as
   * printed, instead of running to its centre (an unpowered key is dimmed and would show it).
   */
  readonly clear?: boolean;
  /** At least 48px high: room for an arrow up to a box in the row above. */
  readonly tall?: boolean;
  /** The horizontal runs low on the keys (a third up), not through their middle. */
  readonly low?: boolean;
  /**
   * Under a raised key (BUS TIE): a low line in from each side turning up into the key's bottom,
   * one leg either side of its centre. Replaces `across`.
   */
  readonly legs?: boolean;
  /**
   * A ] at `left` from the cell's left edge, the line running from it to the cell's right edge
   * (RAT MAN ON to the blue line). Replaces `across`.
   */
  readonly stub?: string;
}

/** One cell of printed lines. */
export function LineCell(props: LineCellProps) {
  const {
    column,
    row,
    span,
    across,
    up,
    down,
    hop,
    flows = [],
    valve = false,
    tall = false,
    clear = false,
    low = false,
    legs = false,
    stub,
  } = props;
  const styles = useStyles();
  return (
    <span
      aria-hidden="true"
      className={mergeClasses(styles.cell, tall && styles.cellTall)}
      style={at(column, row, span)}
      {...DRAWING}
      {...(legs ? { 'data-legs': '' } : {})}
    >
      {across && !clear ? (
        <span
          className={mergeClasses(
            styles.h,
            low && styles.hLow,
            across === 'full' && styles.hFull,
            across === 'left' && styles.hLeft,
            across === 'right' && styles.hRight,
          )}
        />
      ) : null}
      {clear && (across === 'full' || across === 'left') ? (
        <span className={mergeClasses(styles.h, low && styles.hLow, styles.hLeftClear)} />
      ) : null}
      {clear && (across === 'full' || across === 'right') ? (
        <span className={mergeClasses(styles.h, low && styles.hLow, styles.hRightClear)} />
      ) : null}
      {legs ? (
        <>
          <span className={mergeClasses(styles.h, styles.hLow, styles.hLegLeft)} />
          <span className={mergeClasses(styles.h, styles.hLow, styles.hLegRight)} />
          <span className={mergeClasses(styles.vLeg, styles.vLegLeft)} />
          <span className={mergeClasses(styles.vLeg, styles.vLegRight)} />
        </>
      ) : null}
      {stub === undefined ? null : (
        <>
          <span className={styles.stub} style={{ left: stub }} />
          <span
            className={mergeClasses(styles.h, styles.stubLine)}
            style={{ left: `calc(${stub} + ${STUB} / 2 - ${W})` }}
          />
        </>
      )}
      {up ? (
        <span
          className={mergeClasses(
            styles.v,
            hop ? styles.vUpHop : styles.vUp,
            up === 'arrow' && styles.vUpArrow,
          )}
        />
      ) : null}
      {up === 'arrow' ? <span className={mergeClasses(styles.head, styles.headUp)} /> : null}
      {down ? (
        <span className={mergeClasses(styles.v, hop ? styles.vDownHop : styles.vDown)} />
      ) : null}
      {down === 'arrow' ? <span className={mergeClasses(styles.head, styles.headDown)} /> : null}
      {hop && (up ?? down) ? <span className={styles.hopArc} /> : null}
      {flows.map((flow) => (
        <span
          key={`${flow.left}-${flow.to}`}
          className={mergeClasses(
            styles.head,
            flow.to === 'left' ? styles.headLeft : styles.headRight,
          )}
          style={{ left: `calc(${flow.left} - ${HEAD_LENGTH} / 2)` }}
        />
      ))}
      {valve ? <span className={styles.valve} /> : null}
    </span>
  );
}

/** A boxed name printed on the panel (ENG 1, GREEN, AC BUS 1), where the lines lead. */
export interface BoxArrows {
  /** A line arriving at the box's left edge: its arrowhead points into the box, or out of it. */
  readonly left?: 'in' | 'out';
  readonly right?: 'in' | 'out';
}

export function SchematicBox({
  column,
  row,
  span,
  align = 'center',
  arrows = {},
  children,
}: {
  readonly column: number;
  readonly row: number;
  readonly span?: number;
  /** `end`: at the bottom of its row (a box over the line row below, its arrow coming up). */
  readonly align?: 'center' | 'end';
  /** Arrowheads at the ends of the lines that meet the box's sides (AC ESS BUS, PTU). */
  readonly arrows?: BoxArrows;
  readonly children: ReactNode;
}) {
  const styles = useStyles();
  const head = (side: 'left' | 'right', way: 'in' | 'out') => {
    const pointsRight = (side === 'left') === (way === 'in');
    return (
      <span
        className={mergeClasses(
          styles.head,
          styles.boxArrow,
          side === 'left' ? styles.boxArrowBefore : styles.boxArrowAfter,
          pointsRight ? styles.headRight : styles.headLeft,
        )}
      />
    );
  };
  return (
    <span
      aria-hidden="true"
      className={mergeClasses(styles.box, align === 'end' && styles.boxEnd)}
      style={at(column, row, span)}
      {...DRAWING}
    >
      {children}
      {arrows.left ? head('left', arrows.left) : null}
      {arrows.right ? head('right', arrows.right) : null}
    </span>
  );
}

/** Lettering printed on the panel without a box (X FEED above its key, START). */
export function SchematicLabel({
  column,
  row,
  span,
  children,
}: {
  readonly column: number;
  readonly row: number;
  readonly span?: number;
  readonly children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <span aria-hidden="true" className={styles.label} style={at(column, row, span)} {...DRAWING}>
      {children}
    </span>
  );
}

/**
 * A control placed in the diagram: under a bracket fed from above, sitting on a line (masking
 * it), or simply in its cell.
 */
export function SchematicItem({
  column,
  row,
  span,
  rows,
  bracket = false,
  bracketLabel,
  onLine = false,
  raised = false,
  boxed = false,
  top = false,
  children,
}: {
  readonly column: number;
  readonly row: number;
  readonly span?: number;
  /** Rows it spans (GALY & CAB beside the bus rows). */
  readonly rows?: number;
  readonly bracket?: boolean;
  /**
   * Lettering on the bracket's line, past its corner on one side (`end`: right, `start`: left),
   * e.g. CTR TK printed between the two centre tank pumps.
   */
  readonly bracketLabel?: { readonly text: string; readonly side: 'start' | 'end' };
  readonly onLine?: boolean;
  /**
   * Raised onto the line of the row above it (BUS TIE): place it there with `rows` covering both
   * rows; the line runs into the key's side near its top.
   */
  readonly raised?: boolean;
  /**
   * Named by the box over it (PTU): its own title is left out while the drawing shows, and it
   * sits at the top of its rows, under the box.
   */
  readonly boxed?: boolean;
  /** At the top of its rows (RAT MAN ON, its title on the line row above the other keys). */
  readonly top?: boolean;
  readonly children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <div
      className={mergeClasses(
        styles.group,
        onLine && styles.onLine,
        raised && styles.raised,
        (boxed || top) && styles.top,
      )}
      style={at(column, row, span, rows)}
      {...(raised ? { 'data-raised': '' } : {})}
      {...(boxed ? { 'data-boxed': '' } : {})}
      {...(top ? { 'data-top': '' } : {})}
    >
      {bracket ? (
        <span aria-hidden="true" className={styles.bracket} {...DRAWING}>
          {bracketLabel ? (
            <span
              className={mergeClasses(
                styles.bracketLabel,
                bracketLabel.side === 'end' ? styles.bracketLabelEnd : styles.bracketLabelStart,
              )}
            >
              {bracketLabel.text}
            </span>
          ) : null}
        </span>
      ) : null}
      <div className={styles.content}>{children}</div>
    </div>
  );
}
