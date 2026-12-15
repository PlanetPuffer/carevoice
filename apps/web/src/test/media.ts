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
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["audio"], { type: this.mimeType }) });
    queueMicrotask(() => this.onstop?.());
  }
  /** Simulates the browser giving up, e.g. the microphone was unplugged. It fires no stop event. */
  fail() {
    this.state = "inactive";
    this.onerror?.(new Event("error"));
  }
}

export const stopTrack = vi.fn();
export const stream = { getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream;

export function stubMicrophone(getUserMedia: () => Promise<MediaStream>) {
  vi.stubGlobal("navigator", { ...navigator, mediaDevices: { getUserMedia: vi.fn(getUserMedia) } });
}
