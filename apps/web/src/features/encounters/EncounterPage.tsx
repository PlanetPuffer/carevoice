import { ChevronDown, ChevronUp, Mic, Search } from "lucide-react";
import { useMemo, useState, type KeyboardEvent } from "react";
import { useLocation, useParams } from "react-router-dom";
import { NotFoundPage } from "@/app/NotFoundPage";
import { BackLink } from "@/components/BackLink";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { PageHeader } from "@/components/PageHeader";
import { RefreshNotice } from "@/components/RefreshNotice";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { AudioUpload } from "@/features/recording/AudioUpload";
import { Recorder } from "@/features/recording/Recorder";
import { RecordingList } from "@/features/recording/RecordingList";
import { SampleVisits } from "@/features/recording/SampleVisits";
import { TranscriptView } from "@/features/transcripts/TranscriptView";
import { parseUtteranceAnchor, revealUtterance, useRevealUtterance } from "@/features/transcripts/utteranceAnchor";
import { ApiError } from "@/lib/api";
import { clock, relativeDay, timeOfDay } from "@/lib/format";
import { capabilities } from "@/lib/runtime";
import type { EncounterDetail, EvidenceRef } from "@/lib/types";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { EncounterReports } from "./EncounterReports";
import { transcriptsLocked, useEncounter } from "./useEncounter";

export function EncounterPage() {
  const id = Number(useParams().id);
  const encounter = useEncounter(id);
  const data = encounter.data;
  useDocumentTitle(data ? `${data.patientName} · ${data.reason}` : "Visit");

  if (!data) {
    if (encounter.error instanceof ApiError && encounter.error.status === 404) return <NotFoundPage />;
    if (encounter.isError) {
      return (
        <Card>
          <ErrorState error={encounter.error} onRetry={() => encounter.refetch()} />
        </Card>
      );
    }
    return <EncounterSkeleton />;
  }

  return (
    <>
      {encounter.isError && (
        <RefreshNotice onRetry={() => encounter.refetch()} retrying={encounter.isFetching} />
      )}
      <BackLink to={`/patients/${data.patientId}`}>{data.patientName}</BackLink>
      <PageHeader
        title={data.reason}
        description={
          <span className="tabular">
            {data.patientName}
            <span aria-hidden="true" className="px-1.5">·</span>
            {relativeDay(data.startedAt)}, {timeOfDay(data.startedAt)}
          </span>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[21rem_minmax(0,1fr)] xl:items-start">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-start xl:grid-cols-1">
          <Card>
            <CardHeader>
              <CardTitle>Record the visit</CardTitle>
            </CardHeader>
            <Recorder encounterId={data.id} />
            <div className="flex items-center gap-3 px-5 pb-4 text-[12px] font-medium uppercase tracking-wider text-muted">
              <span aria-hidden="true" className="h-px flex-1 bg-border" />
              or
              <span aria-hidden="true" className="h-px flex-1 bg-border" />
            </div>
            {capabilities.transcription ? <AudioUpload encounterId={data.id} /> : <SampleVisits encounterId={data.id} />}
          </Card>

          <div className="grid grid-cols-1 gap-6">
            {data.recordings.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Recordings</CardTitle>
                </CardHeader>
                <RecordingList encounterId={data.id} recordings={data.recordings} />
              </Card>
            )}
            <Card>
              <CardHeader>
                <CardTitle>Reports</CardTitle>
              </CardHeader>
              <EncounterReports encounter={data} />
            </Card>
          </div>
        </div>

        <Transcripts encounter={data} />
      </div>
    </>
  );
}

function Transcripts({ encounter }: { encounter: EncounterDetail }) {
  const { hash } = useLocation();
  const linked = useMemo(() => parseUtteranceAnchor(hash), [hash]);
  const [term, setTerm] = useState("");
  const [matchIndex, setMatchIndex] = useState(0);
  const { recordings, transcripts } = encounter;
  const frozen = transcriptsLocked(encounter);
  const processing = recordings.filter((r) => r.status === "PROCESSING").length;

  useRevealUtterance(linked, transcripts.length > 0);

  const needle = term.trim().toLowerCase();
  const matches = useMemo<EvidenceRef[]>(
    () =>
      needle
        ? transcripts.flatMap((t) =>
            t.utterances
              .filter((u) => u.text.toLowerCase().includes(needle))
              .map((u) => ({ transcriptId: t.id, utteranceIndex: u.index })),
          )
        : [],
    [transcripts, needle],
  );
  const currentIndex = Math.min(matchIndex, matches.length - 1);
  const current = matches.length > 0 ? matches[currentIndex] : null;

  function step(delta: number) {
    if (matches.length === 0) return;
    const next = (currentIndex + delta + matches.length) % matches.length;
    setMatchIndex(next);
    revealUtterance(matches[next], { focus: false });
  }

  function onSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    step(event.shiftKey ? -1 : 1);
  }

  return (
    <Card className="min-w-0">
      <CardHeader className="flex-wrap gap-y-3">
        <CardTitle>Transcript</CardTitle>
        {transcripts.length > 0 && (
          <div className="flex items-center gap-1.5">
            <div className="relative">
              <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              <Input
                type="search"
                aria-label="Find in transcript"
                placeholder="Find in transcript"
                value={term}
                onChange={(e) => {
                  setTerm(e.target.value);
                  setMatchIndex(0);
                }}
                onKeyDown={onSearchKeyDown}
                className="h-8 w-48 pl-8 text-[13px] shadow-none [&::-webkit-search-cancel-button]:hidden"
              />
            </div>
            {needle && (
              <>
                <span className="tabular min-w-12 text-center text-[12px] text-muted" aria-live="polite">
                  {matches.length === 0 ? "No match" : `${currentIndex + 1} of ${matches.length}`}
                </span>
                <Button variant="ghost" size="icon" className="size-8" onClick={() => step(-1)} disabled={matches.length === 0}>
                  <ChevronUp aria-hidden="true" />
                  <span className="sr-only">Previous match</span>
                </Button>
                <Button variant="ghost" size="icon" className="size-8" onClick={() => step(1)} disabled={matches.length === 0}>
                  <ChevronDown aria-hidden="true" />
                  <span className="sr-only">Next match</span>
                </Button>
              </>
            )}
          </div>
        )}
      </CardHeader>

      {transcripts.length === 0 ? (
        processing > 0 ? (
          <TranscribingPlaceholder />
        ) : (
          <EmptyState
            icon={Mic}
            message={
              capabilities.transcription
                ? "No transcript yet. Record the conversation or upload audio, and it appears here with who said what."
                : "No transcript yet. Add a sample visit, and it appears here with who said what."
            }
          />
        )
      ) : (
        <>
          {transcripts.map((transcript) => {
            const position = recordings.findIndex((r) => r.id === transcript.recordingId);
            const recording = recordings[position];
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
                searchTerm={needle}
                highlighted={current ? [current] : linked ? [linked] : []}
                current={current}
                readOnly={frozen}
              />
            );
          })}
          {processing > 0 && (
            <p role="status" className="border-t px-5 py-3 text-[13px] text-muted">
              Transcribing {processing === 1 ? "the latest recording" : `${processing} recordings`}…
            </p>
          )}
        </>
      )}
    </Card>
  );
}

function TranscribingPlaceholder() {
  return (
    <div role="status" className="px-5 py-6">
      <p className="text-sm font-medium text-ink">Transcribing…</p>
      <p className="mt-1 text-[13px] text-muted">The transcript appears here when it is ready. You can leave this page and come back.</p>
      <div aria-hidden="true" className="mt-6 space-y-3">
        <Skeleton className="h-14 w-3/4 rounded-lg" />
        <Skeleton className="ml-auto h-10 w-1/2 rounded-lg" />
        <Skeleton className="h-16 w-2/3 rounded-lg" />
      </div>
    </div>
  );
}

function EncounterSkeleton() {
  return (
    <div role="status" aria-label="Loading visit">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="mt-6 h-8 w-80" />
      <Skeleton className="mt-3 h-4 w-56" />
      <div className="mt-10 grid gap-6 xl:grid-cols-[21rem_1fr]">
        <Skeleton className="h-80 rounded-lg" />
        <Skeleton className="h-[28rem] rounded-lg" />
      </div>
    </div>
  );
}
