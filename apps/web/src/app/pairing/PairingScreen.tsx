import {
  Body1,
  Button,
  Card,
  Field,
  Input,
  MessageBar,
  MessageBarBody,
  Title2,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { useState } from 'react';
import { touchTarget } from '@remote-cockpit/ui';
import { AppLogo } from '../../shared/components/AppLogo';
import { normalizePairingCode, suggestDeviceName } from './device-name';
import { usePairDevice } from './use-pair-device';

const useStyles = makeStyles({
  page: {
    display: 'grid',
    placeItems: 'center',
    minHeight: '100%',
    padding: tokens.spacingHorizontalL,
    boxSizing: 'border-box',
    backgroundColor: tokens.colorNeutralBackground1,
  },
  // Fluent Text components are inline even when rendered as h1/p; stack them.
  heading: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  logo: { alignSelf: 'center', marginBlockEnd: tokens.spacingVerticalM },
  card: { width: '100%', maxWidth: '420px', padding: tokens.spacingHorizontalXL },
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  code: { width: '100%', minWidth: 0, minHeight: touchTarget.flightControl },
  codeInput: {
    width: '100%',
    minWidth: 0,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeHero700,
    letterSpacing: '0.3em',
  },
  submit: { minHeight: touchTarget.flightControl },
});

/**
 * First-run screen: pairs this device with the Remote Cockpit server
 * (docs/architecture/14-security.md §18.2). The code is shown in the server console.
 */
export function PairingScreen() {
  const styles = useStyles();
  const [code, setCode] = useState('');
  const [deviceName, setDeviceName] = useState(() => suggestDeviceName(navigator.userAgent));
  const pair = usePairDevice();
  const canSubmit = code.length === 6 && deviceName.trim().length > 0 && !pair.isPending;

  const onSubmit = (event: { preventDefault: () => void }) => {
    event.preventDefault();
    if (canSubmit) pair.mutate({ code, deviceName: deviceName.trim() });
  };

  return (
    <main className={styles.page}>
      <Card className={styles.card}>
        <form className={styles.form} onSubmit={onSubmit} aria-labelledby="pairing-title">
          <div className={styles.heading}>
            <AppLogo size={88} className={styles.logo} />
            <Title2 as="h1" id="pairing-title">
              Pair this device
            </Title2>
            <Body1 as="p">
              Enter the 6-digit code shown in the Remote Cockpit server window on the simulator PC.
            </Body1>
          </div>
          <Field label="Pairing code" required>
            <Input
              className={styles.code}
              input={{ className: styles.codeInput }}
              value={code}
              onChange={(_, data) => {
                setCode(normalizePairingCode(data.value));
              }}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
            />
          </Field>
          <Field label="Device name" hint="Helps you recognise this device later.">
            <Input
              value={deviceName}
              maxLength={64}
              onChange={(_, data) => {
                setDeviceName(data.value);
              }}
            />
          </Field>
          {pair.isError ? (
            <MessageBar intent="error">
              <MessageBarBody>{pair.error.message}</MessageBarBody>
            </MessageBar>
          ) : null}
          <Button
            className={styles.submit}
            appearance="primary"
            type="submit"
            disabled={!canSubmit}
          >
            {pair.isPending ? 'Pairing…' : 'Pair device'}
          </Button>
        </form>
      </Card>
    </main>
  );
}
