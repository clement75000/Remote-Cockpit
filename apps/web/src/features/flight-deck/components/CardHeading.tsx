import type { ReactNode } from 'react';
import { IconHeading } from '../../../shared/components/IconHeading';
import type { IconName } from '../../../shared/icons';
import { CameraShortcut } from './CameraShortcut';
import { useControlStyles } from './control-styles';

export interface CardHeadingProps {
  readonly icon: IconName;
  /** Unique id of the heading, which names the card; also where its camera views are saved. */
  readonly id: string;
  /** The legend as spoken, for the camera buttons. */
  readonly title: string;
  readonly children: ReactNode;
  /** Camera views saved on the card (default on). */
  readonly camera?: boolean;
}

/** A card legend with the card's saved camera views beside it. */
export function CardHeading({ icon, id, title, children, camera = true }: CardHeadingProps) {
  const control = useControlStyles();
  return (
    <div className={control.panelHeader}>
      <IconHeading icon={icon} id={id} className={control.panelTitle}>
        {children}
      </IconHeading>
      {camera ? <CameraShortcut card={id} title={title} /> : null}
    </div>
  );
}
