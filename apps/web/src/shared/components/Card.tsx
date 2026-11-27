import { makeStyles, mergeClasses, tokens, typographyStyles } from '@fluentui/react-components';
import { createContext, useContext, type MouseEventHandler, type ReactNode } from 'react';
import { Link } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import type { IconName } from '../icons';
import { IconHeading } from './IconHeading';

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
  /** Shown right after the title: badges that qualify it (DEP, VFR, flight rules). */
  readonly tags?: ReactNode;
  /** Spoken name of the card when the title alone is too short ("METAR LFPG" for "LFPG"). */
  readonly label?: string | undefined;
  /** Shown on the right of the title: unit switches, a link to the page, a status chip. */
  readonly actions?: ReactNode;
  /** `stale`: the data stopped updating; the card says so on its edge and in its header. */
  readonly status?: 'stale' | null;
  /** `comfortable`: panels of cockpit controls; `compact`: dense pages. */
  readonly density?: 'compact' | 'regular' | 'comfortable';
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
  tags,
  label,
  actions,
  status,
  density: densityProp = 'regular',
  as: Tag = 'section',
  headingLevel = 'h2',
  className,
  onClickCapture,
}: CardProps) {
  const styles = useStyles();
  const density = useContext(CardDensityContext) ?? densityProp;
  const stale = status === 'stale';
  return (
    <Tag
      className={mergeClasses(
        styles.card,
        density !== 'regular' && styles[density],
        stale && styles.stale,
        className,
      )}
      {...(label === undefined ? { 'aria-labelledby': id } : { 'aria-label': label })}
      onClickCapture={onClickCapture}
    >
      <div className={styles.header}>
        <IconHeading icon={icon} id={id} as={headingLevel} className={styles[titleStyle]}>
          {title}
        </IconHeading>
        {tags ? <div className={styles.tags}>{tags}</div> : null}
        {stale || actions ? (
          <div className={styles.actions}>
            {stale ? <span className={styles.staleChip}>⚠ STALE</span> : null}
            {actions}
          </div>
        ) : null}
      </div>
      {children}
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
