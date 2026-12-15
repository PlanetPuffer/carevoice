import { FileText, Mic, PenLine } from "lucide-react";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/Logo";

const FEATURES = [
  { icon: Mic, text: "Record in the room or upload audio. Speakers are labelled for you." },
  { icon: FileText, text: "Any template, filled in with the transcript lines behind every sentence." },
  { icon: PenLine, text: "Review, sign and export to PDF or Word in a click." },
];

const BARS = [5, 9, 14, 8, 18, 12, 22, 15, 10, 19, 13, 7, 16, 11, 6, 12, 17, 9, 5, 8];

function TranscriptVignette() {
  return (
    <div aria-hidden="true" className="relative rounded-lg border border-white/10 bg-ink-raised/80 p-5 shadow-pop">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-xs font-medium text-white/70">
          <span className="size-2 rounded-full bg-accent shadow-[0_0_0_4px_rgb(79_209_181/0.18)]" />
          Recording
          <span className="tabular text-white/50">04:12</span>
        </span>
        <span className="flex h-6 items-center gap-[3px]">
          {BARS.map((h, i) => (
            <span key={i} className="w-[3px] rounded-full bg-accent/80" style={{ height: h }} />
          ))}
        </span>
      </div>

      <div className="mt-5 space-y-3 text-[13px] leading-relaxed">
        <p className="text-white/60">
          <span className="mr-2 text-[11px] font-semibold uppercase tracking-wider text-white/45">Doctor</span>
          What brings you in today?
        </p>
        <p className="rounded-md bg-accent/10 px-3 py-2 text-white/90 ring-1 ring-inset ring-accent/30">
          <span className="mr-2 text-[11px] font-semibold uppercase tracking-wider text-accent">Patient</span>
          This cough has been going on for about two weeks, and it&rsquo;s worse at night.
        </p>
      </div>

      <div className="mt-5 rounded-md bg-white p-4 text-ink">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">Subjective</span>
          <span className="text-[11px] font-medium text-primary-strong">1 source</span>
        </div>
        <p className="mt-1.5 text-[13px] leading-relaxed">
          <mark className="rounded-sm bg-primary-soft px-0.5 text-ink">Two-week history of cough, worse at night.</mark>{" "}
          No fever reported.
        </p>
      </div>
    </div>
  );
}

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen bg-card">
      <aside className="relative hidden w-[46%] max-w-[640px] overflow-hidden bg-ink text-white lg:flex lg:flex-col">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-40 -top-40 size-[480px] rounded-full bg-primary/25 blur-3xl"
        />
        <div className="relative flex flex-1 flex-col px-12 py-10 xl:px-16">
          <Logo tone="inverse" size={34} />

          <div className="my-auto max-w-[460px] py-12">
            <h1 className="font-display text-[44px] font-medium leading-[1.08] tracking-tight">
              Listen to the patient. We&rsquo;ll write it down.
            </h1>
            <p className="mt-5 text-[15px] leading-relaxed text-white/70">
              CareVoice turns a recorded visit into a structured clinical note you can check line by line.
            </p>

            <div className="mt-10">
              <TranscriptVignette />
            </div>

            <ul className="mt-10 space-y-4">
              {FEATURES.map(({ icon: Icon, text }) => (
                <li key={text} className="flex gap-3 text-sm leading-relaxed text-white/80">
                  <Icon className="mt-0.5 size-[18px] shrink-0 text-accent" aria-hidden="true" />
                  {text}
                </li>
              ))}
            </ul>
          </div>

          <p className="text-xs text-white/50">Demo software. Use fictional patient details only.</p>
        </div>
      </aside>

      <main className="flex flex-1 flex-col px-6 py-10 sm:px-12">
        <Logo size={30} className="lg:hidden" />
        <div className="mx-auto my-auto w-full max-w-[380px] py-10">{children}</div>
      </main>
    </div>
  );
}
