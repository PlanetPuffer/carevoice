import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shown when a refetch fails but the page still has data to show. */
export function RefreshNotice({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  return (
    <div
      role="status"
      className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-warn/30 bg-warn-soft px-4 py-2.5 text-[13px] text-warn-ink"
    >
      <span>Couldn't refresh. What you see may be out of date.</span>
      <Button variant="ghost" size="sm" onClick={onRetry} disabled={retrying} className="text-warn-ink">
        <RotateCw aria-hidden="true" className={retrying ? "animate-spin" : undefined} />
        Try again
      </Button>
    </div>
  );
}
