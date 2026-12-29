/**
 * Writes one after the other, in the order they were made. A write that fails stays first in line
 * and is tried again before anything else, so nothing overtakes it and nothing is forgotten. Every
 * write names its own id, so doing it twice changes nothing.
 */
export class WriteQueue {
  private waiting: (() => Promise<unknown>)[] = [];
  private busy = false;
  private round: Promise<boolean> = Promise.resolve(true);

  /** `onChange` hears whether something could not be stored, or that everything is stored again */
  constructor(private readonly onChange: (failed: boolean) => void) {}

  add(write: () => Promise<unknown>): Promise<boolean> {
    this.waiting.push(write);
    return this.flush();
  }

  /** True once everything is stored */
  flush(): Promise<boolean> {
    if (!this.busy) this.round = this.run();
    return this.round;
  }

  private async run(): Promise<boolean> {
    this.busy = true; // the first write starts in the very moment of the tap
    let stored = true;
    while (stored && this.waiting.length > 0) {
      try {
        await this.waiting[0]();
        this.waiting.shift();
      } catch {
        stored = false;
      }
    }
    this.busy = false;
    this.onChange(!stored);
    return stored;
  }
}
