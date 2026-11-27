import { makeStyles, tokens } from '@fluentui/react-components';
import { Link } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { SHORTCUT_TARGETS, type Suggestion } from '../../phase';
import { Card, CardEmpty } from '../../../shared/components/Card';
import { IconTile } from '../../../shared/components/IconHeading';
import { SHORTCUT_ICONS } from '../models/dashboard-view';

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
  const styles = useStyles();
  return (
    <Card id="home-next-title" icon="next" title="NEXT">
      {suggestions.length === 0 ? (
        <CardEmpty>Nothing suggested.</CardEmpty>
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
    </Card>
  );
}
