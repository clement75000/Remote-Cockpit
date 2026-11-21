import type { AirspaceReference, NetworkMember, NetworkSnapshot } from '@remote-cockpit/domain';
import type { Result } from '@remote-cockpit/shared';

/** Why online network data could not be read. */
export type NetworkSourceError =
  | { readonly kind: 'unavailable'; readonly reason: string }
  | { readonly kind: 'invalidData'; readonly reason: string }
  | { readonly kind: 'notFound' };

/** Port: the network's live picture (VATSIM data feed v3 in production). */
export interface NetworkFeedSource {
  fetchSnapshot(): Promise<Result<NetworkSnapshot, NetworkSourceError>>;
}

/** Port: where airports and airspace sectors are (VATSpy data in production), cached by the adapter. */
export interface AirspaceReferenceSource {
  load(): Promise<Result<AirspaceReference, NetworkSourceError>>;
}

/** Port: the public profile of a member (rating, hours). */
export interface NetworkMemberSource {
  fetchMember(cid: number): Promise<Result<NetworkMember, NetworkSourceError>>;
}
