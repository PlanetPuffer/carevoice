import { ChevronDown, ChevronUp, Mic } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { transcriptsLocked } from "@/features/encounters/useEncounter";
import { TranscriptView } from "@/features/transcripts/TranscriptView";
import { revealUtterance } from "@/features/transcripts/utteranceAnchor";
import { clock, timeOfDay } from "@/lib/format";
import type { EncounterDetail, EvidenceRef } from "@/lib/types";
import { cn } from "@/lib/utils";

export type EvidenceStepper = { index: number; count: number; onStep: (delta: number) => void };

type EvidencePanelProps = {
  encounter: EncounterDetail | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  highlighted: EvidenceRef[];
  current: EvidenceRef | null;
  /** The line to bring into view; `revealKey` changes each time it should scroll again. */
  reveal: EvidenceRef | null;
  revealKey: number;
  /** One line describing what is highlighted, such as the selected field. */
  summary: ReactNode;
  /** The report is signed, so its evidence must not change. */
  readOnly?: boolean;
  stepper?: EvidenceStepper | null;
  onSelectUtterance: (ref: EvidenceRef) => void;
  className?: string;
  headerClassName?: string;
};

export function EvidencePanel({
  encounter,
  loading,
  error,
  onRetry,
  highlighted,
  current,
  reveal,
  revealKey,
  summary,
  readOnly = false,
  stepper,
  onSelectUtterance,
  className,
  headerClassName,
}: EvidencePanelProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const transcripts = encounter?.transcripts ?? [];
  const rendered = transcripts.length > 0;
  const revealTranscript = reveal?.transcriptId;
  const revealIndex = reveal?.utteranceIndex;

  useEffect(() => {
    if (!rendered || revealTranscript === undefined || revealIndex === undefined) return;
    revealUtterance(
      { transcriptId: revealTranscript, utteranceIndex: revealIndex },
      { focus: false, within: scroller.current },
    );
  }, [rendered, revealTranscript, revealIndex, revealKey]);

  return (
    <section aria-label="Transcript evidence" className={cn("flex min-h-0 flex-col", className)}>
      <div className={cn("border-b px-5 py-3.5", headerClassName)}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[15px] font-semibold text-ink">Transcript</h2>
          {stepper && stepper.count > 1 && (
            <div className="-my-1 -mr-2 flex items-center gap-0.5">
              <span className="tabular mr-1 text-[12px] text-muted" aria-live="polite">
                {stepper.index + 1} of {stepper.count}
              </span>
              <Button variant="ghost" size="icon" className="size-8" onClick={() => stepper.onStep(-1)}>
                <ChevronUp aria-hidden="true" />
                <span className="sr-only">Previous source</span>
              </Button>
              <Button variant="ghost" size="icon" className="size-8" onClick={() => stepper.onStep(1)}>
                <ChevronDown aria-hidden="true" />
                <span className="sr-only">Next source</span>
              </Button>
            </div>
          )}
        </div>
        <p className="mt-0.5 text-[13px] text-muted" aria-live="polite">
          {summary}
        </p>
      </div>

      <div ref={scroller} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {!encounter ? (
          error && !loading ? (
            <ErrorState error={error} onRetry={onRetry} />
          ) : (
            <div role="status" aria-label="Loading transcript" className="space-y-3 px-5 py-5">
              <Skeleton className="h-14 w-3/4 rounded-lg" />
              <Skeleton className="ml-auto h-10 w-1/2 rounded-lg" />
              <Skeleton className="h-16 w-2/3 rounded-lg" />
              <Skeleton className="ml-auto h-12 w-3/5 rounded-lg" />
            </div>
          )
        ) : !rendered ? (
          <EmptyState icon={Mic} message="This visit has no transcript, so there is nothing to cite." />
        ) : (
          transcripts.map((transcript) => {
            const position = encounter.recordings.findIndex((r) => r.id === transcript.recordingId);
            const recording = encounter.recordings[position];
            return (
              <TranscriptView
                key={transcript.id}
                transcript={transcript}
                title={`Recording ${position + 1}`}
                subtitle={
                  recording
                    ? [timeOfDay(recording.createdAt), recording.durationSec !== null && clock(recording.durationSec)]
                        .filter(Boolean)
                        .join(" · ")
                    : undefined
                }
                durationSec={recording?.durationSec}
                highlighted={highlighted}
                current={current}
                onSelect={onSelectUtterance}
                readOnly={readOnly || transcriptsLocked(encounter)}
              />
            );
          })
        )}
      </div>
    </section>
  );
}
