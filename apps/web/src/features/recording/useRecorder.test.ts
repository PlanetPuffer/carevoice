import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeMediaRecorder, stopTrack, stream, stubMicrophone, track } from "@/test/media";
import { useRecorder } from "./useRecorder";

beforeEach(() => {
  vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  stopTrack.mockClear();
});

async function startRecording() {
  stubMicrophone(() => Promise.resolve(stream));
  const hook = renderHook(() => useRecorder());
  await act(() => hook.result.current.start());
  return { ...hook, recorder: FakeMediaRecorder.last! };
}

describe("useRecorder", () => {
  it("moves through recording, paused and stopped, and returns the audio", async () => {
    stubMicrophone(() => Promise.resolve(stream));
    const { result } = renderHook(() => useRecorder());
    expect(result.current.state).toBe("idle");

    await act(() => result.current.start());
    expect(result.current.state).toBe("recording");
    expect(FakeMediaRecorder.last?.mimeType).toBe("audio/webm;codecs=opus");

    act(() => result.current.pause());
    expect(result.current.state).toBe("paused");
    act(() => result.current.resume());
    expect(result.current.state).toBe("recording");

    await act(async () => result.current.stop());
    expect(result.current.state).toBe("stopped");
    expect(result.current.take?.early).toBe(false);
    expect(result.current.take?.blob.type).toBe("audio/webm");
    expect(result.current.take?.blob.size).toBeGreaterThan(0);
    expect(stopTrack).toHaveBeenCalled();

    act(() => result.current.reset());
    expect(result.current.state).toBe("idle");
  });

  it("explains a denied microphone and stays idle", async () => {
    stubMicrophone(() => Promise.reject(new DOMException("Permission denied", "NotAllowedError")));
    const { result } = renderHook(() => useRecorder());

    await act(() => result.current.start());

    expect(result.current.state).toBe("idle");
    expect(result.current.error).toMatch(/Microphone access is blocked/);
  });

  it("says so when the browser cannot record", async () => {
    vi.stubGlobal("MediaRecorder", undefined);
    stubMicrophone(() => Promise.resolve(stream));
    const { result } = renderHook(() => useRecorder());

    await act(() => result.current.start());

    expect(result.current.error).toMatch(/cannot record audio/);
  });

  it("releases the microphone when unmounted mid-recording", async () => {
    stubMicrophone(() => Promise.resolve(stream));
    const { result, unmount } = renderHook(() => useRecorder());
    await act(() => result.current.start());

    unmount();

    expect(stopTrack).toHaveBeenCalled();
    expect(FakeMediaRecorder.last?.state).toBe("inactive");
  });

  it("releases the microphone when unmounted while the permission prompt is open", async () => {
    let grant: (stream: MediaStream) => void = () => {};
    stubMicrophone(() => new Promise((resolve) => (grant = resolve)));
    FakeMediaRecorder.last = null;
    const { result, unmount } = renderHook(() => useRecorder());

    let starting: Promise<void> = Promise.resolve();
    act(() => {
      starting = result.current.start();
    });
    unmount();
    await act(async () => {
      grant(stream);
      await starting;
    });

    expect(stopTrack).toHaveBeenCalled();
    expect(FakeMediaRecorder.last).toBeNull();
  });

  it("asks for the microphone once when start is pressed twice", async () => {
    let grant: (stream: MediaStream) => void = () => {};
    stubMicrophone(() => new Promise((resolve) => (grant = resolve)));
    const { result } = renderHook(() => useRecorder());

    let first: Promise<void> = Promise.resolve();
    let second: Promise<void> = Promise.resolve();
    act(() => {
      first = result.current.start();
      second = result.current.start();
    });
    await act(async () => {
      grant(stream);
      await Promise.all([first, second]);
    });

    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
    expect(result.current.state).toBe("recording");
    expect(stopTrack).not.toHaveBeenCalled();
  });

  const bothChunks = "chunk".length + "audio".length;

  it.each(["recording", "paused"])("keeps the audio when the recorder fails while %s", async (when) => {
    const { result, recorder } = await startRecording();
    act(() => recorder.emit());
    if (when === "paused") act(() => result.current.pause());

    await act(async () => recorder.fail());

    expect(result.current.state).toBe("stopped");
    expect(result.current.take?.early).toBe(true);
    expect(result.current.take?.blob.size).toBe(bothChunks);
    expect(result.current.error).toBeNull();
    expect(stopTrack).toHaveBeenCalled();
  });

  it("keeps the audio when the recorder fails while stopping", async () => {
    const { result, recorder } = await startRecording();
    act(() => recorder.emit());

    await act(async () => {
      result.current.stop();
      recorder.onerror?.(new Event("error"));
    });

    expect(result.current.take?.early).toBe(true);
    expect(result.current.take?.blob.size).toBe(bothChunks);
  });

  it("keeps the last data when the recorder fails before the first chunk", async () => {
    const { result, recorder } = await startRecording();

    await act(async () => recorder.fail());

    expect(result.current.take?.blob.size).toBe("audio".length);
  });

  it("says so and stays idle when a failure leaves nothing captured", async () => {
    const { result, recorder } = await startRecording();
    recorder.finalChunk = "";

    await act(async () => recorder.fail());

    expect(result.current.state).toBe("idle");
    expect(result.current.take).toBeNull();
    expect(result.current.error).toMatch(/Recording stopped because/);
    expect(stopTrack).toHaveBeenCalled();
  });

  it("keeps the audio when a failing recorder never sends its stop event", async () => {
    const { result, recorder } = await startRecording();
    act(() => recorder.emit());
    vi.useFakeTimers();

    act(() => recorder.onerror?.(new Event("error")));
    act(() => vi.runOnlyPendingTimers());

    expect(result.current.take?.early).toBe(true);
    expect(result.current.take?.blob.size).toBe("chunk".length);
  });

  // Chromium leaves the recorder running on silence when its track ends; other browsers stop it.
  it.each(["leaves the recorder running", "stops the recorder"])(
    "keeps the audio when the microphone goes away and the browser %s",
    async (browser) => {
      const { result, recorder } = await startRecording();
      act(() => recorder.emit());

      await act(async () => {
        if (browser === "stops the recorder") recorder.stop();
        track.onended?.();
      });

      expect(result.current.state).toBe("stopped");
      expect(result.current.take?.early).toBe(true);
      expect(result.current.take?.blob.size).toBe(bothChunks);
    },
  );

  it.each([
    ["fails", (recorder: FakeMediaRecorder) => recorder.fail()],
    ["loses its microphone", () => track.onended?.()],
  ])("times a recording that %s up to that moment, not to its stop event", async (_, interrupt) => {
    let now = 0;
    const clock = vi.spyOn(performance, "now").mockImplementation(() => now);
    const { result, recorder } = await startRecording();

    await act(async () => {
      now = 5_000;
      interrupt(recorder);
      now = 9_000;
    });

    expect(result.current.elapsedSec).toBe(5);
    clock.mockRestore();
  });

  it("says nothing was recorded when Stop captures nothing", async () => {
    const { result, recorder } = await startRecording();
    recorder.finalChunk = "";

    await act(async () => result.current.stop());

    expect(result.current.state).toBe("idle");
    expect(result.current.error).toMatch(/^Nothing was recorded/);
  });

  it("drops a failing recording when the page goes away", async () => {
    const { result, recorder, unmount } = await startRecording();
    vi.useFakeTimers();
    act(() => recorder.onerror?.(new Event("error")));

    unmount();
    expect(vi.getTimerCount()).toBe(0);

    expect(recorder.onstop).toBeNull();
    expect(recorder.ondataavailable).toBeNull();
    expect(track.onended).toBeNull();
    expect(result.current.take).toBeNull();
  });

  it("discards a live recording on reset", async () => {
    stubMicrophone(() => Promise.resolve(stream));
    const { result } = renderHook(() => useRecorder());
    await act(() => result.current.start());

    act(() => result.current.reset());

    expect(result.current.state).toBe("idle");
    expect(stopTrack).toHaveBeenCalled();
    expect(FakeMediaRecorder.last?.state).toBe("inactive");
  });
});
