import { usePairingStore } from '../../../shared/state/pairing-store';

/**
 * Saves a report's zip on this device. Fetched with the device token (a plain link can't send
 * it), then handed to the browser as a download.
 */
export async function downloadReport(id: string): Promise<void> {
  const token = usePairingStore.getState().token;
  const response = await fetch(`/api/v1/diagnostics/reports/${encodeURIComponent(id)}/archive`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
    cache: 'no-store',
  });
  if (!response.ok)
    throw new Error(`The report could not be downloaded (${String(response.status)}).`);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = `remote-cockpit-report-${id}.zip`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}
