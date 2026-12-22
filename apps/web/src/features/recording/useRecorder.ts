import { useCallback, useEffect, useRef, useState } from "react";

export type RecorderState = "idle" | "recording" | "paused" | "stopped";

/** A finished recording. `early` means it ended without the doctor pressing Stop, or the recorder failed. */
export type Take = { blob: Blob; early: boolean };

const FAILED = "Recording stopped because the microphone or browser failed. Upload a file instead, or try again.";
const NOTHING_RECORDED = "Nothing was recorded. Try again, or upload a file instead.";

// The stop event carries the last audio, so a failing recorder gets this long to send it.
const STOP_EVENT_WAIT_MS = 1000;

// The API accepts webm, ogg and mp4 audio; Safari can only record mp4.
const PREFERRED_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];

function pickMimeType() {
  return PREFERRED_TYPES.find((type) => MediaRecorder.isTypeSupported?.(type)) ?? "";
}

function describe(error: unknown) {
  const name = error instanceof DOMException || error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Microphone access is blocked. Allow it in your browser's site settings, or upload a file instead.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "No microphone was found. Connect one, or upload a file instead.";
  }
  if (name === "NotReadableError") {
    return "The microphone is in use by another app.";
  }
  return "Recording could not start. Try again, or upload a file instead.";
}

type Session = {
  stream: MediaStream;
  recorder: MediaRecorder;
  chunks: Blob[];
  audio: AudioContext | null;
  frame: number;
  timer: ReturnType<typeof setInterval>;
  /** Milliseconds recorded before the current segment. */
  banked: number;
  segmentStart: number | null;
  stopRequested: boolean;
  failed: boolean;
  stopEventTimeout: ReturnType<typeof setTimeout> | undefined;
};

function takeOf(s: Session) {
  const type = (s.recorder.mimeType || s.chunks[0]?.type || "audio/webm").split(";")[0];
  return new Blob(s.chunks, { type });
}

function elapsedMs(s: Session) {
  return s.banked + (s.segmentStart === null ? 0 : performance.now() - s.segmentStart);
}

/** Stops the clock at the time recorded so far. */
function freezeClock(s: Session) {
  s.banked = elapsedMs(s);
  s.segmentStart = null;
}

export function useRecorder() {
  const [state, setState] = useState<RecorderState>("idle");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [take, setTake] = useState<Take | null>(null);
  const session = useRef<Session | null>(null);

  const mounted = useRef(true);
  const starting = useRef(false);

  const teardown = useCallback(() => {
    const s = session.current;
    if (!s) return;
    session.current = null;
    clearInterval(s.timer);
    clearTimeout(s.stopEventTimeout);
    cancelAnimationFrame(s.frame);
    s.stream.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    void s.audio?.close().catch(() => {});
    setLevel(0);
  }, []);

  /** Turns what a session captured into the take, however the recording ended. */
  const finish = useCallback(
    (s: Session) => {
      if (session.current !== s) return;
      freezeClock(s);
      teardown();
      const early = s.failed || !s.stopRequested;
      if (s.chunks.length === 0) {
        setError(early ? FAILED : NOTHING_RECORDED);
        setState("idle");
        return;
      }
      setElapsedSec(Math.floor(s.banked / 1000));
      setTake({ blob: takeOf(s), early });
      setState("stopped");
    },
    [teardown],
  );

  /** Stops any live session and throws its audio away. */
  const discard = useCallback(() => {
    const s = session.current;
    if (!s) return;
    s.recorder.ondataavailable = null;
    s.recorder.onstop = null;
    s.recorder.onerror = null;
    if (s.recorder.state !== "inactive") s.recorder.stop();
    teardown();
  }, [teardown]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      discard();
    };
  }, [discard]);

  const start = useCallback(async () => {
    if (session.current || starting.current) return;
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("This browser cannot record audio. Upload a file instead.");
      return;
    }

    starting.current = true;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch (e) {
      setError(describe(e));
      return;
    } finally {
      starting.current = false;
    }

    // The permission prompt can outlive the page.
    if (!mounted.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    let recorder: MediaRecorder;
    try {
      const mimeType = pickMimeType();
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    } catch (e) {
      stream.getTracks().forEach((track) => track.stop());
      setError(describe(e));
      return;
    }

    const s: Session = {
      stream,
      recorder,
      chunks: [],
      audio: null,
      frame: 0,
      timer: setInterval(() => setElapsedSec(Math.floor(elapsedMs(s) / 1000)), 250),
      banked: 0,
      segmentStart: performance.now(),
      stopRequested: false,
      failed: false,
      stopEventTimeout: undefined,
    };
    session.current = s;
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) s.chunks.push(event.data);
    };
    recorder.onstop = () => finish(s);
    recorder.onerror = () => {
      s.failed = true;
      freezeClock(s);
      s.stopEventTimeout = setTimeout(() => finish(s), STOP_EVENT_WAIT_MS);
    };
    // Unplugged or permission withdrawn. Some browsers keep recording silence, so stop it here.
    stream.getTracks().forEach((track) => {
      track.onended = () => {
        freezeClock(s);
        if (recorder.state !== "inactive") recorder.stop();
      };
    });

    // The level meter is a nicety; recording works without Web Audio.
    try {
      const audio = new AudioContext();
      const analyser = audio.createAnalyser();
      analyser.fftSize = 512;
      audio.createMediaStreamSource(stream).connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      const tick = () => {
        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (const sample of samples) sum += ((sample - 128) / 128) ** 2;
        setLevel(Math.min(1, Math.sqrt(sum / samples.length) * 4));
        s.frame = requestAnimationFrame(tick);
      };
      s.audio = audio;
      s.frame = requestAnimationFrame(tick);
    } catch {
      s.audio = null;
    }

    recorder.start(1000);
    setElapsedSec(0);
    setState("recording");
  }, [finish]);

  const pause = useCallback(() => {
    const s = session.current;
    if (!s || s.recorder.state !== "recording") return;
    s.recorder.pause();
    freezeClock(s);
    setElapsedSec(Math.floor(s.banked / 1000));
    setLevel(0);
    setState("paused");
  }, []);

  const resume = useCallback(() => {
    const s = session.current;
    if (!s || s.recorder.state !== "paused") return;
    s.recorder.resume();
    s.segmentStart = performance.now();
    setState("recording");
  }, []);

  const stop = useCallback(() => {
    const s = session.current;
    if (!s) return;
    s.stopRequested = true;
    freezeClock(s);
    // Already inactive when it ended by itself and the stop event is still on its way.
    if (s.recorder.state !== "inactive") s.recorder.stop();
  }, []);

  const reset = useCallback(() => {
    discard();
    setTake(null);
    setElapsedSec(0);
    setError(null);
    setState("idle");
  }, [discard]);

  return { state, take, start, pause, resume, stop, reset, elapsedSec, level, error };
}
