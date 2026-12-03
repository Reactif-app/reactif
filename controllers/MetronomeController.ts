import { sessionStore } from "@/store/sessionStore";
import { soundController, SoundController } from "./SoundController";

export class MetronomeController {
  private bpm = 100;
  private muted = true;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private runId = 0;
  private initialized = false;
  private listeners = new Set<() => void>();
  private soundController!: SoundController;
  constructor(SoundController: SoundController) {
    this.soundController = SoundController;

    // Stop metronome when session ends
    sessionStore.subscribe(() => {
      const current = sessionStore.getSession();
      if (current?.endTime) {
        this.setMuted(true);
        this.stop();
      }
    });
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private nomMs () {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
  }

  private notify() {
    this.listeners.forEach((l) => l());
  }

  private async initIfNeeded() {
    await this.soundController.init();
  }

  private stopTimer() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private startTimer(expectedRunId: number) {
    this.stopTimer();
    const interval = Math.round((60 / Math.max(1, this.bpm)) * 1000);
    let nextTickAt = this.nomMs();

    const loop = () => {
      if (expectedRunId !== this.runId || this.muted) return;

      void this.soundController.playTick();

      const now = this.nomMs();
      nextTickAt += interval;

      if (now - nextTickAt > interval * 0.5){
        nextTickAt = now + interval;
      }

      const delay = Math.max(0, Math.round(nextTickAt - now));
      this.timer = setTimeout(loop, delay);
    }
    loop();
  }

  async start() {
    if (this.muted) return;
    const myRunId = ++this.runId;
    await this.soundController.init();
    if (myRunId !== this.runId || this.muted) return;

    this.startTimer(myRunId);
    this.notify();
  }


  stop() {
    this.runId += 1;
    this.stopTimer();
    this.notify();
  }

  async setBpm(bpm: number) {
    if (this.bpm === bpm) return;
    this.bpm = bpm;

    if (!this.muted && this.timer) {
      const myRunId = ++this.runId;
      await this.soundController.init();
      if (myRunId !== this.runId || this.muted) return;
      this.startTimer(myRunId);
    }
    this.notify();
  }


  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.stop();
    } else {
      void this.start();
    }
    this.notify();
  }


  getBpm() {
    return this.bpm;
  }

  isMuted() {
    return this.muted;
  }

  async dispose() {
    this.stop();
    await this.soundController.dispose();
    this.initialized = false;
  }
}

export const metronomeController = new MetronomeController(soundController);
