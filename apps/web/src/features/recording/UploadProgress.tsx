type UploadProgressProps = {
  progress: number;
  /** Shown once every byte is sent and the server is working on it. */
  sentLabel?: string;
  className?: string;
};

export function UploadProgress({ progress, sentLabel = "Saving…", className }: UploadProgressProps) {
  const percent = Math.round(progress * 100);
  const sent = percent >= 100;
  return (
    <div className={className}>
      <div className="flex items-center justify-between text-[13px]">
        <span className="font-medium text-ink">{sent ? sentLabel : "Uploading…"}</span>
        <span className="tabular text-muted">{percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-label="Upload progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/[0.08]"
      >
        <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
