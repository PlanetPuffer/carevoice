import { screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockFetch, problem } from "@/test/http";
import { renderRoutes, signIn } from "@/test/render";
import { ExportMenu } from "./ExportMenu";

function file(body: string, disposition: string | null) {
  const headers = new Headers({ "Content-Type": "application/pdf" });
  if (disposition) headers.set("Content-Disposition", disposition);
  return new Response(new Blob([body]), { status: 200, headers });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ExportMenu", () => {
  it("downloads the file under the name the server gives it, with the bearer token", async () => {
    URL.createObjectURL = vi.fn(() => "blob:report");
    URL.revokeObjectURL = vi.fn();
    const clicked: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this.download);
    });
    const fetch = mockFetch({
      ...signIn(),
      "GET /api/reports/30/export": (url) =>
        file(url.searchParams.get("format")!, 'attachment; filename="carevoice-maria-santos-soap-2026-03-02.pdf"'),
    });
    const { user } = renderRoutes([{ path: "/", element: <ExportMenu reportId={30} /> }]);

    await user.click(screen.getByRole("button", { name: "Export" }));
    await user.click(await screen.findByRole("menuitem", { name: "PDF document" }));

    await waitFor(() => expect(clicked).toEqual(["carevoice-maria-santos-soap-2026-03-02.pdf"]));
    const [url, init] = fetch.mock.calls.find(([u]) => String(u).includes("/export"))!;
    expect(String(url)).toBe("/api/reports/30/export?format=pdf");
    expect(new Headers(init!.headers).get("Authorization")).toBe("Bearer test-token");
  });

  it("explains a failed export", async () => {
    mockFetch({
      ...signIn(),
      "GET /api/reports/30/export": () => problem(500, "Internal Server Error", "Could not render the PDF."),
    });
    const { user } = renderRoutes([{ path: "/", element: <ExportMenu reportId={30} /> }]);

    await user.click(screen.getByRole("button", { name: "Export" }));
    await user.click(await screen.findByRole("menuitem", { name: "Word document (.docx)" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not render the PDF.");
  });
});
