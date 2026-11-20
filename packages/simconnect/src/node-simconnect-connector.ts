import nodeSimConnect from 'node-simconnect';
import type { Unsubscribe } from '@remote-cockpit/application';
import type {
  SampleRate,
  SimConnectConnector,
  SimConnectSession,
  SimVarDefinition,
  SimVarType,
  SimVarValue,
} from './session';

// node-simconnect is CommonJS; its named exports are read from the default import.
const {
  open,
  Protocol,
  SimConnectConstants,
  SimConnectDataType,
  SimConnectPeriod,
  DataRequestFlag,
} = nodeSimConnect;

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
      this.handle.addToDataDefinition(id, variable.name, variable.unit, dataType(variable.type));
    }
    const listener = (recv: RecvData) => {
      if (!isSimObjectData(recv) || recv.requestID !== id) return;
      onData(variables.map((variable) => readValue(recv.data, variable.type)));
    };
    this.handle.on('simObjectData', listener);
    if (rate.kind === 'frames') {
      this.handle.requestDataOnSimObject(
        id,
        id,
        SimConnectConstants.OBJECT_ID_USER,
        SimConnectPeriod.SIM_FRAME,
        DataRequestFlag.DATA_REQUEST_FLAG_DEFAULT,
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
  }
}
