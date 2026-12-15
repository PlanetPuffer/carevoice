import { screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { REPORT, SIGNED_REPORT } from "@/test/fixtures";
import { json, mockFetch } from "@/test/http";
import { renderRoutes, signIn } from "@/test/render";
import { SignDialog } from "./SignDialog";

function renderDialog(props: Partial<Parameters<typeof SignDialog>[0]> = {}) {
  const onOpenChange = vi.fn();
  const view = renderRoutes([
    { path: "/", element: <SignDialog report={REPORT} open onOpenChange={onOpenChange} {...props} /> },
  ]);
  return { ...view, onOpenChange };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SignDialog", () => {
  it("enables Sign only once the doctor confirms the review", async () => {
    const fetch = mockFetch({ ...signIn(), "POST /api/reports/30/sign": () => json(SIGNED_REPORT) });
    const { user, onOpenChange } = renderDialog();

    const sign = screen.getByRole("button", { name: "Sign report" });
    expect(sign).toBeDisabled();
    expect(screen.getByRole("dialog")).toHaveTextContent("1 section with no source cited");

    await user.click(screen.getByRole("checkbox", { name: /I have reviewed this report/ }));
    expect(sign).toBeEnabled();
    await user.click(sign);

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(fetch.mock.calls.some(([url, init]) => String(url).endsWith("/reports/30/sign") && init?.method === "POST")).toBe(true);
  });

  it("waits for unsaved edits before signing", () => {
    mockFetch(signIn());
    renderDialog({ unsaved: ["Plan"] });

    expect(screen.getByRole("alert")).toHaveTextContent("Save or cancel your changes to Plan before signing.");
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign report" })).toBeDisabled();
  });
});
