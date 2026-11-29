import type { ReactNode } from 'react';
import { Card } from '../../../shared/components/Card';
import type { IconName } from '../../../shared/icons';
import { useCardCameraFollow } from '../hooks/use-camera';
import { CameraShortcut } from './CameraShortcut';
import { useCardCameraDefault } from './card-camera-context';

export interface DeckCardProps {
  readonly icon: IconName;
  /** Unique id of the heading, which names the card; also where its camera views are saved. */
  readonly id: string;
  /** The legend, as printed on the panel and spoken by the camera buttons. */
  readonly title: string;
  readonly children: ReactNode;
  /**
   * Camera views saved on the card, and the camera following the panel the pilot works (default
   * on; off on pages that hold one camera shortcut for all their cards).
   */
  readonly camera?: boolean | undefined;
  /** `side`: the legend printed upright down both sides, as on the overhead's system panels. */
  readonly titlePlacement?: 'header' | 'side' | undefined;
  /** Shown on the header's right when the card has no camera keys of its own (a page's shortcut). */
  readonly actions?: ReactNode;
  /** Placement only (span, grid area). */
  readonly className?: string | undefined;
}

/** A Flight Deck card: the shared Card, with its saved camera views beside the legend. */
export function DeckCard({
  icon,
  id,
  title,
  children,
  camera: cameraProp,
  titlePlacement = 'header',
  actions,
  className,
}: DeckCardProps) {
  const camera = useCardCameraDefault() && cameraProp !== false;
  const follow = useCardCameraFollow(id);
  return (
    <Card
      id={id}
      icon={icon}
      title={title}
      titlePlacement={titlePlacement}
      density="comfortable"
      actions={camera ? <CameraShortcut card={id} title={title} /> : actions}
      onClickCapture={camera ? follow : undefined}
      className={className}
    >
      {children}
    </Card>
  );
}
