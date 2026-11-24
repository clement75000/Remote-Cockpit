import { Body1, Button, Card, Link, makeStyles, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
import { IconHeading } from '../../../shared/components/IconHeading';
import { ICONS } from '../../../shared/icons';
import { CREDITS, KOFI_URL, LICENSES_URL, PROJECT_URL } from '../models/links';

const useStyles = makeStyles({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalL,
    maxWidth: '960px',
  },
  card: {
    padding: tokens.spacingHorizontalL,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
  },
  text: { margin: 0 },
  credits: { margin: 0, paddingInlineStart: tokens.spacingHorizontalXL },
  button: { minHeight: touchTarget.standard, alignSelf: 'flex-start' },
});

const SupportIcon = ICONS.support;

/** Settings › About: what Remote Cockpit is, that it is free, credits, and the Ko-fi link. */
export function AboutPage() {
  const styles = useStyles();
  return (
    <section className={styles.root} aria-labelledby="about-title">
      <h2 id="about-title">About</h2>
      <Card className={styles.card}>
        <IconHeading icon="about" as="h3" variant="subtitle">
          Remote Cockpit
        </IconHeading>
        <Body1 as="p" className={styles.text}>
          A pilot companion for Microsoft Flight Simulator: remote cockpit control, an EFB, airport
          maps with a taxi assistant, VNAV monitoring and VATSIM tools, on a tablet or a second
          screen.
        </Body1>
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
      </Card>
      <Card className={styles.card}>
        <IconHeading icon="support" as="h3" variant="subtitle">
          Support the project
        </IconHeading>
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
      <Card className={styles.card}>
        <IconHeading icon="credits" as="h3" variant="subtitle">
          Credits
        </IconHeading>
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
