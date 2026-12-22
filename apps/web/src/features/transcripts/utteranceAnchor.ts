import { useEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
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

type RevealOptions = {
  focus?: boolean;
  /**
   * Scroll only this container, centring the line in it. Without it the whole page may scroll,
   * which moves everything else on screen when the transcript sits in its own pane.
   */
  within?: HTMLElement | null;
};

/** Scrolls a rendered transcript line into view and moves focus to it. Returns false if it is not on the page. */
export function revealUtterance(ref: EvidenceRef, { focus = true, within = null }: RevealOptions = {}) {
  const element = document.getElementById(utteranceAnchor(ref));
  if (!element) return false;
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const behavior: ScrollBehavior = reduceMotion ? "auto" : "smooth";
  if (within) {
    const offset = element.getBoundingClientRect().top - within.getBoundingClientRect().top;
    const top = within.scrollTop + offset - (within.clientHeight - element.offsetHeight) / 2;
    within.scrollTo?.({ top: Math.max(0, top), behavior });
  } else {
    element.scrollIntoView?.({ block: "center", behavior });
  }
  if (focus) element.focus({ preventScroll: true });
  return true;
}

/**
 * Reveals `ref` once its transcript has rendered (`ready`), and again whenever `ref` changes. Back and
 * Forward are left alone, so the reader returns to where they were.
 */
export function useRevealUtterance(ref: EvidenceRef | null, ready: boolean) {
  const transcriptId = ref?.transcriptId;
  const utteranceIndex = ref?.utteranceIndex;
  // A link opened directly is also a "POP", but it has no history key yet.
  const { key } = useLocation();
  const returning = useNavigationType() === "POP" && key !== "default";
  useEffect(() => {
    if (returning || !ready || transcriptId === undefined || utteranceIndex === undefined) return;
    revealUtterance({ transcriptId, utteranceIndex });
  }, [returning, ready, transcriptId, utteranceIndex]);
}
