import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import type { TemplateField } from "@/lib/types";
import { fromEditable, toEditable, type EditableField } from "./fieldList";
import { FieldListEditor } from "./FieldListEditor";

const FIELDS: TemplateField[] = [
  { key: "history", label: "History", instructions: "", kind: "TEXT" },
  { key: "exam", label: "Exam", instructions: "", kind: "TEXT" },
  { key: "plan", label: "Plan", instructions: "", kind: "LIST" },
];

let latest: EditableField[] = [];

function Harness({ showAllErrors = false }: { showAllErrors?: boolean }) {
  const [rows, setRows] = useState(() => toEditable(FIELDS));
  latest = rows;
  return <FieldListEditor value={rows} onChange={setRows} showAllErrors={showAllErrors} />;
}

function setup(props: { showAllErrors?: boolean } = {}) {
  const user = userEvent.setup();
  render(<Harness {...props} />);
  return user;
}

const row = (n: number) => screen.getByRole("group", { name: `Field ${n}` });
const labels = () => fromEditable(latest).map((f) => f.label);

describe("FieldListEditor", () => {
  it("adds a field and focuses its label", async () => {
    const user = setup();

    await user.click(screen.getByRole("button", { name: "Add field" }));

    expect(screen.getAllByRole("group")).toHaveLength(4);
    expect(within(row(4)).getByLabelText("Label")).toHaveFocus();
    await user.keyboard("Follow-up");
    expect(fromEditable(latest)[3]).toEqual({ key: "follow_up", label: "Follow-up", instructions: "", kind: "TEXT" });
  });

  it("removes a field", async () => {
    const user = setup();

    await user.click(screen.getByRole("button", { name: "Remove Exam" }));

    expect(labels()).toEqual(["History", "Plan"]);
    expect(within(row(2)).getByLabelText("Label")).toHaveFocus();
  });

  it("reorders with the up and down buttons, keeping focus on the moved field", async () => {
    const user = setup();

    await user.click(screen.getByRole("button", { name: "Move Plan up" }));
    expect(labels()).toEqual(["History", "Plan", "Exam"]);
    expect(screen.getByRole("button", { name: "Move Plan up" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Move Plan up" }));
    expect(labels()).toEqual(["Plan", "History", "Exam"]);
    expect(screen.getByRole("button", { name: "Move Plan up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Plan down" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Move History down" }));
    expect(labels()).toEqual(["Plan", "Exam", "History"]);
  });

  it("regenerates the key from a renamed label until the key is edited by hand", async () => {
    const user = setup();
    const label = within(row(2)).getByLabelText("Label");
    const key = within(row(2)).getByLabelText("Key");

    await user.clear(label);
    await user.type(label, "Physical exam");
    expect(key).toHaveValue("physical_exam");

    await user.clear(key);
    await user.type(key, "pe");
    await user.type(label, " findings");
    expect(key).toHaveValue("pe");
    expect(fromEditable(latest)[1]).toMatchObject({ key: "pe", label: "Physical exam findings" });
  });

  it("flags labels used twice, ignoring case", async () => {
    const user = setup();
    const label = within(row(3)).getByLabelText("Label");

    await user.clear(label);
    await user.type(label, "history ");

    expect(within(row(1)).getByText("Another field already has this label.")).toBeInTheDocument();
    expect(within(row(3)).getByText("Another field already has this label.")).toBeInTheDocument();
    expect(within(row(3)).getByLabelText("Label")).toHaveAttribute("aria-invalid", "true");
    expect(within(row(2)).queryByText("Another field already has this label.")).not.toBeInTheDocument();
  });

  it("flags blank labels only once asked to", async () => {
    const user = setup({ showAllErrors: true });

    await user.click(screen.getByRole("button", { name: "Add field" }));

    expect(within(row(4)).getByText("Give this field a label.")).toBeInTheDocument();
  });
});
