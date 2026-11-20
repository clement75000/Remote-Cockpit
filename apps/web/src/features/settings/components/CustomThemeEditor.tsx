import {
  Button,
  Field,
  MessageBar,
  MessageBarBody,
  ToggleButton,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { useState } from 'react';
import { touchTarget, type ThemeMode, type ThemeSelection } from '@remote-cockpit/ui';
import { customDraftFor, type CustomThemeDraft } from '../models/appearance';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  row: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: tokens.spacingHorizontalM,
  },
  color: {
    width: touchTarget.flightControl,
    height: touchTarget.standard,
    padding: 0,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStrokeAccessible}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: 'transparent',
    cursor: 'pointer',
  },
  mode: { minHeight: touchTarget.standard },
});

export interface CustomThemeEditorProps {
  readonly selection: ThemeSelection;
  readonly onApply: (draft: CustomThemeDraft) => void;
  readonly summary: { readonly passes: boolean; readonly message: string } | null;
}

/** Accent colour + light/dark base. Applying previews immediately across the whole app. */
export function CustomThemeEditor({ selection, onApply, summary }: CustomThemeEditorProps) {
  const styles = useStyles();
  const [draft, setDraft] = useState<CustomThemeDraft>(() => customDraftFor(selection));
  const update = (next: Partial<CustomThemeDraft>) => {
    const merged = { ...draft, ...next };
    setDraft(merged);
    onApply(merged);
  };
  const setMode = (mode: ThemeMode) => {
    update({ mode });
  };

  return (
    <div className={styles.root}>
      <div className={styles.row}>
        <Field label="Accent colour">
          <input
            type="color"
            className={styles.color}
            value={draft.accent}
            aria-label="Accent colour"
            onChange={(event) => {
              update({ accent: event.target.value.toUpperCase() });
            }}
          />
        </Field>
        <div role="group" aria-label="Base">
          <ToggleButton
            className={styles.mode}
            checked={draft.mode === 'light'}
            onClick={() => {
              setMode('light');
            }}
          >
            Light base
          </ToggleButton>
          <ToggleButton
            className={styles.mode}
            checked={draft.mode === 'dark'}
            onClick={() => {
              setMode('dark');
            }}
          >
            Dark base
          </ToggleButton>
        </div>
        <Button
          className={styles.mode}
          onClick={() => {
            onApply(draft);
          }}
        >
          Use custom theme
        </Button>
      </div>
      {summary ? (
        <MessageBar intent={summary.passes ? 'success' : 'warning'}>
          <MessageBarBody>{summary.message}</MessageBarBody>
        </MessageBar>
      ) : null}
    </div>
  );
}
