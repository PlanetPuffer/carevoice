import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronRight, Search, TextSearch } from "lucide-react";
import { Link } from "react-router-dom";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { plural, relativeDay, speakerLabel } from "@/lib/format";
import type { SearchHit } from "@/lib/types";
import { useDebouncedValue } from "@/lib/useDebouncedValue";
import { cn } from "@/lib/utils";
import { Highlight } from "./Highlight";
import { utteranceAnchor } from "./utteranceAnchor";

type TranscriptSearchProps = {
  patientId: number;
  value: string;
  onChange: (value: string) => void;
};

export function TranscriptSearch({ patientId, value, onChange }: TranscriptSearchProps) {
  const query = useDebouncedValue(value.trim());
  const hits = useQuery({
    queryKey: ["transcript-search", patientId, query],
    queryFn: () => api<SearchHit[]>(`/patients/${patientId}/transcripts/search?q=${encodeURIComponent(query)}`),
    enabled: query.length > 0,
    placeholderData: keepPreviousData,
  });
  const rows = hits.data ?? [];

  return (
    <div>
      <div className="flex items-center gap-3 border-b px-4 py-3">
        <div className="relative w-full max-w-md">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input
            type="search"
            aria-label="Search transcripts"
            placeholder="Search what was said, e.g. chest pain"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="pl-9 shadow-none [&::-webkit-search-cancel-button]:hidden"
          />
        </div>
        {query && hits.isSuccess && (
          <p className="ml-auto hidden text-[13px] text-muted sm:block" aria-live="polite">
            <span className="tabular">{plural(rows.length, "match", "matches")}</span>
          </p>
        )}
      </div>

      {!query ? (
        <EmptyState icon={TextSearch} message="Search every recorded conversation with this patient. Matches link to the moment they were said." />
      ) : hits.isPending ? (
        <div role="status" aria-label="Searching">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="border-t px-5 py-4 first:border-t-0">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="mt-2.5 h-3.5 w-4/5" />
            </div>
          ))}
        </div>
      ) : hits.isError ? (
        <ErrorState error={hits.error} onRetry={() => hits.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon={Search} message={<>Nothing in the transcripts matches &ldquo;{query}&rdquo;.</>} />
      ) : (
        <ul aria-label="Matches" className={cn(hits.isPlaceholderData && "opacity-60 transition-opacity")}>
          {rows.map((hit) => (
            <li key={utteranceAnchor(hit)} className="border-t first:border-t-0">
              <Link
                to={`/encounters/${hit.encounterId}#${utteranceAnchor(hit)}`}
                className="group flex items-start gap-4 px-5 py-3.5 transition-colors hover:bg-primary-soft/40 focus-visible:ring-inset focus-visible:ring-offset-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-medium uppercase tracking-wider text-muted">
                    {relativeDay(hit.encounterStartedAt)}
                    <span aria-hidden="true" className="px-1.5">·</span>
                    {speakerLabel(hit.speaker)}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-ink">
                    <Highlight text={hit.snippet} term={query} />
                  </p>
                </div>
                <ChevronRight aria-hidden="true" className="mt-3 size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
