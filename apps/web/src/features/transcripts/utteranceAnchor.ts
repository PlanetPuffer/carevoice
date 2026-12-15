import { useEffect } from "react";
import type { EvidenceRef } from "@/lib/types";

/** The DOM id (and URL hash, without "#") of one transcript line: `u-<transcriptId>-<utteranceIndex>`. */
export function utteranceAnchor({ transcriptId, utteranceIndex }: EvidenceRef) {
  return `u-${transcriptId}-${utteranceIndex}`;
}

export function parseUtteranceAnchor(hash: string): EvidenceRef | null {
  const match = /^#?u-(\d+)-(\d+)$/.exec(hash);
  return match ? { transcriptId: Number(match[1]), utteranceIndex: Number(match[2]) } : null;
}

export function sameUtterance(a: EvidenceRef | null | undefined, b: EvidenceRef | null | undefined) {
  return Boolean(a && b && a.transcriptId === b.transcriptId && a.utteranceIndex === b.utteranceIndex);
}

/** Scrolls a rendered transcript line into view and moves focus to it. Returns false if it is not on the page. */
export function revealUtterance(ref: EvidenceRef, { focus = true }: { focus?: boolean } = {}) {
  const element = document.getElementById(utteranceAnchor(ref));
  if (!element) return false;
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  element.scrollIntoView?.({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
  if (focus) element.focus({ preventScroll: true });
  return true;
}

/** Reveals `ref` once its transcript has rendered (`ready`), and again whenever `ref` changes. */
export function useRevealUtterance(ref: EvidenceRef | null, ready: boolean) {
  const transcriptId = ref?.transcriptId;
  const utteranceIndex = ref?.utteranceIndex;
  useEffect(() => {
    if (!ready || transcriptId === undefined || utteranceIndex === undefined) return;
    revealUtterance({ transcriptId, utteranceIndex });
  }, [ready, transcriptId, utteranceIndex]);
}
