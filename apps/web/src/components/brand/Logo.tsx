import { cn } from "@/lib/utils";

type LogoProps = {
  className?: string;
  /** "inverse" is for dark backgrounds such as the sidebar. */
  tone?: "default" | "inverse";
  wordmark?: boolean;
  size?: number;
};

export function Logo({ className, tone = "default", wordmark = true, size = 32 }: LogoProps) {
  const bubble = tone === "inverse" ? "var(--accent)" : "var(--primary)";
  const bars = tone === "inverse" ? "var(--ink)" : "#FFFFFF";

  return (
    <span role="img" aria-label="CareVoice" className={cn("inline-flex items-center gap-2.5", className)}>
      <svg aria-hidden="true" viewBox="0 0 32 32" width={size} height={size} fill="none" className="shrink-0">
        <rect x="3" y="3" width="26" height="18.5" rx="7" fill={bubble} />
        <path d="M8.25 19h3.5v4.25H16v3.5h-4.25V31h-3.5v-4.25H4v-3.5h4.25z" fill={bubble} />
        <g fill={bars}>
          <rect x="9.6" y="9.25" width="2.8" height="6" rx="1.4" />
          <rect x="14.6" y="6.75" width="2.8" height="11" rx="1.4" />
          <rect x="19.6" y="8.25" width="2.8" height="8" rx="1.4" />
        </g>
      </svg>
      {wordmark && (
        <span
          aria-hidden="true"
          className={cn(
            "font-display font-semibold tracking-tight",
            tone === "inverse" ? "text-white" : "text-ink",
          )}
          style={{ fontSize: size * 0.66 }}
        >
          CareVoice
        </span>
      )}
    </span>
  );
}
