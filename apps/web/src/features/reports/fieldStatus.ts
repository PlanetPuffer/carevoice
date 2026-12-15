import { clock, speakerLabel } from "@/lib/format";
import type { EvidenceRef, FieldValue, Transcript } from "@/lib/types";
import { sameUtterance } from "@/features/transcripts/utteranceAnchor";

/** The DOM id of a report section's card. */
export function fieldAnchor(key: string) {
  return `field-${key}`;
}

export type FieldStatus = "filled" | "notMentioned" | "edited";

/** A field's editor: closed (null), open with the saved text, or holding changes. */
export type DraftState = "open" | "changed" | null;

export function fieldStatus(value: FieldValue): FieldStatus {
  if (value.edited) return "edited";
  if (value.notMentioned || !value.text.trim()) return "notMentioned";
  return "filled";
}

/** AI-written text that points at no transcript line, which the doctor should check before signing. */
export function isUncited(value: FieldValue) {
  return !value.edited && !value.notMentioned && value.text.trim() !== "" && value.evidence.length === 0;
}

export function cites(value: FieldValue | undefined, ref: EvidenceRef | null) {
  return Boolean(value && ref && value.evidence.some((e) => sameUtterance(e, ref)));
}

export type Citation = { ref: EvidenceRef; label: string; quote: string | null };

/** Names a cited line by speaker and time, e.g. "Patient 0:04", falling back to its line number. */
export function describeCitation(ref: EvidenceRef, transcripts: Transcript[]): Citation {
  const transcript = transcripts.find((t) => t.id === ref.transcriptId);
  const utterance = transcript?.utterances.find((u) => u.index === ref.utteranceIndex);
  if (!utterance) return { ref, label: `Line ${ref.utteranceIndex + 1}`, quote: null };
  const recording = transcripts.length > 1 ? ` · Rec ${transcripts.indexOf(transcript!) + 1}` : "";
  return { ref, label: `${speakerLabel(utterance.speaker)} ${clock(utterance.start)}${recording}`, quote: utterance.text };
}

export type TextBlock = { kind: "paragraph"; text: string } | { kind: "list"; items: string[] };

const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/;

/** Splits field text into paragraphs and bulleted lists; LIST fields are stored as one "- item" per line. */
export function textBlocks(text: string): TextBlock[] {
  const blocks: TextBlock[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (BULLET.test(line)) {
      const item = line.replace(BULLET, "").trim();
      const last = blocks[blocks.length - 1];
      if (last?.kind === "list") last.items.push(item);
      else blocks.push({ kind: "list", items: [item] });
    } else {
      blocks.push({ kind: "paragraph", text: line.trim() });
    }
  }
  return blocks;
}
