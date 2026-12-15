import { Loader2, Pause, Play } from "lucide-react";
import { clock } from "@/lib/format";
import type { RecordingAudio } from "./useRecordingAudio";

export function AudioPlayer({ audio, label }: { audio: RecordingAudio; label: string }) {
  const { playing, loading, time, duration, error } = audio;
  const max = Math.max(duration, time, 1);

  return (
    <div className="flex min-w-0 items-center gap-3">
      <audio {...audio.audioProps} />
      <button
        type="button"
        onClick={() => (playing ? audio.pause() : audio.playFrom())}
        className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-white transition-colors hover:bg-primary-hover"
      >
        {loading ? (
          <Loader2 aria-hidden="true" className="size-4 animate-spin" />
        ) : playing ? (
          <Pause aria-hidden="true" className="size-4 fill-current" />
        ) : (
          <Play aria-hidden="true" className="ml-0.5 size-4 fill-current" />
        )}
        <span className="sr-only">
          {playing ? "Pause" : "Play"} {label}
        </span>
      </button>
      <span className="tabular w-11 shrink-0 text-right text-[13px] text-ink">{clock(time)}</span>
      <input
        type="range"
        min={0}
        max={max}
        step={0.1}
        value={Math.min(time, max)}
        onChange={(e) => audio.seek(Number(e.target.value))}
        aria-label={`Seek ${label}`}
        aria-valuetext={`${clock(time)} of ${clock(duration)}`}
        className="h-1.5 min-w-0 flex-1 cursor-pointer accent-primary"
      />
      <span className="tabular w-11 shrink-0 text-[13px] text-muted">{clock(duration)}</span>
      {error && (
        <span role="alert" className="text-[12px] text-warn-ink">
          Audio unavailable
        </span>
      )}
    </div>
  );
}
