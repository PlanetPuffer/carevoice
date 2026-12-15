import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { json, mockFetch, problem } from "@/test/http";
import { renderRoutes, signIn } from "@/test/render";
import type { ExtractedTemplate } from "@/lib/types";
import { TemplateUploadDialog } from "./TemplateUploadDialog";

const EXTRACTED: ExtractedTemplate = {
  name: "Clinic intake",
  description: "",
  fields: [
    { key: "reason_for_visit", label: "Reason for visit", instructions: "", kind: "TEXT" },
    { key: "medications", label: "Medications", instructions: "", kind: "LIST" },
  ],
};

function renderDialog() {
  const onSaved = vi.fn();
  const onOpenChange = vi.fn();
  const view = renderRoutes([
    { path: "/", element: <TemplateUploadDialog open onOpenChange={onOpenChange} onSaved={onSaved} /> },
  ]);
  return { ...view, onSaved, onOpenChange };
}

function fileInput() {
  return screen.getByTestId("template-file") as HTMLInputElement;
}

const docx = (name = "intake.docx") => new File(["Reason for visit:\nMedications:"], name);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("TemplateUploadDialog", () => {
  it("uploads the file, lets the doctor review the fields, then saves the template", async () => {
    let posted: unknown = null;
    let uploaded: FormDataEntryValue | null = null;
    mockFetch({
      ...signIn(),
      "POST /api/templates/extract": (_url, init) => {
        uploaded = (init.body as FormData).get("file");
        return json(EXTRACTED);
      },
      "POST /api/templates": (_url, init) => {
        posted = JSON.parse(String(init.body));
        return json({ id: 9, builtIn: false, ...(posted as object) }, 201);
      },
    });
    const { user, onSaved, onOpenChange } = renderDialog();

    await user.upload(fileInput(), docx());

    expect(await screen.findByText(/2 fields found in intake\.docx/)).toBeInTheDocument();
    expect((uploaded as File | null)?.name).toBe("intake.docx");
    const second = screen.getByRole("group", { name: "Field 2" });
    expect(within(second).getByLabelText("Label")).toHaveValue("Medications");
    expect(within(second).getByLabelText("Kind")).toHaveValue("LIST");

    await user.click(screen.getByRole("button", { name: "Move Medications up" }));
    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(screen.getByLabelText("Name")).toHaveValue("Clinic intake");
    await user.clear(screen.getByLabelText("Name"));
    await user.type(screen.getByLabelText("Name"), "Intake form");
    await user.click(screen.getByRole("button", { name: "Save template" }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(posted).toEqual({
      name: "Intake form",
      description: "",
      sourceFilename: "intake.docx",
      fields: [EXTRACTED.fields[1], EXTRACTED.fields[0]],
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("shows the server's reason when a PDF has no text", async () => {
    mockFetch({
      ...signIn(),
      "POST /api/templates/extract": () =>
        problem(422, "Unprocessable Entity", "No text found; is this a scanned image?"),
    });
    const { user } = renderDialog();

    await user.upload(fileInput(), docx("scan.pdf"));

    expect(await screen.findByRole("alert")).toHaveTextContent("No text found; is this a scanned image?");
    expect(screen.getByRole("button", { name: /Choose a document/ })).toBeInTheDocument();
  });

  it("shows the server's reason for an unsupported file", async () => {
    mockFetch({
      ...signIn(),
      "POST /api/templates/extract": () => problem(415, "Unsupported Media Type", "Upload a .docx, .pdf or .txt file."),
    });
    const { user } = renderDialog();

    await user.upload(fileInput(), docx("intake.txt"));

    expect(await screen.findByRole("alert")).toHaveTextContent("Upload a .docx, .pdf or .txt file.");
  });

  it("refuses other file types before uploading", async () => {
    const fetch = mockFetch(signIn());
    renderDialog();

    fireEvent.change(fileInput(), { target: { files: [new File(["x"], "notes.rtf")] } });

    expect(await screen.findByRole("alert")).toHaveTextContent("Choose a Word document (.docx), a PDF or a text file.");
    expect(fetch.mock.calls.some(([url]) => String(url).includes("/extract"))).toBe(false);
  });

  it("will not continue while two fields share a label", async () => {
    mockFetch({
      ...signIn(),
      "POST /api/templates/extract": () =>
        json({ ...EXTRACTED, fields: [EXTRACTED.fields[0], { ...EXTRACTED.fields[1], label: "Reason for visit" }] }),
    });
    const { user } = renderDialog();

    await user.upload(fileInput(), docx());
    await screen.findByText(/2 fields found/);
    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(screen.getAllByText("Another field already has this label.")).toHaveLength(2);
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
  });
});
