import { makeStyles, mergeClasses, tokens, typographyStyles } from '@fluentui/react-components';
import type { ReactNode } from 'react';
import { ICONS, type IconName } from '../icons';

const useStyles = makeStyles({
  heading: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    minWidth: 0,
    margin: 0,
  },
  // A recessed tile with the icon in the brand colour: the same shape everywhere, distinct from
  // the aviation status colours, which keep their meaning (brand text on surface 1 is a
  // contrast-checked pair).
  tile: {
    display: 'inline-grid',
    placeItems: 'center',
    flexShrink: 0,
    width: '28px',
    height: '28px',
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorBrandForeground1,
  },
  text: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' },
  /** Same type as Fluent `Subtitle2`, for card titles in sentence case. */
  subtitle: { ...typographyStyles.subtitle2 },
});

/** The icon of a card or panel, in its tile. Decorative: the heading text names the card. */
export function IconTile({
  icon,
  className,
}: {
  readonly icon: IconName;
  readonly className?: string;
}) {
  const styles = useStyles();
  const Icon = ICONS[icon];
  return (
    <span className={mergeClasses(styles.tile, className)} aria-hidden="true">
      <Icon />
    </span>
  );
}

export interface IconHeadingProps {
  readonly icon: IconName;
  readonly children: ReactNode;
  readonly as?: 'h2' | 'h3';
  readonly id?: string;
  /** The card's own heading style (size, colour, letter spacing). */
  readonly className?: string;
  /** `subtitle`: Fluent Subtitle2 type (card titles); default: the caller's class only. */
  readonly variant?: 'subtitle';
}

/** A card or panel heading led by its icon tile (docs/architecture/17 §6). */
export function IconHeading({
  icon,
  children,
  as: Tag = 'h2',
  id,
  className,
  variant,
}: IconHeadingProps) {
  const styles = useStyles();
  return (
    <Tag
      id={id}
      className={mergeClasses(styles.heading, variant === 'subtitle' && styles.subtitle, className)}
    >
      <IconTile icon={icon} />
      <span className={styles.text}>{children}</span>
    </Tag>
  );
}
