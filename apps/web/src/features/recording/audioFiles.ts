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
const TYPE_BY_EXTENSION: Record<string, string> = {
  webm: "audio/webm",
  ogg: "audio/ogg",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  mp4: "audio/mp4",
  m4a: "audio/mp4",
};

const MAX_AUDIO_BYTES = 100 * 1024 * 1024;

export const AUDIO_ACCEPT = [...Object.keys(ACCEPTED), ...[...EXTENSIONS].map((ext) => `.${ext}`)].join(",");

const FORMATS = "webm, ogg, mp3, wav, mp4 or m4a";

export const AUDIO_HINT = `${FORMATS}, up to 100 MB`;

export function extensionFor(type: string) {
  return ACCEPTED[type.split(";")[0]]?.[0] ?? "webm";
}

function baseType(file: File) {
  return file.type.split(";")[0].trim().toLowerCase();
}

/**
 * The type to send the file as: its own when the API accepts it, otherwise the one its extension
 * implies, since some systems give audio files an empty or generic type. Null if neither is known.
 */
function uploadType(file: File): string | null {
  const dot = file.name.lastIndexOf(".");
  const ext = dot >= 0 ? file.name.slice(dot + 1).toLowerCase() : "";
  const type = baseType(file);
  if (ACCEPTED[type]) return ext && !EXTENSIONS.has(ext) ? null : type;
  return TYPE_BY_EXTENSION[ext] ?? null;
}

/** A reason the API would refuse this file, or null if it looks acceptable. */
export function audioFileProblem(file: File): string | null {
  if (!uploadType(file)) return `${file.name} is not a supported audio file. Use ${FORMATS}.`;
  if (file.size === 0) return `${file.name} is empty.`;
  if (file.size > MAX_AUDIO_BYTES) return `${file.name} is larger than 100 MB.`;
  return null;
}

/** The file with the content type the API expects; call after audioFileProblem returns null. */
export function asUploadable(file: File): File {
  const type = uploadType(file);
  return type && type !== baseType(file) ? new File([file], file.name, { type }) : file;
}
