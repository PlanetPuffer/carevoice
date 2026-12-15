import type { TemplateField, TemplateFieldKind } from "@/lib/types";

export type EditableField = {
  id: string;
  key: string;
  label: string;
  instructions: string;
  kind: TemplateFieldKind;
  /** The doctor typed the key, so renaming the label no longer changes it. */
  keyEdited: boolean;
};

export type FieldErrors = Record<string, { label?: string; key?: string }>;

export const MAX_FIELDS = 40;
const KEY_PATTERN = /^[a-z][a-z0-9_]{0,59}$/;

let nextId = 0;
function newId() {
  nextId += 1;
  return `field-${nextId}`;
}

/** Mirrors the API's label-to-key rule (FieldKeys.slug) so keys look the same however a template was made. */
export function slugKey(label: string) {
  let slug = label
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!/^[a-z]/.test(slug)) slug = `field_${slug}`;
  return slug.slice(0, 52).replace(/_+$/, "");
}

function uniqueKey(base: string, taken: Set<string>) {
  let key = base;
  for (let n = 2; taken.has(key); n++) key = `${base}_${n}`;
  return key;
}

export function toEditable(fields: TemplateField[]): EditableField[] {
  return fields.map((field) => ({
    ...field,
    instructions: field.instructions ?? "",
    id: newId(),
    keyEdited: field.key !== slugKey(field.label),
  }));
}

export function fromEditable(rows: EditableField[]): TemplateField[] {
  return rows.map(({ key, label, instructions, kind }) => ({
    key: key.trim(),
    label: label.trim(),
    instructions: instructions.trim(),
    kind,
  }));
}

export function blankField(rows: EditableField[]): EditableField {
  const taken = new Set(rows.map((r) => r.key));
  return { id: newId(), key: uniqueKey("field", taken), label: "", instructions: "", kind: "TEXT", keyEdited: false };
}

/** Renames a field; its key follows the label unless the doctor has set the key by hand. */
export function relabel(rows: EditableField[], id: string, label: string): EditableField[] {
  const taken = new Set(rows.filter((r) => r.id !== id).map((r) => r.key));
  return rows.map((row) =>
    row.id !== id
      ? row
      : { ...row, label, key: row.keyEdited ? row.key : uniqueKey(label.trim() ? slugKey(label) : "field", taken) },
  );
}

const normal = (label: string) => label.trim().toLowerCase();

/**
 * Problems that block saving. Blank labels are only reported once `includeBlank` is set (after a save attempt),
 * so a newly added field is not shown as an error while the doctor is still typing.
 */
export function validateFields(rows: EditableField[], includeBlank: boolean): { fields: FieldErrors; list?: string } {
  const fields: FieldErrors = {};
  const set = (id: string, problem: { label?: string; key?: string }) => {
    fields[id] = { ...fields[id], ...problem };
  };
  const labelCounts = new Map<string, number>();
  const keyCounts = new Map<string, number>();
  for (const row of rows) {
    if (row.label.trim()) labelCounts.set(normal(row.label), (labelCounts.get(normal(row.label)) ?? 0) + 1);
    keyCounts.set(row.key.trim(), (keyCounts.get(row.key.trim()) ?? 0) + 1);
  }
  for (const row of rows) {
    if (!row.label.trim()) {
      if (includeBlank) set(row.id, { label: "Give this field a label." });
    } else if ((labelCounts.get(normal(row.label)) ?? 0) > 1) {
      set(row.id, { label: "Another field already has this label." });
    }
    const key = row.key.trim();
    if (!KEY_PATTERN.test(key)) {
      set(row.id, { key: "Use lowercase letters, digits and underscores, starting with a letter." });
    } else if ((keyCounts.get(key) ?? 0) > 1) {
      set(row.id, { key: "Another field already uses this key." });
    }
  }
  const list =
    rows.length === 0 ? "Add at least one field." : rows.length > MAX_FIELDS ? `A template can have at most ${MAX_FIELDS} fields.` : undefined;
  return { fields, list };
}

export function hasErrors(result: ReturnType<typeof validateFields>) {
  return Boolean(result.list) || Object.keys(result.fields).length > 0;
}
