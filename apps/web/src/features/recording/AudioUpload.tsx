import { FileAudio } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { asUploadable, AUDIO_ACCEPT, AUDIO_HINT, audioFileProblem } from "./audioFiles";
import { UploadProgress } from "./UploadProgress";
import { useUploadRecording } from "./useUploadRecording";

export function AudioUpload({ encounterId }: { encounterId: number }) {
  const input = useRef<HTMLInputElement>(null);
  const upload = useUploadRecording(encounterId);
  const [dragging, setDragging] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  function choose(file: File | undefined) {
    if (!file || upload.isPending) return;
    upload.reset();
    const found = audioFileProblem(file);
    setProblem(found);
    if (!found) upload.mutate({ file: asUploadable(file), filename: file.name });
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    choose(event.dataTransfer.files[0]);
  }

  const error =
    problem ??
    (upload.isError
      ? upload.error instanceof ApiError && upload.error.detail
        ? upload.error.detail
        : "The upload failed. Try again."
      : null);

  return (
    <div className="px-5 pb-5">
      <input
        ref={input}
        type="file"
        accept={AUDIO_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          choose(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {upload.isPending ? (
        <div className="rounded-md border px-4 py-4">
          <UploadProgress progress={upload.progress} />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          aria-describedby={error ? "audio-upload-error" : "audio-upload-hint"}
          className={cn(
            "flex w-full items-center gap-3 rounded-md border border-dashed px-4 py-3.5 text-left transition-colors",
            dragging ? "border-primary bg-primary-soft" : "hover:border-ink/25 hover:bg-surface",
          )}
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ink/[0.05] text-ink/70">
            <FileAudio aria-hidden="true" className="size-[18px]" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-medium text-ink">
              {dragging ? "Drop to upload" : "Upload an audio file"}
            </span>
            <span id="audio-upload-hint" className="block text-[12px] text-muted">
              Drop it here or browse. {AUDIO_HINT}
            </span>
          </span>
        </button>
      )}
      {error && (
        <p id="audio-upload-error" role="alert" className="mt-2 text-[13px] text-warn-ink">
          {error}
        </p>
      )}
    </div>
  );
}
