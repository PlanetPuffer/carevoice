import { vi } from "vitest";

export class FakeMediaRecorder {
  static isTypeSupported = (type: string) => type === "audio/webm;codecs=opus";
  static last: FakeMediaRecorder | null = null;
  state: RecordingState = "inactive";
  mimeType: string;
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: ((event: Event) => void) | null = null;

  constructor(_stream: MediaStream, options?: { mimeType?: string }) {
    this.mimeType = options?.mimeType ?? "";
    FakeMediaRecorder.last = this;
  }
  /** Data handed over with the stop event; empty when nothing was left to capture. */
  finalChunk = "audio";
  start() {
    this.state = "recording";
  }
  pause() {
    this.state = "paused";
  }
  resume() {
    this.state = "recording";
  }
  stop() {
    if (this.state === "inactive") return;
    this.state = "inactive";
    queueMicrotask(() => this.flush());
  }
  /** The periodic chunk a real recorder hands over while it runs. */
  emit(data = "chunk") {
    this.ondataavailable?.({ data: new Blob([data], { type: this.mimeType }) });
  }
  /** The browser giving up: an error event, then the last data and the stop event. */
  fail() {
    this.state = "inactive";
    this.onerror?.(new Event("error"));
    queueMicrotask(() => this.flush());
  }
  private flush() {
    this.emit(this.finalChunk);
    this.onstop?.();
  }
}

export const stopTrack = vi.fn();
export const track = { stop: stopTrack, onended: null as (() => void) | null };
export const stream = { getTracks: () => [track] } as unknown as MediaStream;

export function stubMicrophone(getUserMedia: () => Promise<MediaStream>) {
  vi.stubGlobal("navigator", { ...navigator, mediaDevices: { getUserMedia: vi.fn(getUserMedia) } });
}
