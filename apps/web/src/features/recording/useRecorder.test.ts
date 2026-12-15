import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeMediaRecorder, stopTrack, stream, stubMicrophone } from "@/test/media";
import { useRecorder } from "./useRecorder";

beforeEach(() => {
  vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
});

afterEach(() => {
  vi.unstubAllGlobals();
  stopTrack.mockClear();
});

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

    let blob: Blob | undefined;
    await act(async () => {
      blob = await result.current.stop();
    });
    expect(result.current.state).toBe("stopped");
    expect(blob?.type).toBe("audio/webm");
    expect(blob?.size).toBeGreaterThan(0);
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
});
