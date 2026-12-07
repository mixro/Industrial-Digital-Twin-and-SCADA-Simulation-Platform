import type { Command, CommandResult, DataSourceKind, PlantSnapshot, UserContext } from '@/types/contracts';
import type { SimControl } from '@sim/engine/engine';
import type { HistBucket, HistTier } from '@sim/engine/historian';

export type HistoryListener = (run: number, tier: HistTier, bucket: HistBucket) => void;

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
  /** onHistory receives completed historian buckets (min/avg/max per tag) when the source has a historian. */
  connect(onSnapshot: (s: PlantSnapshot) => void, onHistory?: HistoryListener): void;
  sendCommand(cmd: Command): Promise<CommandResult>;
  control(c: SimControl, user: UserContext): Promise<ControlResult>;
  /** Apply saved plant configuration (alarm limits) when the app connects. */
  configure(cfg: { alarmLimits: Record<string, number> }): void;
  disconnect(): void;
}
