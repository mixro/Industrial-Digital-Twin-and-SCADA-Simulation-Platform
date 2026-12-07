import { DT, PlantEngine } from './engine';
import type { FromEngine, ToEngine } from './protocol';
import { Historian } from './historian';

/**
 * Drives a PlantEngine in real time: fixed DT steps on a monotonic simulation clock.
 * Wall-clock time only decides how many fixed steps to run; it never enters the physics.
 */
export class EngineRunner {
  readonly engine = new PlantEngine();
  private timer: ReturnType<typeof setInterval> | null = null;
  private last = 0;
  private acc = 0;
  private sincePublish = 0;
  private readonly publishEvery = 0.2; // s wall, 5 Hz
  private readonly post: (m: FromEngine) => void;
  private readonly historian = new Historian();
  private run = 0;

  constructor(post: (m: FromEngine) => void) {
    this.post = post;
  }

  start() {
    this.last = performance.now();
    this.timer = setInterval(() => this.tick(), 50);
    this.publish();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
  }

  private tick() {
    const now = performance.now();
    const wall = Math.min(0.5, (now - this.last) / 1000);
    this.last = now;
    if (!this.engine.paused) {
      this.acc += wall * this.engine.speed;
      let n = 0;
      while (this.acc >= DT && n < 400) {
        this.engine.step(DT);
        this.historian.sample(this.engine.s, (tier, bucket) => this.post({ kind: 'history', run: this.run, tier, bucket }));
        this.acc -= DT;
        n++;
      }
    }
    this.sincePublish += wall;
    if (this.sincePublish >= this.publishEvery) {
      this.sincePublish = 0;
      this.publish();
    }
  }

  publish() {
    this.post({ kind: 'snapshot', snapshot: this.engine.snapshot() });
  }

  handle(msg: ToEngine) {
    if (msg.kind === 'configure') {
      this.engine.loadAlarmLimits(msg.alarmLimits);
    } else if (msg.kind === 'command') {
      this.post({ kind: 'commandResult', result: this.engine.command(msg.command) });
    } else {
      const r = this.engine.control(msg.control, msg.user);
      if (msg.control.kind === 'RESET' && r.accepted) {
        this.acc = 0;
        this.historian.reset();
        this.run += 1;
      }
      this.post({ kind: 'controlResult', requestId: msg.requestId, ...r });
    }
    this.publish();
  }
}
