import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Field } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { AuthLayout } from "./AuthLayout";

type Form = { name: string; specialty: string; email: string; password: string };
type Errors = Partial<Record<keyof Form, string>>;

export function RegisterPage() {
  useDocumentTitle("Create an account");
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState<Form>({ name: "", specialty: "", email: "", password: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const set = (key: keyof Form) => (event: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: event.target.value }));

  function validate(): Errors {
    const next: Errors = {};
    if (!form.name.trim()) next.name = "Enter your name.";
    if (!form.specialty.trim()) next.specialty = "Enter your specialty.";
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) next.email = "Enter a valid email address.";
    if (form.password.length < 8) next.password = "Use at least 8 characters.";
    return next;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      await register({ ...form, name: form.name.trim(), specialty: form.specialty.trim(), email: form.email.trim() });
      navigate("/", { replace: true });
    } catch (e) {
      setSubmitting(false);
      if (e instanceof ApiError && e.status === 409) {
        setErrors({ email: e.detail });
      } else if (e instanceof ApiError && Object.keys(e.errors).length > 0) {
        setErrors(e.errors as Errors);
      } else {
        setFormError(e instanceof ApiError && e.detail ? e.detail : "Could not create the account. Try again.");
      }
    }
  }

  return (
    <AuthLayout>
      <h1 className="font-display text-[32px] font-medium tracking-tight">Create an account</h1>
      <p className="mt-2 text-[15px] text-muted">Your patients and notes stay private to your account.</p>

      <form onSubmit={onSubmit} noValidate className="mt-8 grid gap-4">
        <Field id="name" label="Full name" error={errors.name}>
          {(props) => <Input {...props} autoComplete="name" placeholder="Dr. Jordan Lee" value={form.name} onChange={set("name")} />}
        </Field>
        <Field id="specialty" label="Specialty" error={errors.specialty}>
          {(props) => <Input {...props} placeholder="Family Medicine" value={form.specialty} onChange={set("specialty")} />}
        </Field>
        <Field id="email" label="Email" error={errors.email}>
          {(props) => <Input {...props} type="email" autoComplete="email" value={form.email} onChange={set("email")} />}
        </Field>
        <Field id="password" label="Password" error={errors.password} hint="At least 8 characters.">
          {(props) => (
            <Input {...props} type="password" autoComplete="new-password" value={form.password} onChange={set("password")} />
          )}
        </Field>

        {formError && (
          <p role="alert" className="rounded-md bg-warn-soft px-3 py-2.5 text-sm text-warn-ink">
            {formError}
          </p>
        )}

        <Button type="submit" size="lg" className="mt-1 w-full" disabled={submitting}>
          {submitting ? "Creating account…" : "Create account"}
        </Button>
      </form>

      <p className="mt-10 text-sm text-muted">
        Already have an account?{" "}
        <Link to="/login" className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
