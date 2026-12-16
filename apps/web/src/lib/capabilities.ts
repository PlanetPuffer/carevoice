// What this build can do. The GitHub Pages preview runs without the CareVoice server, so it cannot transcribe
// audio, read uploaded documents or render export files.
const serverless = import.meta.env.MODE === "pages";

export const capabilities = {
  transcription: !serverless,
  templateImport: !serverless,
  export: !serverless,
};

export const FULL_APP_ONLY = "Available in the full app";

/** For a control this build cannot offer: it stays focusable, so the reason is reachable by hover and keyboard. */
export const unavailable = {
  "aria-disabled": true,
  title: FULL_APP_ONLY,
  className: "cursor-not-allowed opacity-60",
} as const;
