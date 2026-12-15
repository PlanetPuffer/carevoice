import { AlertTriangle } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import type { EvidenceRef, Report } from "@/lib/types";
import { cn } from "@/lib/utils";
import { cites, fieldStatus, isUncited, type FieldStatus } from "./fieldStatus";

const STATUS_LABEL: Record<FieldStatus, string> = {
  filled: "From the visit",
  notMentioned: "Not mentioned",
  edited: "Edited by you",
};

export function StatusDot({ status, className }: { status: FieldStatus; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        status === "filled" && "bg-primary",
        status === "edited" && "bg-ink",
        status === "notMentioned" && "border-[1.5px] border-muted/70 bg-transparent",
        className,
      )}
    />
  );
}

type SectionNavProps = {
  report: Report;
  activeKey: string | null;
  /** A line picked in the transcript; the sections citing it are marked. */
  selectedLine: EvidenceRef | null;
  onJump: (key: string) => void;
};

export function SectionNav({ report, activeKey, selectedLine, onJump }: SectionNavProps) {
  const list = useRef<HTMLOListElement>(null);
  const [focusIndex, setFocusIndex] = useState(0);

  function onKeyDown(event: KeyboardEvent<HTMLOListElement>) {
    const items = list.current?.querySelectorAll<HTMLButtonElement>("button");
    if (!items?.length) return;
    const last = items.length - 1;
    const next =
      event.key === "ArrowDown" ? Math.min(focusIndex + 1, last)
      : event.key === "ArrowUp" ? Math.max(focusIndex - 1, 0)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    if (next === null) return;
    event.preventDefault();
    items[next].focus();
  }

  return (
    <nav aria-label="Report sections">
      <p className="px-3 pb-2 text-[12px] font-semibold uppercase tracking-wider text-muted">Sections</p>
      <ol ref={list} onKeyDown={onKeyDown} className="grid gap-0.5">
        {report.fields.map((field, i) => {
          const value = report.values[field.key];
          const status = value ? fieldStatus(value) : "notMentioned";
          const active = field.key === activeKey;
          const citing = cites(value, selectedLine);
          return (
            <li key={field.key}>
              <button
                type="button"
                tabIndex={i === focusIndex ? 0 : -1}
                onFocus={() => setFocusIndex(i)}
                onClick={() => onJump(field.key)}
                aria-current={active ? "location" : undefined}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[13px] transition-colors",
                  active ? "bg-card font-medium text-ink shadow-card ring-1 ring-border" : "text-muted hover:bg-ink/[0.04] hover:text-ink",
                  citing && "bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-ink",
                )}
              >
                <StatusDot status={status} />
                {/* Status text sits inside the label span: as separate flex items it reads as "Plan , edited". */}
                <span className="min-w-0 flex-1 truncate">
                  {field.label}
                  <span className="sr-only">
                    , {STATUS_LABEL[status].toLowerCase()}
                    {value && isUncited(value) && ", no source cited"}
                  </span>
                </span>
                {value && isUncited(value) && (
                  <AlertTriangle aria-hidden="true" className="size-3.5 shrink-0 text-warn-ink" />
                )}
              </button>
            </li>
          );
        })}
      </ol>

      <ul aria-label="Legend" className="mt-5 grid gap-1.5 border-t px-3 pt-4 text-[12px] text-muted">
        {(Object.keys(STATUS_LABEL) as FieldStatus[]).map((status) => (
          <li key={status} className="flex items-center gap-2">
            <StatusDot status={status} />
            {STATUS_LABEL[status]}
          </li>
        ))}
        <li className="flex items-center gap-2">
          <AlertTriangle aria-hidden="true" className="-ml-[3px] size-3.5 text-warn-ink" />
          No source cited
        </li>
      </ul>
    </nav>
  );
}
