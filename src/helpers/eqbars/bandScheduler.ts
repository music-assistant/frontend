/**
 * Buffers timestamped spectrum-band frames and releases the one matching a
 * given server-clock instant. Same contract as the waveform FrameScheduler:
 * band frames arrive stamped with future play-at times, and the render loop
 * asks "which frame belongs to now" every animation tick.
 */

export interface ScheduledBands {
  timestampUs: number;
  levels: number[];
}

export class BandScheduler {
  private frames: ScheduledBands[] = [];

  // Band frames arrive roughly every FFT hop (~21 fps at 44.1 kHz) with a
  // lead of up to the audio pipeline's buffered production; the buffer must
  // hold that lead or near-playhead frames get evicted and the bars starve.
  constructor(private readonly capacity = 4096) {}

  get size(): number {
    return this.frames.length;
  }

  get newestTimestampUs(): number | null {
    return this.frames.length
      ? this.frames[this.frames.length - 1].timestampUs
      : null;
  }

  /**
   * Add a frame. Frames are expected in roughly ascending timestamp order;
   * out-of-order arrivals are inserted at the right position. Oldest frames
   * are dropped when the buffer exceeds capacity.
   */
  push(frame: ScheduledBands): void {
    const last = this.frames[this.frames.length - 1];
    if (last && frame.timestampUs < last.timestampUs) {
      const index = this.frames.findIndex(
        (f) => f.timestampUs > frame.timestampUs,
      );
      this.frames.splice(index === -1 ? this.frames.length : index, 0, frame);
    } else {
      this.frames.push(frame);
    }
    if (this.frames.length > this.capacity) {
      this.frames.splice(0, this.frames.length - this.capacity);
    }
  }

  /**
   * Return the newest frame at or before `serverNowUs` and drop everything
   * up to and including it, so a repeated call returns null until a newer
   * frame arrives. Returns null when no frame is due yet; callers use that
   * to tell a stalled stream apart from an unchanged one.
   */
  pickAt(serverNowUs: number): ScheduledBands | null {
    let picked: ScheduledBands | null = null;
    let index = 0;
    while (
      index < this.frames.length &&
      this.frames[index].timestampUs <= serverNowUs
    ) {
      picked = this.frames[index];
      index += 1;
    }
    if (index > 0) this.frames.splice(0, index);
    return picked;
  }

  clear(): void {
    this.frames = [];
  }
}
