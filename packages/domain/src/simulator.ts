/** Connection state of the simulator link as seen by the platform (FR-PLT-01). */
export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'degraded';

/** Individual transports behind the composite provider (ADR-0003). */
export type SimulatorTransport = 'simbridge' | 'simconnect';
