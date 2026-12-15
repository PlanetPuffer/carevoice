import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, Play } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { updateEncounter } from "@/features/encounters/useEncounter";
import { AudioPlayer } from "@/features/recording/AudioPlayer";
import { useRecordingAudio } from "@/features/recording/useRecordingAudio";
import { api, ApiError } from "@/lib/api";
import { clock, speakerLabel } from "@/lib/format";
import type { EvidenceRef, Transcript, Utterance } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Highlight } from "./Highlight";
import { sameUtterance, utteranceAnchor } from "./utteranceAnchor";

type TranscriptViewProps = {
  transcript: Transcript;
  /** Names the recording, e.g. "Recording 1". */
  title: string;
  subtitle?: string;
  durationSec?: number | null;
  /** Marks this term in every line. */
  searchTerm?: string;
  /** Lines to emphasise, such as the evidence for a report field or a linked line. */
  highlighted?: EvidenceRef[];
  /** The line currently selected among the highlighted ones. */
  current?: EvidenceRef | null;
  /** Called when a line is clicked (it also plays from there), e.g. to show what cites it. */
  onSelect?: (ref: EvidenceRef) => void;
  /** Hides speaker swapping, e.g. once a signed report cites this transcript. */
  readOnly?: boolean;
};

export function TranscriptView({
  transcript,
  title,
  subtitle,
  durationSec = null,
  searchTerm = "",
  highlighted = [],
  current = null,
  onSelect,
  readOnly = false,
}: TranscriptViewProps) {
  const queryClient = useQueryClient();
  const hintId = useId();
  const list = useRef<HTMLOListElement>(null);
  const [focusIndex, setFocusIndex] = useState(0);
  const audio = useRecordingAudio(transcript.recordingId, durationSec);

  const swap = useMutation({
    mutationFn: () => api<Transcript>(`/transcripts/${transcript.id}/swap-speakers`, { method: "POST" }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ["transcript-search"] });
      return updateEncounter(queryClient, updated.encounterId, (encounter) => ({
        ...encounter,
        transcripts: encounter.transcripts.map((t) => (t.id === updated.id ? updated : t)),
      }));
    },
    onError: (error) => {
      // A report was signed elsewhere; the refetched visit hides the control and the reason stays below.
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: ["encounter", transcript.encounterId] });
      }
    },
  });

  const listening = audio.playing || audio.time > 0;
  const activeIndex = listening
    ? transcript.utterances.findIndex((u) => audio.time >= u.start && audio.time < u.end)
    : -1;

  function onKeyDown(event: KeyboardEvent<HTMLOListElement>) {
    const lines = list.current?.querySelectorAll<HTMLButtonElement>("button[data-utterance]");
    if (!lines?.length) return;
    const last = lines.length - 1;
    const next =
      event.key === "ArrowDown" ? Math.min(focusIndex + 1, last)
      : event.key === "ArrowUp" ? Math.max(focusIndex - 1, 0)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    if (next === null) return;
    event.preventDefault();
    lines[next].focus();
  }

  return (
    <section aria-label={title} className="border-t first:border-t-0">
      <div className="sticky top-0 z-10 border-b bg-card/95 px-5 py-3 backdrop-blur supports-[backdrop-filter]:bg-card/85">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p className="text-sm font-medium text-ink">
            {title}
            {subtitle && <span className="tabular font-normal text-muted"> · {subtitle}</span>}
          </p>
          {!readOnly && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => swap.mutate()}
              disabled={swap.isPending}
              title="Use this when the doctor and patient labels are the wrong way round"
            >
              <ArrowLeftRight aria-hidden="true" />
              Swap speakers
            </Button>
          )}
        </div>
        <div className="mt-2">
          <AudioPlayer audio={audio} label={title} />
        </div>
        {swap.isError && (
          <p role="alert" className="mt-2 text-[13px] text-warn-ink">
            {swap.error instanceof ApiError && swap.error.detail ? swap.error.detail : "Could not swap the speakers."}
          </p>
        )}
      </div>

      <p id={hintId} className="sr-only">
        Use the up and down arrow keys to move between lines, and Enter to play the recording from a line.
      </p>
      <ol
        ref={list}
        aria-label={`${title} transcript`}
        aria-describedby={hintId}
        onKeyDown={onKeyDown}
        className="space-y-3 px-5 py-5"
      >
        {transcript.utterances.map((utterance, i) => {
          const ref = { transcriptId: transcript.id, utteranceIndex: utterance.index };
          return (
            <UtteranceLine
              key={utterance.index}
              id={utteranceAnchor(ref)}
              utterance={utterance}
              searchTerm={searchTerm}
              tabIndex={i === focusIndex ? 0 : -1}
              active={i === activeIndex}
              highlighted={highlighted.some((h) => sameUtterance(h, ref))}
              current={sameUtterance(current, ref)}
              onFocus={() => setFocusIndex(i)}
              onPlay={() => {
                onSelect?.(ref);
                audio.playFrom(utterance.start);
              }}
            />
          );
        })}
      </ol>
    </section>
  );
}

type UtteranceLineProps = {
  id: string;
  utterance: Utterance;
  searchTerm: string;
  tabIndex: number;
  active: boolean;
  highlighted: boolean;
  current: boolean;
  onFocus: () => void;
  onPlay: () => void;
};

function UtteranceLine({ id, utterance, searchTerm, tabIndex, active, highlighted, current, onFocus, onPlay }: UtteranceLineProps) {
  const doctor = utterance.speaker === "DOCTOR";
  return (
    <li className={cn("flex", doctor ? "justify-start pr-8 sm:pr-14" : "justify-end pl-8 sm:pl-14")}>
      <button
        type="button"
        id={id}
        data-utterance
        tabIndex={tabIndex}
        onFocus={onFocus}
        onClick={onPlay}
        aria-current={active ? "true" : undefined}
        className={cn(
          "group rounded-lg px-4 py-2.5 text-left transition-[box-shadow,background-color] duration-300",
          doctor ? "rounded-tl-sm bg-ink/[0.045] hover:bg-ink/[0.07]" : "rounded-tr-sm bg-primary-soft hover:bg-primary-soft/70",
          highlighted && "ring-2 ring-accent ring-offset-2 ring-offset-card",
          current && "ring-primary",
          active && !highlighted && "shadow-[inset_3px_0_0_var(--primary)] ring-1 ring-primary/25",
        )}
      >
        <span className={cn("flex items-center gap-2 text-[12px]", !doctor && "flex-row-reverse")}>
          <span className={cn("font-semibold", doctor ? "text-ink" : "text-primary-strong")}>{speakerLabel(utterance.speaker)}</span>
          <span className="tabular text-muted">{clock(utterance.start)}</span>
          <Play
            aria-hidden="true"
            className={cn(
              "size-3 fill-current text-muted transition-opacity",
              active ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
            )}
          />
        </span>
        <span className="mt-1 block text-[15px] leading-relaxed text-ink">
          <Highlight text={utterance.text} term={searchTerm} />
        </span>
      </button>
    </li>
  );
}
