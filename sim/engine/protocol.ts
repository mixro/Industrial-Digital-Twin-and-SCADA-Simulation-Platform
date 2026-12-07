import type { Command, CommandResult, PlantSnapshot, UserContext } from '../../src/types/contracts';
import type { SimControl } from './engine';

/** Messages between the UI thread and the simulation worker. */
export type ToEngine =
  | { kind: 'command'; command: Command }
  | { kind: 'control'; requestId: string; control: SimControl; user: UserContext };

export type FromEngine =
  | { kind: 'snapshot'; snapshot: PlantSnapshot }
  | { kind: 'commandResult'; result: CommandResult }
  | { kind: 'controlResult'; requestId: string; accepted: boolean; reason?: string };
