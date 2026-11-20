import { err, ok, type Result } from '@remote-cockpit/shared';
import { timestamp, type Timestamp } from '@remote-cockpit/domain';
import type { Clock, CryptoPort, DeviceRepository, PairedDevice } from '../ports';

export const PAIRING_CODE_LENGTH = 6;
export const PAIRING_CODE_TTL_MS = 10 * 60_000;
export const PAIRING_MAX_FAILED_ATTEMPTS = 5;

export interface PairingCode {
  readonly code: string;
  readonly expiresAt: Timestamp;
}

export type PairingError = { readonly kind: 'invalidCode' } | { readonly kind: 'expiredCode' };

export interface PairingServiceDeps {
  readonly clock: Clock;
  readonly crypto: CryptoPort;
  readonly devices: DeviceRepository;
  /** Called whenever a new code becomes valid, so it can be shown on the sim PC. */
  readonly onCodeIssued?: (code: PairingCode) => void;
  /**
   * Development/e2e only: a fixed code that never rotates. Never set this on a network you don't
   * control (the API logs a warning when it is set).
   */
  readonly fixedCode?: string;
}

/**
 * Device pairing (docs/architecture/14-security.md §18.2). One short-lived code is valid at a
 * time. It rotates on expiry, after a successful pairing, and after too many wrong guesses, which
 * bounds brute-force attempts per code to `PAIRING_MAX_FAILED_ATTEMPTS` in 10^6.
 */
export class PairingService {
  private current: PairingCode;
  private failedAttempts = 0;

  constructor(private readonly deps: PairingServiceDeps) {
    this.current = this.issue();
  }

  /** The code currently accepted, rotated first if it has expired. */
  currentCode(): PairingCode {
    if (this.isExpired(this.current)) this.current = this.issue();
    return this.current;
  }

  async pair(
    code: string,
    deviceName: string,
  ): Promise<Result<{ readonly device: PairedDevice; readonly token: string }, PairingError>> {
    if (this.isExpired(this.current)) {
      this.current = this.issue();
      return err({ kind: 'expiredCode' });
    }
    if (!this.deps.crypto.safeEqual(code, this.current.code)) {
      this.failedAttempts += 1;
      if (this.failedAttempts >= PAIRING_MAX_FAILED_ATTEMPTS) this.current = this.issue();
      return err({ kind: 'invalidCode' });
    }
    const token = this.deps.crypto.randomToken();
    const device: PairedDevice = {
      id: this.deps.crypto.randomId(),
      name: deviceName,
      tokenHash: this.deps.crypto.sha256(token),
      pairedAt: this.deps.clock.now(),
    };
    await this.deps.devices.save(device);
    this.current = this.issue();
    return ok({ device, token });
  }

  /** Resolves a bearer token to its paired device, or `null` when unknown or revoked. */
  authenticate(token: string): Promise<PairedDevice | null> {
    if (token.length === 0) return Promise.resolve(null);
    return this.deps.devices.findByTokenHash(this.deps.crypto.sha256(token));
  }

  private isExpired(code: PairingCode): boolean {
    return this.deps.fixedCode === undefined && this.deps.clock.now() >= code.expiresAt;
  }

  private issue(): PairingCode {
    this.failedAttempts = 0;
    const code: PairingCode = {
      code: this.deps.fixedCode ?? this.deps.crypto.randomDigits(PAIRING_CODE_LENGTH),
      expiresAt: timestamp(this.deps.clock.now() + PAIRING_CODE_TTL_MS),
    };
    this.deps.onCodeIssued?.(code);
    return code;
  }
}
