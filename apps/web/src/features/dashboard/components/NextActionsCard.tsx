import { makeStyles, tokens } from '@fluentui/react-components';
import { Link } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { SHORTCUT_TARGETS, type Suggestion } from '../../phase';
import { useCardStyles } from './dashboard-styles';
import { IconTile } from '../../../shared/components/IconHeading';
import { SHORTCUT_ICONS } from '../models/dashboard-view';
import { IconHeading } from '../../../shared/components/IconHeading';

const useStyles = makeStyles({
  list: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    margin: 0,
    padding: 0,
    listStyle: 'none',
  },
  link: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalS,
    minHeight: touchTarget.standard,
    paddingInline: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground1,
    textDecorationLine: 'none',
    fontWeight: tokens.fontWeightSemibold,
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  what: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS },
  page: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    color: aviationVars.avSelected,
  },
});

/**
 * Home › NEXT: what the phase suggests and the aircraft has not done yet (docs/architecture/17
 * §5.2). Each row opens the page that does it: a tap here never changes the aircraft.
 */
export function NextActionsCard({ suggestions }: { readonly suggestions: readonly Suggestion[] }) {
  const card = useCardStyles();
  const styles = useStyles();
  return (
    <section className={card.card} aria-labelledby="home-next-title">
      <IconHeading icon="next" id="home-next-title" className={card.title}>
        NEXT
      </IconHeading>
      {suggestions.length === 0 ? (
        <p className={card.muted}>Nothing suggested.</p>
      ) : (
        <ul className={styles.list}>
          {suggestions.map((suggestion) => (
            <li key={suggestion.id}>
              <Link className={styles.link} to={SHORTCUT_TARGETS[suggestion.target].to}>
                <span className={styles.what}>
                  <IconTile icon={SHORTCUT_ICONS[suggestion.target]} />
                  {suggestion.text}
                </span>
                <span className={styles.page}>{SHORTCUT_TARGETS[suggestion.target].label} ›</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
