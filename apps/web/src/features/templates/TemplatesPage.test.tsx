import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { json, mockFetch } from "@/test/http";
import { renderRoutes, signIn } from "@/test/render";
import type { Template } from "@/lib/types";
import { TemplatesPage } from "./TemplatesPage";

const field = (label: string) => ({
  key: label.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
  label,
  instructions: "",
  kind: "TEXT" as const,
});

const SOAP: Template = {
  id: 2,
  name: "SOAP",
  description: "Subjective, Objective, Assessment, Plan.",
  builtIn: true,
  sourceFilename: null,
  fields: ["Subjective", "Objective", "Assessment", "Plan"].map(field),
};
const HEAD_TO_TOE: Template = {
  id: 4,
  name: "Head-to-Toe assessment",
  description: "",
  builtIn: true,
  sourceFilename: null,
  fields: ["Neurological", "HEENT", "Respiratory", "Cardiac", "Abdomen", "Skin"].map(field),
};
const INTAKE: Template = {
  id: 9,
  name: "Clinic intake",
  description: "",
  builtIn: false,
  sourceFilename: "intake.docx",
  fields: ["Reason for visit"].map(field),
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("TemplatesPage", () => {
  it("shows built-in and own templates with their fields", async () => {
    mockFetch({ ...signIn(), "GET /api/templates": () => json([SOAP, HEAD_TO_TOE, INTAKE]) });
    renderRoutes([{ path: "/", element: <TemplatesPage /> }]);

    const builtIn = within(await screen.findByRole("region", { name: "Built-in" }));
    const soap = builtIn.getByRole("button", { name: /^SOAP/ });
    expect(soap).toHaveTextContent("Built-in · 4 fields");
    expect(soap).toHaveTextContent("Subjective · Objective · Assessment · Plan");
    expect(builtIn.getByRole("button", { name: /Head-to-Toe/ })).toHaveTextContent("· +2 more");
    const own = within(screen.getByRole("region", { name: "Your templates" }));
    expect(own.getByRole("button", { name: /Clinic intake/ })).toHaveTextContent("From intake.docx · 1 field");
  });

  it("keeps built-ins read-only but lets the doctor copy one", async () => {
    let posted: Template | null = null;
    mockFetch({
      ...signIn(),
      "GET /api/templates": () => json([SOAP]),
      "POST /api/templates": (_url, init) => {
        posted = JSON.parse(String(init.body));
        return json({ ...posted, id: 10, builtIn: false }, 201);
      },
    });
    const { user } = renderRoutes([{ path: "/", element: <TemplatesPage /> }]);

    await user.click(await screen.findByRole("button", { name: /^SOAP/ }));
    const details = screen.getByRole("dialog", { name: "SOAP" });
    expect(details).toHaveTextContent("Built-in templates can't be changed.");
    expect(within(details).queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(within(details).queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();

    await user.click(within(details).getByRole("button", { name: "Make a copy" }));
    const editor = screen.getByRole("dialog", { name: "Copy template" });
    expect(within(editor).getByLabelText("Name")).toHaveValue("SOAP (copy)");
    await user.click(within(editor).getByRole("button", { name: "Save template" }));

    await waitFor(() => expect(posted).not.toBeNull());
    expect(posted).toMatchObject({ name: "SOAP (copy)", fields: SOAP.fields, sourceFilename: null });
  });

  it("starts a template from scratch", async () => {
    let posted: Template | null = null;
    mockFetch({
      ...signIn(),
      "GET /api/templates": () => json([SOAP]),
      "POST /api/templates": (_url, init) => {
        posted = JSON.parse(String(init.body));
        return json({ ...posted, id: 11, builtIn: false }, 201);
      },
    });
    const { user } = renderRoutes([{ path: "/", element: <TemplatesPage /> }]);

    await user.click(await screen.findByRole("button", { name: "Start from scratch" }));
    const editor = screen.getByRole("dialog", { name: "New template" });
    await user.click(within(editor).getByRole("button", { name: "Save template" }));
    expect(within(editor).getByText("Give the template a name.")).toBeInTheDocument();
    expect(within(editor).getByText("Give this field a label.")).toBeInTheDocument();

    await user.type(within(editor).getByLabelText("Name"), "Wound check");
    await user.type(within(editor).getByLabelText("Label"), "Wound appearance");
    await user.click(within(editor).getByRole("button", { name: "Save template" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(posted).toEqual({
      name: "Wound check",
      description: "",
      sourceFilename: null,
      fields: [{ key: "wound_appearance", label: "Wound appearance", instructions: "", kind: "TEXT" }],
    });
  });

  it("deletes an own template after asking", async () => {
    let templates = [SOAP, INTAKE];
    const fetch = mockFetch({
      ...signIn(),
      "GET /api/templates": () => json(templates),
      "DELETE /api/templates/9": () => {
        templates = [SOAP];
        return new Response(null, { status: 204 });
      },
    });
    const { user } = renderRoutes([{ path: "/", element: <TemplatesPage /> }]);

    await user.click(await screen.findByRole("button", { name: /Clinic intake/ }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Delete template" }));

    expect(await screen.findByText(/Upload a form you already use/)).toBeInTheDocument();
    expect(fetch.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(true);
  });
});
