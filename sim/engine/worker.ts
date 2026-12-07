/// <reference lib="webworker" />
import { EngineRunner } from './runner';
import type { FromEngine, ToEngine } from './protocol';

const scope = self as unknown as DedicatedWorkerGlobalScope;
const runner = new EngineRunner((m: FromEngine) => scope.postMessage(m));
scope.onmessage = (e: MessageEvent<ToEngine>) => runner.handle(e.data);
runner.start();
