/**
 * Application ports. Each port is introduced in the phase that first implements it, so that its
 * surface is designed against a real use case rather than guessed (avoid premature abstraction):
 *
 * | Port                    | Phase | Bounded context                 |
 * |-------------------------|-------|---------------------------------|
 * | ISimulatorProvider      | 0     | Simulator integration           |
 * | IAircraftStateService   | 0     | Aircraft state (shared kernel)  |
 * | Clock, Scheduler        | 0-1   | Cross-cutting                   |
 * | CryptoPort, DeviceRepo  | 1     | Device pairing (security)       |
 * | AirportDataSource/Cache | 3     | Airport & taxi (maps/core)      |
 * | INavigationService      | 2-4   | Navigation                      |
 * | IFlightPlanService      | 5     | Flight plan & VNAV              |
 * | IChecklistService       | 8     | Checklist                       |
 * | IOnlineNetworkService   | 9     | Online network                  |
 * | IWeightBalanceService   | 10    | Performance & W&B               |
 * | IPerformanceService     | 11    | Performance & W&B               |
 */
export type * from './simulator-provider';
export type * from './aircraft-state-service';
export type * from './clock';
export type * from './scheduler';
export type * from './security';
export type * from './airport-data';
export type * from './flight-plan';
export type * from './fms';
export type * from './checklist';
export type * from './online-network';
export type * from './weather';
export type * from './camera-shortcuts';
