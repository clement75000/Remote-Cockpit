import { Button, mergeClasses } from '@fluentui/react-components';
import { Dismiss20Regular } from '@fluentui/react-icons';
import { Link } from 'react-router';
import type { AlertEntry } from '../models/alert-log';
import { GLYPH_CLASS, SEVERITY_GLYPH, SEVERITY_WORD, useAlertStyles, zulu } from './alert-styles';

export interface AlertRowProps {
  readonly alert: AlertEntry;
  /** Shown with a dismiss key (the stack); the history shows the time instead. */
  readonly onDismiss?: () => void;
  readonly onOpen?: () => void;
  /** A toast: on a phone the detail keeps to one line (the full list shows it whole). */
  readonly compact?: boolean;
}

/** One alert: glyph, worded title, detail, time; a link to the page that deals with it. */
export function AlertRow({ alert, onDismiss, onOpen, compact = false }: AlertRowProps) {
  const styles = useAlertStyles();
  const body = (
    <>
      <span className={styles.title}>{alert.text}</span>
      {alert.detail ? (
        <span className={mergeClasses(styles.detail, compact && styles.detailCompact)}>
          {alert.detail}
        </span>
      ) : null}
    </>
  );
  return (
    <div className={mergeClasses(styles.row, styles[alert.severity])}>
      <span
        className={mergeClasses(styles.glyph, styles[GLYPH_CLASS[alert.severity]])}
        role="img"
        aria-label={SEVERITY_WORD[alert.severity]}
      >
        {SEVERITY_GLYPH[alert.severity]}
      </span>
      {alert.route ? (
        <Link className={styles.text} to={alert.route} onClick={onOpen}>
          {body}
        </Link>
      ) : (
        <span className={styles.text}>{body}</span>
      )}
      {onDismiss ? (
        <Button
          className={styles.close}
          appearance="subtle"
          icon={<Dismiss20Regular />}
          aria-label={`Dismiss ${alert.text}`}
          onClick={onDismiss}
        />
      ) : (
        <time className={styles.time}>{zulu(alert.at)}</time>
      )}
    </div>
  );
}
