import type { Command, CommandResult, PlantSnapshot, UserContext } from '../../src/types/contracts';
import type { SimControl } from './engine';
import type { HistBucket, HistTier } from './historian';

/** Messages between the UI thread and the simulation worker. */
export type ToEngine =
  | { kind: 'command'; command: Command }
  | { kind: 'control'; requestId: string; control: SimControl; user: UserContext }
  /** Saved plant configuration applied when the app connects (not an operator action). */
  | { kind: 'configure'; alarmLimits: Record<string, number> };

export type FromEngine =
  | { kind: 'snapshot'; snapshot: PlantSnapshot }
  | { kind: 'commandResult'; result: CommandResult }
  | { kind: 'controlResult'; requestId: string; accepted: boolean; reason?: string }
  /** A completed historian bucket. `run` increases every time the simulation is reset. */
  | { kind: 'history'; run: number; tier: HistTier; bucket: HistBucket };
