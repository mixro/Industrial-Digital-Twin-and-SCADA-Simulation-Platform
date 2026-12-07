import type { Command, CommandResult, DataSourceKind, PlantSnapshot, UserContext } from '@/types/contracts';
import type { SimControl } from '@sim/engine/engine';

export type { SimControl };

export interface ControlResult {
  accepted: boolean;
  reason?: string;
}

/**
 * The only seam between the UI and the plant. Today: SimulationSource (Web Worker).
 * Later: a WebSocket source talking to a FastAPI backend implements the same interface.
 */
export interface PlantDataSource {
  readonly kind: DataSourceKind;
  connect(onSnapshot: (s: PlantSnapshot) => void): void;
  sendCommand(cmd: Command): Promise<CommandResult>;
  control(c: SimControl, user: UserContext): Promise<ControlResult>;
  disconnect(): void;
}
