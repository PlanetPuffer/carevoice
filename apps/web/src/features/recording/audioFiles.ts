// Mirrors what POST /api/encounters/{id}/recordings accepts; the API stays the source of truth.
const ACCEPTED: Record<string, string[]> = {
  "audio/webm": ["webm"],
  "audio/ogg": ["ogg"],
  "audio/mpeg": ["mp3"],
  "audio/wav": ["wav"],
  "audio/x-wav": ["wav"],
  "audio/mp4": ["mp4", "m4a"],
  "audio/x-m4a": ["m4a", "mp4"],
};
const EXTENSIONS = new Set(Object.values(ACCEPTED).flat());

export const MAX_AUDIO_BYTES = 100 * 1024 * 1024;

export const AUDIO_ACCEPT = [...Object.keys(ACCEPTED), ...[...EXTENSIONS].map((ext) => `.${ext}`)].join(",");

const FORMATS = "webm, ogg, mp3, wav, mp4 or m4a";

export const AUDIO_HINT = `${FORMATS}, up to 100 MB`;

export function extensionFor(type: string) {
  return ACCEPTED[type.split(";")[0]]?.[0] ?? "webm";
}

/** A reason the API would refuse this file, or null if it looks acceptable. */
export function audioFileProblem(file: File): string | null {
  const type = file.type.split(";")[0].toLowerCase();
  const dot = file.name.lastIndexOf(".");
  const ext = dot >= 0 ? file.name.slice(dot + 1).toLowerCase() : "";
  if (!ACCEPTED[type] || (ext && !EXTENSIONS.has(ext))) {
    return `${file.name} is not a supported audio file. Use ${FORMATS}.`;
  }
  if (file.size === 0) return `${file.name} is empty.`;
  if (file.size > MAX_AUDIO_BYTES) return `${file.name} is larger than 100 MB.`;
  return null;
}
