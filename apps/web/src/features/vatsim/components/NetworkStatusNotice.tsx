import { MessageBar, MessageBarBody } from '@fluentui/react-components';
import { useNow } from '../../../shared/hooks/use-now';
import { useNetworkStatus } from '../../../shared/api/use-network-queries';

/** Says when the network data cannot be trusted: disabled, unavailable or old. */
export function NetworkStatusNotice() {
  const status = useNetworkStatus().data;
  const now = useNow(15_000);
  if (!status) return null;
  switch (status.state) {
    case 'ok':
    case 'idle':
      return null;
    case 'disabled':
      return (
        <MessageBar intent="info">
          <MessageBarBody>
            Online network data is switched off on the server (RC_NETWORK=none).
          </MessageBarBody>
        </MessageBar>
      );
    case 'unavailable':
      return (
        <MessageBar intent="warning">
          <MessageBarBody>
            VATSIM data unavailable: {status.error ?? 'no answer from the feed'}.
          </MessageBarBody>
        </MessageBar>
      );
    case 'stale': {
      const minutes =
        status.updatedAt === null ? null : Math.round((now - status.updatedAt) / 60_000);
      return (
        <MessageBar intent="warning">
          <MessageBarBody>
            VATSIM data is old{minutes === null ? '' : ` (${String(minutes)} min)`}
            {status.error ? `: ${status.error}` : ''}. Stations shown may have left.
          </MessageBarBody>
        </MessageBar>
      );
    }
  }
}
