import { makeStyles, mergeClasses, tokens, typographyStyles } from '@fluentui/react-components';
import { createContext, useContext, useMemo, type MouseEventHandler, type ReactNode } from 'react';
import { Link } from 'react-router';
import {
  aviationVars,
  cardTextures,
  edgeFastenerStyles,
  fastenerVars,
  FASTENER_INSET,
  FASTENER_SIZE,
  panelFrame,
  panelMaterialVars,
  touchTarget,
  type CardTexture,
  type DomeLight,
  type PanelLighting,
  type PanelVars,
} from '@remote-cockpit/ui';
import { useResolvedTheme } from '../theme/use-theme';
import { usePanelFlood } from '../hooks/use-panel-flood';
import type { IconName } from '../icons';
import { IconHeading } from './IconHeading';

/**
 * Pulls a side legend's line out of the card's side padding onto the corner fasteners' centres:
 * the fastener's inset plus its radius, less half the line, from the padding edge.
 */
const LINE_ON_FASTENERS = `calc(${FASTENER_INSET} + ${FASTENER_SIZE} / 2 - ${tokens.strokeWidthThick} / 2 - ${tokens.spacingHorizontalM})`;

/**
 * Padding that ends a panel's controls clear of its corner fasteners, with a little bare paint
 * between: the sides' 12 px alone let a button in a corner touch its fastener diagonally.
 */
const CLEAR_OF_FASTENERS = `calc(${FASTENER_INSET} + ${FASTENER_SIZE} + 2px)`;

/** Phone portrait: a side legend becomes the card's top line. */
const PHONE = '@media (max-width: 599px)';

const useStyles = makeStyles({
  // One surface step up, no shadow (elevation by surface, docs/architecture/17 §6).
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    minWidth: 0,
    padding: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusLarge,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground2,
  },
  /**
   * Dense pages that must fit one screen (OVHD, F/CTL). The bottom keeps the sides' spacing: the
   * header gives the top its own room, but controls ending 8 px off the border looked cramped.
   */
  compact: {
    gap: tokens.spacingVerticalS,
    paddingTop: tokens.spacingVerticalS,
  },
  /** A cockpit panel's material under its controls (decoration; off when the OS forces colours). */
  a320: {
    ...cardTextures.a320,
    // Panels are near-square sheet metal, not rounded web cards.
    borderRadius: tokens.borderRadiusSmall,
    // Controls end above the bottom corners' fasteners (OXYGEN's CREW SUPPLY, CALLS' MECH).
    paddingBottom: CLEAR_OF_FASTENERS,
    // A long panel's frame adds fasteners along its top and bottom edges.
    ...edgeFastenerStyles,
    // Faces carry their own lettering and lit glow; the engraving is for the paint only.
    '& button': { textShadow: 'none' },
    '@media (forced-colors: active)': { backgroundImage: 'none', boxShadow: 'none' },
  },
  /** A panel with no header (the FCU's glareshield): its top controls clear the fasteners too. */
  headless: { paddingTop: CLEAR_OF_FASTENERS },
  /**
   * The overhead's frame: the dark seams the panels sit in, and the one light over all of them
   * (decoration; plain when the OS forces colours). Positioned: the panels' offset parent.
   */
  frame: {
    ...panelFrame,
    position: 'relative',
    borderRadius: tokens.borderRadiusSmall,
    '@media (forced-colors: active)': { backgroundImage: 'none', boxShadow: 'none' },
  },
  /** Panels of cockpit controls: more air between the legend and the switches. */
  comfortable: { gap: tokens.spacingVerticalM },
  // Stale data: an amber edge as well as the written chip, never colour alone.
  stale: {
    borderInlineStartWidth: tokens.strokeWidthThickest,
    borderInlineStartColor: aviationVars.avCaution,
  },
  /** Title on the left, the card's actions (unit switches, links, status) on the right. */
  header: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: tokens.spacingHorizontalS,
    minWidth: 0,
  },
  /**
   * A long title in a narrow card wraps onto a second line instead of pushing the actions (unit
   * switches) onto a row of their own: the card keeps a line of height.
   */
  titleWraps: { flex: '1 1 8rem', minWidth: 0 },
  /** On a textured card the legend steps right, clear of the top-left fastener beside its icon. */
  headerTextured: { paddingInlineStart: tokens.spacingHorizontalS },
  actions: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: tokens.spacingHorizontalS,
    marginInlineStart: 'auto',
  },
  /** Cockpit legend: upper case, as printed on the aircraft's panels. */
  legend: {
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.08em',
    color: tokens.colorNeutralForeground2,
  },
  /**
   * Legend on both sides, read top to bottom, as printed on the A320 overhead's FIRE, HYD, FUEL, ELEC
   * and AIR COND panels: the card lays its body between the two.
   */
  sideCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: tokens.spacingHorizontalM,
    // A phone can't spare two legend columns: the legend becomes the card's top line.
    [PHONE]: { flexDirection: 'column', gap: tokens.spacingVerticalS },
  },
  sideBody: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    flexGrow: 1,
    minWidth: 0,
  },
  /** The legend runs the card's height, centred, a printed line beside it. */
  sideLegend: {
    alignSelf: 'stretch',
    flexShrink: 0,
    // The line stops short of the corner fasteners (and of the OVHD camera key over the top right).
    marginTop: tokens.spacingVerticalXXL,
    marginBottom: tokens.spacingVerticalXXL,
    writingMode: 'vertical-rl',
    textOrientation: 'upright',
    textAlign: 'center',
    lineHeight: 1,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.12em',
    color: tokens.colorNeutralForeground2,
    userSelect: 'none',
    [PHONE]: {
      alignSelf: 'center',
      marginTop: 0,
      marginBottom: 0,
      writingMode: 'horizontal-tb',
      letterSpacing: '0.08em',
    },
  },
  /** The printed line runs outside the legend, on the card's edge side (as on the overhead). */
  sideLegendStart: {
    marginLeft: LINE_ON_FASTENERS,
    marginRight: 0,
    paddingLeft: tokens.spacingHorizontalS,
    borderLeft: `${tokens.strokeWidthThick} solid currentColor`,
    [PHONE]: { marginLeft: 0, paddingLeft: 0, borderLeft: 'none' },
  },
  sideLegendEnd: {
    marginLeft: 0,
    marginRight: LINE_ON_FASTENERS,
    paddingRight: tokens.spacingHorizontalS,
    borderRight: `${tokens.strokeWidthThick} solid currentColor`,
    [PHONE]: { display: 'none' },
  },
  /** Information card: Fluent Subtitle2, sentence case. */
  sentence: { ...typographyStyles.subtitle2 },
  /** An identifier as the title (ICAO, route, callsign): data, so monospaced. */
  ident: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase500,
    fontWeight: tokens.fontWeightBold,
  },
  /** Badges that qualify the title (DEP, VFR), kept beside it. */
  tags: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: tokens.spacingHorizontalS },
  staleChip: { color: aviationVars.avCaution, fontWeight: tokens.fontWeightBold },
  empty: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: tokens.spacingVerticalS,
  },
  muted: { margin: 0, color: tokens.colorNeutralForeground3 },
  link: {
    display: 'inline-grid',
    placeItems: 'center',
    minHeight: touchTarget.standard,
    paddingInline: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThin} solid ${aviationVars.avSelected}`,
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    textDecorationLine: 'none',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
});

/**
 * A page that must fit one screen sets `compact` for every card under it, whatever density the
 * card asks for: the page knows the room, the card does not.
 */
export const CardDensityContext = createContext<'compact' | null>(null);

/** A page of one cockpit panel (OVHD) gives every card under it that panel's texture. */
export const CardTextureContext = createContext<CardTexture | null>(null);

/** What lights those panels (the aircraft's integral lighting knob), for Night's lettering. */
export const PanelLightingContext = createContext<PanelLighting | undefined>(undefined);

/**
 * The CSS variables that put an element under a panel material, lit as the page's panels are:
 * a card's own, or something laid over the panels (the OVHD page's camera keys).
 */
export function usePanelMaterial(texture: CardTexture | null): PanelVars | undefined {
  const built = useResolvedTheme();
  const lighting = useContext(PanelLightingContext);
  const integral = lighting?.integral ?? null;
  const dome = lighting?.dome ?? null;
  return useMemo(
    () => (texture === null ? undefined : panelMaterialVars(built, texture, { integral, dome })),
    [built, texture, integral, dome],
  );
}

/**
 * Puts every card under it in a cockpit panel's material, its lettering lit by the aircraft's
 * integral lighting knob for those panels (0–100 %, `null` when unknown) and, in a `PanelFrame`,
 * its paint by the DOME light.
 */
export function PanelMaterial({
  texture,
  integral,
  dome = null,
  children,
}: {
  readonly texture: CardTexture;
  readonly integral: number | null | undefined;
  readonly dome?: DomeLight | null;
  readonly children: ReactNode;
}) {
  const lighting = useMemo(() => ({ integral: integral ?? null, dome }), [integral, dome]);
  return (
    <CardTextureContext.Provider value={texture}>
      <PanelLightingContext.Provider value={lighting}>{children}</PanelLightingContext.Provider>
    </CardTextureContext.Provider>
  );
}

/** Something laid over a page's panels (its camera keys), in their material. */
export function InPanelMaterial({
  className,
  children,
}: {
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const material = usePanelMaterial(useContext(CardTextureContext));
  return (
    <div className={className} style={material}>
      {children}
    </div>
  );
}

/**
 * The frame a page's panels sit in, as the overhead's modules sit in its structure: dark seams
 * between them and one light across all of them, by day or by the DOME light at night.
 */
export function PanelFrame({
  className,
  children,
  onClickCapture,
}: {
  readonly className?: string;
  readonly children: ReactNode;
  readonly onClickCapture?: MouseEventHandler<HTMLElement> | undefined;
}) {
  const styles = useStyles();
  const ref = usePanelFlood<HTMLDivElement>();
  const material = usePanelMaterial(useContext(CardTextureContext));
  return (
    <div
      ref={ref}
      className={mergeClasses(material !== undefined && styles.frame, className)}
      style={material}
      onClickCapture={onClickCapture}
    >
      {children}
    </div>
  );
}

/**
 * A panel drawn without a card's header (the FCU's glareshield): the card surface in the page's
 * material, with its fasteners, holding whatever layout the page gives it.
 */
export function PanelSurface({
  className,
  children,
  onClickCapture,
}: {
  readonly className?: string;
  readonly children: ReactNode;
  readonly onClickCapture?: MouseEventHandler<HTMLElement> | undefined;
}) {
  const styles = useStyles();
  const texture = useContext(CardTextureContext);
  const material = usePanelMaterial(texture);
  return (
    <div
      className={mergeClasses(
        styles.card,
        texture !== null && styles[texture],
        texture !== null && styles.headless,
        className,
      )}
      style={material}
      data-rc-panel={texture === null ? undefined : ''}
      onClickCapture={onClickCapture}
    >
      {children}
    </div>
  );
}

export interface CardProps {
  /** Unique id of the heading, which names the card. */
  readonly id: string;
  readonly icon: IconName;
  readonly title: ReactNode;
  readonly children: ReactNode;
  /**
   * `legend`: upper-case cockpit legend (default); `sentence`: information card (EFB);
   * `ident`: an identifier such as an ICAO code, route or callsign.
   */
  readonly titleStyle?: 'legend' | 'sentence' | 'ident';
  /**
   * `header` (default): the title on the card's top line. `side`: the legend printed upright down
   * both sides, as on the A320 overhead's system panels (no icon; tags and actions above the body).
   */
  readonly titlePlacement?: 'header' | 'side';
  /** Shown right after the title: badges that qualify it (DEP, VFR, flight rules). */
  readonly tags?: ReactNode;
  /** Spoken name of the card when the title alone is too short ("METAR LFPG" for "LFPG"). */
  readonly label?: string | undefined;
  /** Shown on the right of the title: unit switches, a link to the page, a status chip. */
  readonly actions?: ReactNode;
  /** The title wraps before the actions leave its line (narrow cards with long titles). */
  readonly titleWraps?: boolean;
  /** `stale`: the data stopped updating; the card says so on its edge and in its header. */
  readonly status?: 'stale' | null;
  /** `comfortable`: panels of cockpit controls; `compact`: dense pages. */
  readonly density?: 'compact' | 'regular' | 'comfortable';
  /** Background material of the card; defaults to the page's (`CardTextureContext`), else none. */
  readonly texture?: CardTexture | undefined;
  /** `article` for a self-contained document (briefing, OFP part); default `section`. */
  readonly as?: 'section' | 'article';
  readonly headingLevel?: 'h2' | 'h3';
  /** Placement only (grid area, span): the card's own look stays here. */
  readonly className?: string | undefined;
  /** Sees every press inside the card first (the flight deck's camera follows the panel worked). */
  readonly onClickCapture?: MouseEventHandler<HTMLElement> | undefined;
}

/** A titled card: one surface, one header layout and one title style per kind, on every page. */
export function Card({
  id,
  icon,
  title,
  children,
  titleStyle = 'legend',
  titlePlacement = 'header',
  tags,
  label,
  actions,
  titleWraps = false,
  status,
  density: densityProp = 'regular',
  texture: textureProp,
  as: Tag = 'section',
  headingLevel = 'h2',
  className,
  onClickCapture,
}: CardProps) {
  const styles = useStyles();
  const density = useContext(CardDensityContext) ?? densityProp;
  const pageTexture = useContext(CardTextureContext);
  const texture = textureProp ?? pageTexture;
  const material = usePanelMaterial(texture);
  // Each panel's fasteners locked at their own angles, the same every render.
  const style = useMemo(
    () => (material === undefined ? undefined : { ...material, ...fastenerVars(id) }),
    [material, id],
  );
  const stale = status === 'stale';
  const side = titlePlacement === 'side';
  const extras = (
    <>
      {tags ? <div className={styles.tags}>{tags}</div> : null}
      {stale || actions ? (
        <div className={styles.actions}>
          {stale ? <span className={styles.staleChip}>⚠ STALE</span> : null}
          {actions}
        </div>
      ) : null}
    </>
  );
  const HeadingTag = headingLevel;
  return (
    <Tag
      className={mergeClasses(
        styles.card,
        density !== 'regular' && styles[density],
        texture !== null && styles[texture],
        stale && styles.stale,
        side && styles.sideCard,
        className,
      )}
      {...(label === undefined ? { 'aria-labelledby': id } : { 'aria-label': label })}
      style={style}
      data-rc-panel={texture === null ? undefined : ''}
      onClickCapture={onClickCapture}
    >
      {side ? (
        <>
          <HeadingTag id={id} className={mergeClasses(styles.sideLegend, styles.sideLegendStart)}>
            {title}
          </HeadingTag>
          <div className={styles.sideBody}>
            {tags || stale || actions ? <div className={styles.header}>{extras}</div> : null}
            {children}
          </div>
          {/* The same legend printed on the right edge: decoration, the heading names the card. */}
          <span
            className={mergeClasses(styles.sideLegend, styles.sideLegendEnd)}
            aria-hidden="true"
          >
            {title}
          </span>
        </>
      ) : (
        <>
          <div className={mergeClasses(styles.header, texture !== null && styles.headerTextured)}>
            <IconHeading
              icon={icon}
              id={id}
              as={headingLevel}
              className={mergeClasses(styles[titleStyle], titleWraps && styles.titleWraps)}
            >
              {title}
            </IconHeading>
            {extras}
          </div>
          {children}
        </>
      )}
    </Tag>
  );
}

/** The card surface without a header: a notice standing in for a page of cards. */
export function CardSurface({
  children,
  role,
}: {
  readonly children: ReactNode;
  readonly role?: 'status';
}) {
  const styles = useStyles();
  return (
    <div className={styles.card} role={role}>
      {children}
    </div>
  );
}

/** What a card says when it has nothing to show, with the one step that fills it. */
export function CardEmpty({
  children,
  action,
}: {
  readonly children: ReactNode;
  readonly action?: ReactNode;
}) {
  const styles = useStyles();
  return (
    <div className={styles.empty}>
      <p className={styles.muted}>{children}</p>
      {action}
    </div>
  );
}

/** A card's link to the page that does more: a full touch target, never the title itself. */
export function CardLink({
  to,
  children,
  label,
}: {
  readonly to: string;
  readonly children: ReactNode;
  /** Spoken name when the visible text is short ("FCU ›"). */
  readonly label?: string;
}) {
  const styles = useStyles();
  return (
    <Link className={styles.link} to={to} aria-label={label}>
      {children}
    </Link>
  );
}
