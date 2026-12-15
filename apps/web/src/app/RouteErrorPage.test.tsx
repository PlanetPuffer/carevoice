import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderRoutes } from "@/test/render";
import { RouteErrorPage } from "./RouteErrorPage";

const original = window.location;

function stubReload() {
  const reload = vi.fn();
  Object.defineProperty(window, "location", { configurable: true, value: { ...original, reload } });
  return reload;
}

afterEach(() => {
  Object.defineProperty(window, "location", { configurable: true, value: original });
});

describe("RouteErrorPage", () => {
  it("offers a reload when a screen's code is gone after a deploy", async () => {
    const reload = stubReload();
    const { user } = renderRoutes([
      {
        path: "/",
        errorElement: <RouteErrorPage />,
        lazy: () =>
          Promise.reject(new TypeError("Failed to fetch dynamically imported module: /assets/ReportEditorPage-old.js")),
      },
    ]);

    expect(await screen.findByRole("heading", { name: "CareVoice was updated" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reload" }));
    expect(reload).toHaveBeenCalled();
  });

  it("falls back to a general message for other errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    function Broken(): never {
      throw new Error("boom");
    }
    renderRoutes([{ path: "/", errorElement: <RouteErrorPage />, Component: Broken }]);

    expect(await screen.findByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});
