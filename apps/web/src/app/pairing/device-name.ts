/** Suggests a recognisable device name from the user agent (the pilot can edit it). */
export function suggestDeviceName(userAgent: string): string {
  if (/iPad/i.test(userAgent)) return 'iPad';
  if (/iPhone/i.test(userAgent)) return 'iPhone';
  if (/Android/i.test(userAgent))
    return /Mobile/i.test(userAgent) ? 'Android phone' : 'Android tablet';
  if (/Windows/i.test(userAgent)) return 'Windows PC';
  if (/Macintosh|Mac OS X/i.test(userAgent)) return 'Mac';
  if (/Linux/i.test(userAgent)) return 'Linux PC';
  return 'Browser';
}

/** Keeps only digits, max 6: tolerates "424 242" pasted from the server console. */
export const normalizePairingCode = (input: string): string => input.replace(/\D/g, '').slice(0, 6);
