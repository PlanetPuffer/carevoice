import { ArrowRight } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, type Location } from "react-router-dom";
import { Field } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { initials } from "@/lib/format";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { AuthLayout } from "./AuthLayout";
import { DEMO_DOCTORS, DEMO_PASSWORD } from "./demoDoctors";

export function LoginPage() {
  useDocumentTitle("Sign in");
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const submitRef = useRef<HTMLButtonElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as { from?: Location } | null)?.from;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(from ? `${from.pathname}${from.search}` : "/", { replace: true });
    } catch (e) {
      setError(e instanceof ApiError && e.detail ? e.detail : "Sign-in failed. Try again.");
      setSubmitting(false);
    }
  }

  function fillDemo(demoEmail: string) {
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD);
    setError(null);
    submitRef.current?.focus();
  }

  return (
    <AuthLayout>
      <h1 className="font-display text-[32px] font-medium tracking-tight">Sign in</h1>
      <p className="mt-2 text-[15px] text-muted">Welcome back. Pick up where you left off.</p>

      <form onSubmit={onSubmit} className="mt-8 grid gap-4">
        <Field id="email" label="Email">
          {(props) => (
            <Input
              {...props}
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
        </Field>
        <Field id="password" label="Password">
          {(props) => (
            <Input
              {...props}
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>

        {error && (
          <p role="alert" className="rounded-md bg-warn-soft px-3 py-2.5 text-sm text-warn-ink">
            {error}
          </p>
        )}

        <Button ref={submitRef} type="submit" size="lg" className="mt-1 w-full" disabled={submitting}>
          {submitting ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      <section aria-labelledby="demo-heading" className="mt-10">
        <div className="flex items-center gap-3">
          <span className="h-px flex-1 bg-border" />
          <h2 id="demo-heading" className="text-xs font-medium uppercase tracking-wider text-muted">
            Try a demo doctor
          </h2>
          <span className="h-px flex-1 bg-border" />
        </div>
        <ul className="mt-4 grid gap-2">
          {DEMO_DOCTORS.map((doctor) => (
            <li key={doctor.email}>
              <button
                type="button"
                onClick={() => fillDemo(doctor.email)}
                aria-label={`Use ${doctor.name}, ${doctor.specialty}`}
                aria-pressed={email === doctor.email}
                className="group flex w-full items-center gap-3 rounded-md border bg-card px-3 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary-soft/40 aria-pressed:border-primary aria-pressed:bg-primary-soft/60"
              >
                <span
                  aria-hidden="true"
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold text-white"
                >
                  {initials(doctor.name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{doctor.name}</span>
                  <span className="block text-xs text-muted">{doctor.specialty}</span>
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className="size-4 text-muted opacity-0 transition-opacity group-hover:opacity-100 group-aria-pressed:opacity-100"
                />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-10 text-sm text-muted">
        New to CareVoice?{" "}
        <Link to="/register" className="font-medium text-primary hover:underline">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
