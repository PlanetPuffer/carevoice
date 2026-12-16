import { Github, RotateCcw } from "lucide-react";
import { resetPreview } from "./transport";

const REPOSITORY = "https://github.com/PlanetPuffer/carevoice";

/** Says what the preview is, in normal flow so it never covers content. Beside the app's sidebar once signed in. */
export function PreviewBanner() {
  return (
    <aside
      aria-label="Preview"
      className="border-b border-primary/15 bg-primary-soft text-[13px] text-ink [body:has(#main)_&]:pl-[72px] lg:[body:has(#main)_&]:pl-64"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2 md:px-6">
        <p className="min-w-0 flex-1 basis-64">
          Preview: runs in your browser on sample data. Changes reset when you close the tab.
        </p>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={resetPreview}
            className="inline-flex items-center gap-1.5 rounded font-medium text-primary-strong underline-offset-2 hover:underline"
          >
            <RotateCcw aria-hidden="true" className="size-3.5" />
            Reset
          </button>
          <a
            href={REPOSITORY}
            className="inline-flex items-center gap-1.5 rounded font-medium text-primary-strong underline-offset-2 hover:underline"
          >
            <Github aria-hidden="true" className="size-3.5" />
            GitHub
          </a>
        </div>
      </div>
    </aside>
  );
}
