import type { Timestamp } from '@remote-cockpit/domain';

/** Cryptographic primitives needed by device pairing (docs/architecture/14-security.md §18.2). */
export interface CryptoPort {
  /** Uniformly random decimal string of the given length, e.g. a pairing code. */
  randomDigits(length: number): string;
  /** URL-safe token with at least 256 bits of entropy. */
  randomToken(): string;
  /** Opaque unique identifier. */
  randomId(): string;
  /** Hex-encoded SHA-256. Only token hashes are ever stored. */
  sha256(value: string): string;
  /** Constant-time string comparison. */
  safeEqual(a: string, b: string): boolean;
}

export interface PairedDevice {
  readonly id: string;
  readonly name: string;
  readonly tokenHash: string;
  readonly pairedAt: Timestamp;
}

/** Persistence for paired devices. */
export interface DeviceRepository {
  findByTokenHash(tokenHash: string): Promise<PairedDevice | null>;
  save(device: PairedDevice): Promise<void>;
  list(): Promise<readonly PairedDevice[]>;
  remove(deviceId: string): Promise<void>;
}
