// The one place that knows which build this is. The GitHub Pages build (Vite mode "pages") runs on sample data in
// the browser, without the CareVoice server.
export const preview = import.meta.env.MODE === "pages";

/** Where the app keeps what it remembers. The preview forgets everything when the tab closes. */
export const storage: Storage = preview ? sessionStorage : localStorage;

/** What this build can do. Without the server there is no transcription, document reading, file export or AI. */
export const capabilities = {
  transcription: !preview,
  templateImport: !preview,
  export: !preview,
  /** Notes are written from the transcript; the preview shows notes written in advance for its sample visits. */
  liveNotes: !preview,
};

export const FULL_APP_ONLY = "Available in the full app";
export const SAMPLE_NOTE = "Sample note: the preview uses pre-written output. The full app generates it from the transcript.";
