import { makeStyles, tokens } from '@fluentui/react-components';
import { Link } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { useChecklistDefinitions, useChecklistSession } from '../hooks/use-checklists';
import { checklistUrl } from '../models/checklist-view';

const useStyles = makeStyles({
  link: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalXS,
    minHeight: touchTarget.minimum,
    paddingInline: tokens.spacingHorizontalS,
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    whiteSpace: 'nowrap',
    textDecorationLine: 'none',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  label: {
    color: tokens.colorNeutralForeground3,
    // Status strip running short (first stage): the checklist title alone.
    '@container (max-width: 759px)': { display: 'none' },
    '@media (max-width: 767px)': { display: 'none' },
  },
  title: { color: aviationVars.avSelected },
});

/** Status strip: the next checklist due, one touch from anywhere (docs §8). */
export function NextChecklistIndicator() {
  const styles = useStyles();
  const set = useChecklistDefinitions().data;
  const due = useChecklistSession().data?.due ?? null;
  const definition = set?.checklists.find((checklist) => checklist.id === due);
  if (!definition) return null;
  return (
    <Link
      className={styles.link}
      to={checklistUrl(definition.id)}
      aria-label={`Next checklist due: ${definition.title}`}
    >
      <span className={styles.label}>CHECKLIST</span>
      <span className={styles.title}>{definition.title}</span>
    </Link>
  );
}
