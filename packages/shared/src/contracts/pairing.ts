import { z } from 'zod';

/** `POST /api/v1/pairing` request (docs/architecture/14-security.md §18.2). */
export const pairingRequestSchema = z.object({
  code: z.string().regex(/^\d{6}$/, 'Pairing code must be 6 digits'),
  deviceName: z.string().trim().min(1).max(64),
});
export type PairingRequest = z.infer<typeof pairingRequestSchema>;

export const pairingResponseSchema = z.object({
  deviceId: z.string().min(1),
  token: z.string().min(32),
});
export type PairingResponse = z.infer<typeof pairingResponseSchema>;

/** RFC 9457 Problem Details, used for every API error. */
export const problemSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  detail: z.string().optional(),
  code: z.string(),
});
export type Problem = z.infer<typeof problemSchema>;
