import { mergeClasses } from '@fluentui/react-components';
import type { ReactNode } from 'react';
import { useControlStyles } from './control-styles';

export interface ControlPanelProps {
  /** Panel legend, e.g. "ADIRS". */
  readonly title: string;
  /** Unique id of the heading, which names the section. */
  readonly id: string;
  readonly children: ReactNode;
  /** Spans two rows of the page grid (a tall instrument beside shorter panels). */
  readonly tall?: boolean;
}

/** One cockpit panel: a titled card of controls, laid side by side as the card width allows. */
export function ControlPanel({ title, id, children, tall = false }: ControlPanelProps) {
  const control = useControlStyles();
  return (
    <section className={mergeClasses(control.panel, tall && control.tall)} aria-labelledby={id}>
      <h2 id={id} className={control.panelTitle}>
        {title}
      </h2>
      <div className={control.switches}>{children}</div>
    </section>
  );
}
