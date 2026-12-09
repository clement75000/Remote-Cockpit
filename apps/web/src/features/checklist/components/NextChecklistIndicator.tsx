import { makeStyles, tokens } from '@fluentui/react-components';
import { Link } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { useChecklistDefinitions, useChecklistSession } from '../hooks/use-checklists';
import { checklistUrl } from '../models/checklist-view';
import { ICONS } from '../../../shared/icons';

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
  // The clipboard says "checklist" even when the label has given way: the cyan title alone
  // ("TAXI") read as a second flight phase next to the phase key.
  icon: { flexShrink: 0, color: tokens.colorNeutralForeground3 },
});

/** Status strip: the next checklist due, one touch from anywhere (docs §8). */
export function NextChecklistIndicator() {
  const styles = useStyles();
  const set = useChecklistDefinitions().data;
  const due = useChecklistSession().data?.due ?? null;
  const definition = set?.checklists.find((checklist) => checklist.id === due);
  if (!definition) return null;
  const Icon = ICONS.checklist;
  return (
    <Link
      className={styles.link}
      to={checklistUrl(definition.id)}
      aria-label={`Next checklist due: ${definition.title}`}
    >
      <Icon className={styles.icon} aria-hidden="true" />
      <span className={styles.label}>CHECKLIST</span>
      <span className={styles.title}>{definition.title}</span>
    </Link>
  );
}
