import { Body1 } from '@fluentui/react-components';
import {
  useAircraftIdentity,
  useSimulatorConnection,
} from '../../../shared/api/use-telemetry-queries';
import { CardSurface } from '../../../shared/components/Card';
import { controlsNotice } from '../models/availability';
import { useControlStyles } from './control-styles';

/** Shown instead of controls while there is no flight deck read-back to show. */
export function ControlsUnavailable({ notice }: { readonly notice?: string }) {
  const control = useControlStyles();
  const connection = useSimulatorConnection().data;
  const identity = useAircraftIdentity().data;
  return (
    <CardSurface role="status">
      <Body1 as="p" className={control.notice}>
        {notice ?? controlsNotice(connection, identity)}
      </Body1>
    </CardSurface>
  );
}
