/**
 * SimConnect adapter and aircraft profiles (ADR-0003,
 * docs/architecture/13-simulator-integration.md). Live aircraft state for the composite provider.
 */
export * from './session';
export * from './node-simconnect-connector';
export * from './simconnect-transport';
export * from './position-simvars';
export * from './profiles/aircraft-profile';
export * from './profiles/profiles';
export * from './profiles/a32nx/a32nx-cockpit-state';
export * from './profiles/a32nx/a32nx-commands';
export * from './traffic-simvars';
