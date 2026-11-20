import {
  Body1,
  Caption1,
  Card,
  CardHeader,
  Title2,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import type { ReactNode } from 'react';

export interface PlannedModule {
  readonly name: string;
  readonly description: string;
  readonly phase: number;
}

export interface WorkspaceOverviewProps {
  readonly title: string;
  readonly purpose: string;
  readonly modules: readonly PlannedModule[];
  /** Live content shown between the heading and the planned-module list. */
  readonly before?: ReactNode;
}

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  // Fluent Text components are inline even when rendered as h1/p; stack them.
  heading: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  grid: {
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
  },
  phase: { color: tokens.colorNeutralForeground3 },
});

/** Workspace landing page: live content first, then the modules and the phase that delivers each. */
export function WorkspaceOverview({ title, purpose, modules, before }: WorkspaceOverviewProps) {
  const styles = useStyles();
  return (
    <section className={styles.root} aria-labelledby="workspace-title">
      <div className={styles.heading}>
        <Title2 as="h1" id="workspace-title">
          {title}
        </Title2>
        <Body1 as="p">{purpose}</Body1>
      </div>
      {before}
      <ul
        className={styles.grid}
        aria-label={`${title} modules`}
        style={{ listStyle: 'none', padding: 0 }}
      >
        {modules.map((module) => (
          <li key={module.name}>
            <Card>
              <CardHeader
                header={<Body1 as="h2">{module.name}</Body1>}
                description={<Caption1 className={styles.phase}>Phase {module.phase}</Caption1>}
              />
              <Caption1>{module.description}</Caption1>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
