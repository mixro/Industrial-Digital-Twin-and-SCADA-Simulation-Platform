import type { Command, CommandResult, PlantSnapshot, UserContext } from '@/types/contracts';
import type { FromEngine, ToEngine } from '@sim/engine/protocol';
import { EngineRunner } from '@sim/engine/runner';
import type { ControlResult, HistoryListener, PlantDataSource, SimControl } from './PlantDataSource';

interface Port {
  send(m: ToEngine): void;
  close(): void;
}

/** Runs the simulation engine in a Web Worker (or in-process when workers are unavailable, e.g. tests). */
export class SimulationSource implements PlantDataSource {
  readonly kind = 'SIMULATION' as const;
  private port: Port | null = null;
  private onSnapshot: (s: PlantSnapshot) => void = () => {};
  private onHistory: HistoryListener = () => {};
  private pendingCommands = new Map<string, (r: CommandResult) => void>();
  private pendingControls = new Map<string, (r: ControlResult) => void>();
  private seq = 0;
  private readonly useWorker: boolean;

  constructor(opts: { useWorker?: boolean } = {}) {
    this.useWorker = opts.useWorker ?? typeof Worker !== 'undefined';
  }

  connect(onSnapshot: (s: PlantSnapshot) => void, onHistory?: HistoryListener) {
    this.onSnapshot = onSnapshot;
    if (onHistory) this.onHistory = onHistory;
    const receive = (m: FromEngine) => this.receive(m);
    if (this.useWorker) {
      const worker = new Worker(new URL('../../../sim/engine/worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<FromEngine>) => receive(e.data);
      this.port = { send: (m) => worker.postMessage(m), close: () => worker.terminate() };
    } else {
      const runner = new EngineRunner(receive);
      runner.start();
      this.port = { send: (m) => queueMicrotask(() => runner.handle(m)), close: () => runner.stop() };
    }
  }

  private receive(m: FromEngine) {
    if (m.kind === 'snapshot') this.onSnapshot(m.snapshot);
    else if (m.kind === 'history') this.onHistory(m.run, m.tier, m.bucket);
    else if (m.kind === 'commandResult') {
      this.pendingCommands.get(m.result.commandId)?.(m.result);
      this.pendingCommands.delete(m.result.commandId);
    } else {
      this.pendingControls.get(m.requestId)?.({ accepted: m.accepted, reason: m.reason });
      this.pendingControls.delete(m.requestId);
    }
  }

  sendCommand(command: Command): Promise<CommandResult> {
    return new Promise((resolve) => {
      if (!this.port) return resolve({ commandId: command.id, accepted: false, reason: 'not connected', simTime: 0 });
      this.pendingCommands.set(command.id, resolve);
      this.port.send({ kind: 'command', command });
      setTimeout(() => {
        if (this.pendingCommands.delete(command.id)) resolve({ commandId: command.id, accepted: false, reason: 'command timed out', simTime: 0 });
      }, 3000);
    });
  }

  control(control: SimControl, user: UserContext): Promise<ControlResult> {
    return new Promise((resolve) => {
      if (!this.port) return resolve({ accepted: false, reason: 'not connected' });
      const requestId = `ctl-${++this.seq}`;
      this.pendingControls.set(requestId, resolve);
      this.port.send({ kind: 'control', requestId, control, user });
    });
  }

  configure(cfg: { alarmLimits: Record<string, number> }) {
    this.port?.send({ kind: 'configure', alarmLimits: cfg.alarmLimits });
  }

  disconnect() {
    this.port?.close();
    this.port = null;
  }
}
