import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { TemplateFieldKind } from "@/lib/types";
import { cn } from "@/lib/utils";
import { blankField, MAX_FIELDS, relabel, validateFields, type EditableField } from "./fieldList";

type FieldListEditorProps = {
  value: EditableField[];
  onChange: (rows: EditableField[]) => void;
  /** Also flag blank labels, once the doctor has tried to continue. */
  showAllErrors?: boolean;
};

type PendingFocus = { id: string; target: "label" | "up" | "down" } | { id: null; target: "add" };

export function FieldListEditor({ value: rows, onChange, showAllErrors = false }: FieldListEditorProps) {
  const root = useRef<HTMLDivElement>(null);
  const [pendingFocus, setPendingFocus] = useState<PendingFocus | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const errors = validateFields(rows, showAllErrors);

  // Moving or removing a row re-renders the list; put focus back where the doctor was working.
  useEffect(() => {
    if (!pendingFocus) return;
    setPendingFocus(null);
    const scope = root.current;
    if (!scope) return;
    if (pendingFocus.id === null) {
      scope.querySelector<HTMLElement>("[data-add-field]")?.focus();
      return;
    }
    const row = scope.querySelector(`[data-row="${pendingFocus.id}"]`);
    let target = row?.querySelector<HTMLElement>(`[data-focus="${pendingFocus.target}"]`);
    if (target instanceof HTMLButtonElement && target.disabled) {
      target = row?.querySelector<HTMLElement>(`[data-focus="${pendingFocus.target === "up" ? "down" : "up"}"]`);
    }
    target?.focus();
  }, [pendingFocus]);

  const name = (row: EditableField, index: number) => row.label.trim() || `field ${index + 1}`;

  function update(id: string, patch: Partial<EditableField>) {
    onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
    setPendingFocus({ id: rows[index].id, target: delta < 0 ? "up" : "down" });
    setAnnouncement(`Moved ${name(rows[index], index)} to position ${target + 1} of ${rows.length}.`);
  }

  function remove(index: number) {
    const next = rows.filter((_, i) => i !== index);
    onChange(next);
    const neighbour = next[index] ?? next[index - 1];
    setPendingFocus(neighbour ? { id: neighbour.id, target: "label" } : { id: null, target: "add" });
    setAnnouncement(`Removed ${name(rows[index], index)}.`);
  }

  function add() {
    const row = blankField(rows);
    onChange([...rows, row]);
    setPendingFocus({ id: row.id, target: "label" });
    setAnnouncement(`Added field ${rows.length + 1}.`);
  }

  return (
    <div ref={root}>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
      <ol className="grid gap-3">
        {rows.map((row, i) => {
          const rowErrors = errors.fields[row.id] ?? {};
          const base = `fle-${row.id}`;
          return (
            <li
              key={row.id}
              data-row={row.id}
              role="group"
              aria-label={`Field ${i + 1}`}
              className="rounded-lg border bg-card px-4 py-3.5"
            >
              <div className="flex items-start gap-3">
                <span aria-hidden="true" className="tabular mt-[34px] w-5 shrink-0 text-right text-[13px] text-muted">
                  {i + 1}
                </span>
                <div className="grid min-w-0 flex-1 gap-3">
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8.5rem]">
                    <div className="grid gap-1.5">
                      <Label htmlFor={`${base}-label`}>Label</Label>
                      <Input
                        id={`${base}-label`}
                        data-focus="label"
                        value={row.label}
                        placeholder="e.g. Chief complaint"
                        aria-invalid={Boolean(rowErrors.label)}
                        aria-describedby={rowErrors.label ? `${base}-label-error` : undefined}
                        onChange={(e) => onChange(relabel(rows, row.id, e.target.value))}
                      />
                      {rowErrors.label && (
                        <p id={`${base}-label-error`} className="text-[13px] text-warn-ink">
                          {rowErrors.label}
                        </p>
                      )}
                    </div>
                    <div className="grid gap-1.5 self-start">
                      <Label htmlFor={`${base}-kind`}>Kind</Label>
                      <Select
                        id={`${base}-kind`}
                        value={row.kind}
                        onChange={(e) => update(row.id, { kind: e.target.value as TemplateFieldKind })}
                      >
                        <option value="TEXT">Text</option>
                        <option value="LIST">List</option>
                      </Select>
                    </div>
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor={`${base}-instructions`}>
                      Instructions <span className="font-normal text-muted">(optional)</span>
                    </Label>
                    <Textarea
                      id={`${base}-instructions`}
                      rows={2}
                      value={row.instructions}
                      placeholder="What should be written here, from what was said in the visit?"
                      onChange={(e) => update(row.id, { instructions: e.target.value })}
                      className="min-h-0"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Label htmlFor={`${base}-key`} className="text-[12px] font-normal text-muted">
                      Key
                    </Label>
                    <Input
                      id={`${base}-key`}
                      value={row.key}
                      spellCheck={false}
                      aria-invalid={Boolean(rowErrors.key)}
                      aria-describedby={rowErrors.key ? `${base}-key-error` : `${base}-key-hint`}
                      onChange={(e) => update(row.id, { key: e.target.value, keyEdited: true })}
                      className="h-7 w-56 max-w-full px-2 font-mono text-[12px] shadow-none"
                    />
                    {rowErrors.key ? (
                      <p id={`${base}-key-error`} className="text-[12px] text-warn-ink">
                        {rowErrors.key}
                      </p>
                    ) : (
                      <p id={`${base}-key-hint`} className="text-[12px] text-muted">
                        {row.keyEdited ? "Set by you" : "Follows the label"}
                      </p>
                    )}
                  </div>
                </div>

                <div className="-mr-1.5 flex shrink-0 flex-col gap-0.5 pt-6">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    data-focus="up"
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp aria-hidden="true" />
                    <span className="sr-only">Move {name(row, i)} up</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    data-focus="down"
                    disabled={i === rows.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown aria-hidden="true" />
                    <span className="sr-only">Move {name(row, i)} down</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted hover:text-warn-ink"
                    onClick={() => remove(i)}
                  >
                    <Trash2 aria-hidden="true" />
                    <span className="sr-only">Remove {name(row, i)}</span>
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <div className={cn("flex flex-wrap items-center justify-between gap-3", rows.length > 0 && "mt-3")}>
        <Button type="button" variant="secondary" size="sm" data-add-field onClick={add} disabled={rows.length >= MAX_FIELDS}>
          <Plus aria-hidden="true" />
          Add field
        </Button>
        {errors.list && (
          <p role="alert" className="text-[13px] text-warn-ink">
            {errors.list}
          </p>
        )}
      </div>
    </div>
  );
}
