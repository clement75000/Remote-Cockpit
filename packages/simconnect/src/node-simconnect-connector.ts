import nodeSimConnect from 'node-simconnect';
import type { Unsubscribe } from '@remote-cockpit/application';
import type {
  SampleRate,
  SimConnectConnector,
  SimConnectSession,
  SimVarDefinition,
  SimVarType,
  SimVarValue,
  NearbyObject,
} from './session';

// node-simconnect is CommonJS; its named exports are read from the default import.
const {
  open,
  Protocol,
  SimConnectConstants,
  SimConnectDataType,
  SimConnectPeriod,
  DataRequestFlag,
  SimObjectType,
  EventFlag,
  RawBuffer,
} = nodeSimConnect;

/** SimConnect's maximum radius for requests by object type. */
const MAX_TYPE_RADIUS_METERS = 200_000;
const NEARBY_TIMEOUT_MS = 3_000;
const AIRCRAFT_PATH_TIMEOUT_MS = 3_000;
/** Client event ID of our `FlightLoaded` subscription (any ID unused by this connection). */
const FLIGHT_LOADED_EVENT = 0x4000;
/** Client event ID of our `AircraftLoaded` subscription. */
const AIRCRAFT_LOADED_EVENT = 0x4001;
/** Client event IDs for transmitted events start here (after the system event IDs). */
const FIRST_TRANSMIT_EVENT = 0x4002;
/** `SIMCONNECT_GROUP_PRIORITY_HIGHEST` (a const enum in node-simconnect, not usable here). */
const GROUP_PRIORITY_HIGHEST = 1;

/**
 * MobiFlight WASM module, default client: commands such as `MF.SimVars.Set.<calculator code>` are
 * written as a 256-byte string to its `MobiFlight.Command` client data area. The IDs are ours.
 */
const MOBIFLIGHT_COMMAND_AREA = 'MobiFlight.Command';
const MOBIFLIGHT_MESSAGE_SIZE = 256;
const MOBIFLIGHT_COMMAND_CLIENT_DATA = 0x4000;
const MOBIFLIGHT_COMMAND_DEFINITION = 0x4000;

/** The protocol fields are unsigned; the simulator reads them as int32. */
const unsigned = (value: number): number => Math.trunc(value) >>> 0;

type Connection = Awaited<ReturnType<typeof open>>['handle'];
type RecvData = Parameters<Parameters<Connection['on']>[1]>[0];

function dataType(type: SimVarType) {
  switch (type) {
    case 'float64':
      return SimConnectDataType.FLOAT64;
    case 'int32':
      return SimConnectDataType.INT32;
    case 'string256':
      return SimConnectDataType.STRING256;
    case 'xyz':
      return SimConnectDataType.XYZ;
  }
}

/**
 * `SimConnectConnector` on `node-simconnect` (pure-JS SimConnect protocol). It opens with the
 * MSFS 2020 protocol, which MSFS 2024 also accepts. Not unit-tested: it is a thin translation
 * layer verified against a live simulator (docs/architecture/13-simulator-integration.md §17.7).
 */
export class NodeSimConnectConnector implements SimConnectConnector {
  async open(appName: string): Promise<SimConnectSession> {
    const { recvOpen, handle } = await open(appName, Protocol.KittyHawk);
    return new NodeSimConnectSession(recvOpen.applicationName, handle);
  }
}

class NodeSimConnectSession implements SimConnectSession {
  private nextId = 1;
  private closed = false;
  private readonly closeListeners = new Set<() => void>();

  constructor(
    readonly applicationName: string,
    private readonly handle: Connection,
  ) {
    const onClosed = () => {
      this.markClosed();
    };
    handle.on('quit', onClosed);
    handle.on('close', onClosed);
    handle.on('error', onClosed);
  }

  subscribe(
    variables: readonly SimVarDefinition[],
    rate: SampleRate,
    onData: (values: readonly SimVarValue[]) => void,
  ): Unsubscribe {
    const id = this.nextId++;
    for (const variable of variables) {
      this.handle.addToDataDefinition(
        id,
        variable.name,
        variable.unit,
        dataType(variable.type),
        variable.epsilon ?? 0,
      );
    }
    const listener = (recv: RecvData) => {
      if (!isSimObjectData(recv) || recv.requestID !== id) return;
      onData(variables.map((variable) => readValue(recv.data, variable.type)));
    };
    this.handle.on('simObjectData', listener);
    if (rate.kind === 'frames' || rate.kind === 'framesOnChange') {
      this.handle.requestDataOnSimObject(
        id,
        id,
        SimConnectConstants.OBJECT_ID_USER,
        SimConnectPeriod.SIM_FRAME,
        rate.kind === 'frames'
          ? DataRequestFlag.DATA_REQUEST_FLAG_DEFAULT
          : DataRequestFlag.DATA_REQUEST_FLAG_CHANGED,
        0,
        Math.max(0, rate.every - 1),
      );
    } else {
      this.handle.requestDataOnSimObject(
        id,
        id,
        SimConnectConstants.OBJECT_ID_USER,
        SimConnectPeriod.SECOND,
        DataRequestFlag.DATA_REQUEST_FLAG_CHANGED,
      );
    }
    return () => {
      this.handle.off('simObjectData', listener);
      if (this.closed) return;
      this.handle.requestDataOnSimObject(
        id,
        id,
        SimConnectConstants.OBJECT_ID_USER,
        SimConnectPeriod.NEVER,
      );
      this.handle.clearDataDefinition(id);
    };
  }

  /** Data definitions for nearby-aircraft requests, one per variable list. */
  private readonly nearbyDefinitions = new Map<readonly SimVarDefinition[], number>();

  requestNearbyAircraft(
    variables: readonly SimVarDefinition[],
    radiusMeters: number,
  ): Promise<readonly NearbyObject[]> {
    let definition = this.nearbyDefinitions.get(variables);
    if (definition === undefined) {
      definition = this.nextId++;
      for (const variable of variables)
        this.handle.addToDataDefinition(
          definition,
          variable.name,
          variable.unit,
          dataType(variable.type),
        );
      this.nearbyDefinitions.set(variables, definition);
    }
    const request = this.nextId++;
    return new Promise((resolve) => {
      const objects: NearbyObject[] = [];
      const finish = () => {
        clearTimeout(timer);
        this.handle.off('simObjectDataByType', listener);
        resolve(objects);
      };
      const listener = (recv: RecvData) => {
        if (!isSimObjectData(recv) || recv.requestID !== request) return;
        const entry = recv as unknown as SimObjectData & {
          objectID: number;
          entryNumber: number;
          outOf: number;
        };
        if (entry.outOf > 0)
          objects.push({
            objectId: entry.objectID,
            values: variables.map((variable) => readValue(entry.data, variable.type)),
          });
        if (entry.entryNumber >= entry.outOf) finish();
      };
      // Answers that never complete (simulator busy, closing) must not leave the poll hanging.
      const timer = setTimeout(finish, NEARBY_TIMEOUT_MS);
      this.handle.on('simObjectDataByType', listener);
      this.handle.requestDataOnSimObjectType(
        request,
        definition,
        Math.min(MAX_TYPE_RADIUS_METERS, Math.max(0, radiusMeters)),
        SimObjectType.AIRCRAFT,
      );
    });
  }

  onFlightLoaded(listener: (flight: string) => void): Unsubscribe {
    const handler = (recv: { clientEventId: number; fileName: string }) => {
      if (recv.clientEventId === FLIGHT_LOADED_EVENT) listener(recv.fileName);
    };
    if (this.flightLoadedListeners++ === 0)
      this.handle.subscribeToSystemEvent(FLIGHT_LOADED_EVENT, 'FlightLoaded');
    this.handle.on('eventFilename', handler);
    return () => {
      this.handle.off('eventFilename', handler);
      if (--this.flightLoadedListeners === 0 && !this.closed)
        this.handle.unsubscribeFromSystemEvent(FLIGHT_LOADED_EVENT);
    };
  }

  private flightLoadedListeners = 0;

  onAircraftLoaded(listener: (path: string) => void): Unsubscribe {
    const handler = (recv: { clientEventId: number; fileName: string }) => {
      if (recv.clientEventId === AIRCRAFT_LOADED_EVENT) listener(recv.fileName);
    };
    if (this.aircraftLoadedListeners++ === 0)
      this.handle.subscribeToSystemEvent(AIRCRAFT_LOADED_EVENT, 'AircraftLoaded');
    this.handle.on('eventFilename', handler);
    return () => {
      this.handle.off('eventFilename', handler);
      if (--this.aircraftLoadedListeners === 0 && !this.closed)
        this.handle.unsubscribeFromSystemEvent(AIRCRAFT_LOADED_EVENT);
    };
  }

  private aircraftLoadedListeners = 0;

  aircraftPath(): Promise<string> {
    if (this.closed) return Promise.resolve('');
    const request = this.nextId++;
    return new Promise((resolve) => {
      const finish = (path: string) => {
        clearTimeout(timer);
        this.handle.off('systemState', listener);
        resolve(path);
      };
      const listener = (recv: { requestID: number; dataString: string }) => {
        if (recv.requestID === request) finish(recv.dataString);
      };
      const timer = setTimeout(() => {
        finish('');
      }, AIRCRAFT_PATH_TIMEOUT_MS);
      this.handle.on('systemState', listener);
      this.handle.requestSystemState(request, 'AircraftLoaded');
    });
  }

  /** Client event IDs mapped so far, by simulator event name. */
  private readonly clientEvents = new Map<string, number>();
  private nextClientEvent = FIRST_TRANSMIT_EVENT;

  private clientEvent(name: string): number {
    let clientEvent = this.clientEvents.get(name);
    if (clientEvent === undefined) {
      clientEvent = this.nextClientEvent++;
      this.handle.mapClientEventToSimEvent(clientEvent, name);
      this.clientEvents.set(name, clientEvent);
    }
    return clientEvent;
  }

  transmitEvent(name: string, value: number): void {
    if (this.closed) return;
    this.handle.transmitClientEvent(
      SimConnectConstants.OBJECT_ID_USER,
      this.clientEvent(name),
      unsigned(value),
      GROUP_PRIORITY_HIGHEST,
      EventFlag.EVENT_FLAG_GROUPID_IS_PRIORITY,
    );
  }

  transmitEventEx(name: string, values: readonly number[]): void {
    if (this.closed) return;
    const [d0 = 0, d1 = 0, d2 = 0, d3 = 0, d4 = 0] = values.map(unsigned);
    this.handle.transmitClientEventEx(
      SimConnectConstants.OBJECT_ID_USER,
      this.clientEvent(name),
      GROUP_PRIORITY_HIGHEST,
      EventFlag.EVENT_FLAG_GROUPID_IS_PRIORITY,
      d0,
      d1,
      d2,
      d3,
      d4,
    );
  }

  /** One data definition per written variable name. */
  private readonly writeDefinitions = new Map<string, number>();

  setVariable(variable: SimVarDefinition, value: number): void {
    if (this.closed) return;
    let definition = this.writeDefinitions.get(variable.name);
    if (definition === undefined) {
      definition = this.nextId++;
      this.handle.addToDataDefinition(
        definition,
        variable.name,
        variable.unit,
        SimConnectDataType.FLOAT64,
      );
      this.writeDefinitions.set(variable.name, definition);
    }
    const buffer = new RawBuffer(8);
    buffer.writeFloat64(value);
    this.handle.setDataOnSimObject(definition, SimConnectConstants.OBJECT_ID_USER, {
      buffer,
      arrayCount: 0,
      tagged: false,
    });
  }

  setVariables(
    writes: readonly { readonly variable: SimVarDefinition; readonly value: number }[],
  ): void {
    if (this.closed || writes.length === 0) return;
    const key = writes.map(({ variable }) => variable.name).join('|');
    let definition = this.writeDefinitions.get(key);
    if (definition === undefined) {
      definition = this.nextId++;
      for (const { variable } of writes)
        this.handle.addToDataDefinition(
          definition,
          variable.name,
          variable.unit,
          SimConnectDataType.FLOAT64,
        );
      this.writeDefinitions.set(key, definition);
    }
    const buffer = new RawBuffer(8 * writes.length);
    for (const { value } of writes) buffer.writeFloat64(value);
    this.handle.setDataOnSimObject(definition, SimConnectConstants.OBJECT_ID_USER, {
      buffer,
      arrayCount: 0,
      tagged: false,
    });
  }

  /** Set once the MobiFlight command area is mapped on this connection. */
  private mobiFlightMapped = false;

  setCamera6dof(
    x: number,
    y: number,
    z: number,
    pitch: number,
    bank: number,
    heading: number,
  ): void {
    if (this.closed) return;
    const clamp = (v: number, limit: number) => Math.min(limit, Math.max(-limit, v));
    this.handle.cameraSetRelative6DOF(
      x,
      y,
      z,
      clamp(pitch, 89),
      clamp(bank, 179),
      clamp(heading, 179.99),
    );
  }

  executeCalculatorCode(code: string): void {
    if (this.closed) return;
    if (!this.mobiFlightMapped) {
      this.handle.mapClientDataNameToID(MOBIFLIGHT_COMMAND_AREA, MOBIFLIGHT_COMMAND_CLIENT_DATA);
      this.handle.addToClientDataDefinition(
        MOBIFLIGHT_COMMAND_DEFINITION,
        0,
        MOBIFLIGHT_MESSAGE_SIZE,
      );
      this.mobiFlightMapped = true;
    }
    const message = Buffer.alloc(MOBIFLIGHT_MESSAGE_SIZE);
    // NUL-terminated: at most size − 1 bytes of text.
    message.write(`MF.SimVars.Set.${code}`, 0, MOBIFLIGHT_MESSAGE_SIZE - 1, 'latin1');
    this.handle.setClientData(
      MOBIFLIGHT_COMMAND_CLIENT_DATA,
      MOBIFLIGHT_COMMAND_DEFINITION,
      0,
      0,
      MOBIFLIGHT_MESSAGE_SIZE,
      message,
    );
  }

  onClose(listener: () => void): Unsubscribe {
    this.closeListeners.add(listener);
    return () => {
      this.closeListeners.delete(listener);
    };
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.handle.close();
  }

  private markClosed(): void {
    if (this.closed) return;
    this.closed = true;
    for (const listener of [...this.closeListeners]) listener();
  }
}

interface SimObjectData {
  readonly requestID: number;
  readonly data: {
    readFloat64(): number;
    readInt32(): number;
    readString256(): string;
  };
}

function isSimObjectData(value: unknown): value is SimObjectData {
  return typeof value === 'object' && value !== null && 'requestID' in value && 'data' in value;
}

function readValue(data: SimObjectData['data'], type: SimVarType): SimVarValue {
  switch (type) {
    case 'float64':
      return data.readFloat64();
    case 'int32':
      return data.readInt32();
    case 'string256':
      return data.readString256();
    case 'xyz':
      return [data.readFloat64(), data.readFloat64(), data.readFloat64()];
  }
}
