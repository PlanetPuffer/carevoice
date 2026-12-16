import type { FieldValue, TemplateField, Transcript } from "@/lib/types";
import type { Sample } from "./state";

export class FillUnavailable extends Error {}

const sameLines = (a: { text: string }[], b: { text: string }[]) =>
  a.length === b.length && a.every((u, i) => u.text === b[i].text);

/**
 * Fills report fields the way the API's demo filler does for a sample visit: the first transcript that is a
 * sample's conversation supplies the note the API wrote for that template, citing that transcript. The preview
 * has no notes for templates a doctor made, so those throw FillUnavailable.
 */
export function fillFromSamples(
  samples: Sample[],
  fields: TemplateField[],
  transcripts: Transcript[],
  templateId: number | null,
): Record<string, FieldValue> {
  for (const transcript of transcripts) {
    const sample = samples.find((s) => sameLines(s.utterances, transcript.utterances));
    const notes = sample && templateId !== null ? sample.notes[templateId] : undefined;
    if (!notes) continue;
    return Object.fromEntries(
      fields.map((field) => {
        const note = notes[field.key];
        if (!note) throw new FillUnavailable();
        const evidence = note.evidence.map((utteranceIndex) => ({ transcriptId: transcript.id, utteranceIndex }));
        return [field.key, { ...note, evidence }];
      }),
    );
  }
  throw new FillUnavailable();
}
