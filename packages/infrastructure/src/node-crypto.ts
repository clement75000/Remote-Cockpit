import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { CryptoPort } from '@remote-cockpit/application';

/** `CryptoPort` backed by Node's CSPRNG. */
export class NodeCrypto implements CryptoPort {
  randomDigits(length: number): string {
    let digits = '';
    for (let i = 0; i < length; i++) digits += String(randomInt(0, 10));
    return digits;
  }

  randomToken(): string {
    return randomBytes(32).toString('base64url');
  }

  randomId(): string {
    return randomUUID();
  }

  sha256(value: string): string {
    return createHash('sha256').update(value, 'utf8').digest('hex');
  }

  safeEqual(a: string, b: string): boolean {
    const left = Buffer.from(a, 'utf8');
    const right = Buffer.from(b, 'utf8');
    return left.length === right.length && timingSafeEqual(left, right);
  }
}
