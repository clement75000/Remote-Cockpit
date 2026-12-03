import { Button, Field, Input } from '@fluentui/react-components';
import { useState } from 'react';
import { useRecordingActions } from '../hooks/use-recording';
import { useReportStyles } from './report-styles';

/** One-tap notes for what goes wrong most: the moment is marked with the aircraft's state. */
const QUICK_NOTES = [
  'This button did nothing',
  'Wrong value shown',
  'The screen froze',
  'The aircraft did something unexpected',
] as const;

/** Marks a moment in the recording, so it can be found among the taps and commands. */
export function NoteForm() {
  const styles = useReportStyles();
  const { addNote } = useRecordingActions();
  const [text, setText] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const send = (note: string) => {
    addNote.mutate(note, {
      onSuccess: () => {
        setSent(note);
        setText('');
      },
    });
  };
  return (
    <div className={styles.form}>
      <div className={styles.chips} role="group" aria-label="Quick notes">
        {QUICK_NOTES.map((note) => (
          <Button
            key={note}
            className={styles.chip}
            onClick={() => {
              send(note);
            }}
          >
            {note}
          </Button>
        ))}
      </div>
      <form
        className={styles.actions}
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim()) send(text.trim());
        }}
      >
        <Field
          label="Or describe the moment"
          validationState={addNote.isError ? 'error' : 'none'}
          validationMessage={addNote.isError ? addNote.error.message : null}
        >
          <Input
            value={text}
            maxLength={500}
            onChange={(_, data) => {
              setText(data.value);
            }}
          />
        </Field>
        <Button
          type="submit"
          className={styles.button}
          disabled={!text.trim() || addNote.isPending}
        >
          Add note
        </Button>
      </form>
      <p className={styles.muted} role="status">
        {sent ? `Noted: “${sent}”` : ''}
      </p>
    </div>
  );
}
