import { Body1, Button, Link, makeStyles, tokens } from '@fluentui/react-components';
import { useNavigate } from 'react-router';
import { touchTarget } from '@remote-cockpit/ui';
import { useHealth } from '../../../shared/api/use-telemetry-queries';
import { WEB_COMMIT } from '../../../shared/diagnostics/build-info';
import { AppLogo } from '../../../shared/components/AppLogo';
import { Card } from '../../../shared/components/Card';
import { ICONS } from '../../../shared/icons';
import { CREDITS, KOFI_URL, LICENSES_URL, PROJECT_URL } from '../models/links';

const useStyles = makeStyles({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalL,
    maxWidth: '960px',
  },
  text: { margin: 0 },
  intro: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalL },
  credits: { margin: 0, paddingInlineStart: tokens.spacingHorizontalXL },
  button: { minHeight: touchTarget.standard, alignSelf: 'flex-start' },
  version: { margin: 0, fontFamily: tokens.fontFamilyMonospace, overflowWrap: 'anywhere' },
});

const SupportIcon = ICONS.support;
const ReportIcon = ICONS.report;

/** Settings › About: what Remote Cockpit is, that it is free, credits, and the Ko-fi link. */
export function AboutPage() {
  const styles = useStyles();
  const health = useHealth().data;
  const navigate = useNavigate();
  return (
    <section className={styles.root} aria-labelledby="about-title">
      <h2 id="about-title">About</h2>
      <Card
        id="about-app-title"
        icon="about"
        title="Remote Cockpit"
        titleStyle="sentence"
        headingLevel="h3"
        density="comfortable"
      >
        <div className={styles.intro}>
          <AppLogo size={72} alt="" />
          <Body1 as="p" className={styles.text}>
            A pilot companion for Microsoft Flight Simulator: remote cockpit control, an EFB,
            airport maps with a taxi assistant, VNAV monitoring and VATSIM tools, on a tablet or a
            second screen.
          </Body1>
        </div>
        <Body1 as="p" className={styles.text}>
          It is free software under the GNU GPL v3.0. There is no paid version and nothing to
          unlock.{' '}
          <Link href={PROJECT_URL} target="_blank" rel="noopener noreferrer">
            Source code on GitHub
          </Link>
        </Body1>
        <Body1 as="p" className={styles.text}>
          For simulation use only. Never use it for real-world navigation.
        </Body1>
        <Body1 as="p" className={styles.version}>
          Version {health ? `${health.version} (server ${health.commit})` : '…'} · app {WEB_COMMIT}
        </Body1>
      </Card>
      <Card
        id="about-report-title"
        icon="report"
        title="Something not working?"
        titleStyle="sentence"
        headingLevel="h3"
        density="comfortable"
      >
        <Body1 as="p" className={styles.text}>
          Record the problem in the app and send the report in a GitHub issue: it carries what is
          needed to find and fix it.
        </Body1>
        <Button
          onClick={() => {
            void navigate('/settings/report');
          }}
          className={styles.button}
          icon={<ReportIcon />}
        >
          Report a problem
        </Button>
      </Card>
      <Card
        id="about-support-title"
        icon="support"
        title="Support the project"
        titleStyle="sentence"
        headingLevel="h3"
        density="comfortable"
      >
        <Body1 as="p" className={styles.text}>
          If Remote Cockpit makes your flights better, you can buy me a coffee. It&apos;s entirely
          optional.
        </Body1>
        <Button
          as="a"
          href={KOFI_URL}
          target="_blank"
          rel="noopener noreferrer"
          appearance="primary"
          icon={<SupportIcon />}
          className={styles.button}
          aria-label="Support Remote Cockpit on Ko-fi (opens in a new tab)"
        >
          Support on Ko-fi
        </Button>
      </Card>
      <Card
        id="about-credits-title"
        icon="credits"
        title="Credits"
        titleStyle="sentence"
        headingLevel="h3"
        density="comfortable"
      >
        <ul className={styles.credits}>
          {CREDITS.map((credit) => (
            <li key={credit.name}>
              <Body1>
                {credit.name}: {credit.use}
              </Body1>
            </li>
          ))}
        </ul>
        <Body1 as="p" className={styles.text}>
          Not affiliated with Microsoft, Asobo, FlyByWire, Navigraph/SimBrief or VATSIM.
        </Body1>
        <Body1 as="p" className={styles.text}>
          <Link href={LICENSES_URL} target="_blank" rel="noopener noreferrer">
            Licences of included software
          </Link>
        </Body1>
      </Card>
    </section>
  );
}
