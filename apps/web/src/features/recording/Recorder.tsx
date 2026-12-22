import { Mic, Pause, Play, Square, Trash2, UploadCloud } from "lucide-react";
import { useEffect, useState } from "react";
import { useBlocker } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiError } from "@/lib/api";
import { clock } from "@/lib/format";
import { capabilities } from "@/lib/runtime";
import { cn } from "@/lib/utils";
import { extensionFor } from "./audioFiles";
import { UploadProgress } from "./UploadProgress";
import { useRecorder } from "./useRecorder";
import { useUploadRecording } from "./useUploadRecording";

const BARS = 40;

export function Recorder({ encounterId }: { encounterId: number }) {
  const recorder = useRecorder();
  const upload = useUploadRecording(encounterId);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [noMicrophone, setNoMicrophone] = useState(false);
  const [levels, setLevels] = useState<number[]>(() => Array(BARS).fill(0));
  const { state, take, level, elapsedSec } = recorder;
  const live = state === "recording" || state === "paused";

  useEffect(() => {
    if (state === "recording") setLevels((previous) => [...previous.slice(1), level]);
  }, [level, state]);

  // Audio that has not been uploaded is lost when the page goes away.
  const unsaved = live || take !== null;
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => unsaved && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  function leave() {
    discard();
    blocker.proceed?.();
  }

  async function start() {
    if (!capabilities.transcription) {
      setNoMicrophone(true);
      return;
    }
    upload.reset();
    setLevels(Array(BARS).fill(0));
    await recorder.start();
  }

  function discard() {
    setConfirmDiscard(false);
    upload.reset();
    recorder.reset();
  }

  function send() {
    if (!take) return;
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    upload.mutate(
      { file: take.blob, filename: `visit-${stamp}.${extensionFor(take.blob.type)}` },
      { onSuccess: discard },
    );
  }

  const announcement =
    state === "recording" ? "Recording" : state === "paused" ? "Recording paused" : take ? `Recording stopped at ${clock(elapsedSec)}` : "";

  return (
    <div>
      <Dialog open={blocker.state === "blocked"} onOpenChange={(open) => !open && blocker.reset?.()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Discard this recording?</DialogTitle>
            <DialogDescription>
              {upload.isPending
                ? "It is still uploading. Leaving now may lose it."
                : "It has not been saved. Leaving this page throws it away."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => blocker.reset?.()} autoFocus>
              Keep it
            </Button>
            <Button variant="destructive" onClick={leave}>
              Discard and leave
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      {!live && !take && (
        <div className="flex flex-col items-center px-5 pb-6 pt-7 text-center">
          <button
            type="button"
            onClick={start}
            className="group relative grid size-20 place-items-center rounded-full bg-primary text-white shadow-pop transition-colors hover:bg-primary-hover"
          >
            <span aria-hidden="true" className="absolute inset-0 rounded-full ring-8 ring-primary/10 transition-all group-hover:ring-[10px]" />
            <Mic aria-hidden="true" className="size-8" />
            <span className="sr-only">Start recording</span>
          </button>
          <p className="mt-4 text-sm font-medium text-ink">Start recording</p>
          <p className="mt-1 max-w-[16rem] text-[13px] text-muted">Ask for the patient&rsquo;s consent first. Audio stays with this visit.</p>
          {noMicrophone && (
            <p role="status" className="mt-4 rounded-md bg-primary-soft px-3 py-2.5 text-left text-sm text-ink">
              This preview runs on sample visits, so it does not record. The full app records the visit and transcribes
              it.
            </p>
          )}
          {recorder.error && (
            <p role="alert" className="mt-4 rounded-md bg-warn-soft px-3 py-2.5 text-left text-sm text-warn-ink">
              {recorder.error}
            </p>
          )}
        </div>
      )}

      {live && (
        <div className="px-5 pb-5 pt-6">
          <div className="flex items-center justify-between">
            <span
              className={cn(
                "inline-flex items-center gap-2 text-[13px] font-medium",
                state === "recording" ? "text-warn-ink" : "text-muted",
              )}
            >
              <span
                aria-hidden="true"
                className={cn("size-2 rounded-full", state === "recording" ? "animate-pulse bg-warn" : "bg-muted")}
              />
              {state === "recording" ? "Recording" : "Paused"}
            </span>
            <span className="tabular text-[28px] font-semibold leading-none tracking-tight text-ink" aria-label={`Elapsed ${clock(elapsedSec)}`}>
              {clock(elapsedSec)}
            </span>
          </div>

          <div aria-hidden="true" className="mt-5 flex h-12 items-center gap-[3px] rounded-md bg-ink px-3">
            {levels.map((value, i) => (
              <span
                key={i}
                className={cn("flex-1 rounded-full transition-[height] duration-75", state === "paused" ? "bg-white/25" : "bg-accent")}
                style={{ height: `${Math.max(8, value * 100)}%` }}
              />
            ))}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2">
            {state === "recording" ? (
              <Button variant="secondary" onClick={recorder.pause}>
                <Pause aria-hidden="true" />
                Pause
              </Button>
            ) : (
              <Button variant="secondary" onClick={recorder.resume}>
                <Play aria-hidden="true" />
                Resume
              </Button>
            )}
            <Button onClick={recorder.stop}>
              <Square aria-hidden="true" className="fill-current" />
              Stop
            </Button>
          </div>
        </div>
      )}

      {!live && take && (
        <div className="px-5 pb-5 pt-6">
          <div className="flex items-baseline justify-between">
            <p className="text-sm font-medium text-ink">Recording ready</p>
            <p className="tabular text-sm text-muted">{clock(elapsedSec)}</p>
          </div>

          {take.early && (
            <p role="alert" className="mt-3 rounded-md bg-warn-soft px-3 py-2.5 text-sm text-warn-ink">
              The recording stopped early, because the microphone or browser failed. The {clock(elapsedSec)} recorded
              before that is kept.
            </p>
          )}

          {upload.isPending ? (
            <UploadProgress progress={upload.progress} className="mt-4" />
          ) : confirmDiscard ? (
            <div className="mt-4 rounded-md border border-warn/30 bg-warn-soft px-3 py-3">
              <p className="text-sm text-warn-ink">Discard this recording? It has not been saved.</p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="destructive" onClick={discard}>
                  Discard
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setConfirmDiscard(false)} autoFocus>
                  Keep it
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-4 grid gap-2">
              <Button onClick={send}>
                <UploadCloud aria-hidden="true" />
                {upload.isError ? "Try again" : "Upload & transcribe"}
              </Button>
              <Button variant="ghost" onClick={() => setConfirmDiscard(true)}>
                <Trash2 aria-hidden="true" />
                Discard
              </Button>
            </div>
          )}

          {upload.isError && (
            <p role="alert" className="mt-3 rounded-md bg-warn-soft px-3 py-2.5 text-sm text-warn-ink">
              {upload.error instanceof ApiError && upload.error.detail ? upload.error.detail : "The upload failed. Try again."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
