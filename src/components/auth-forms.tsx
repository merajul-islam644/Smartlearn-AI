"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { api, RequestFailed } from "@/lib/client";
import { Button, Field, TextInput, cn } from "./ui";
import type { SafeUser } from "@/lib/types";

function PasswordInput({
  value,
  onChange,
  invalid,
  id,
  placeholder,
  autoComplete,
}: {
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  id: string;
  placeholder?: string;
  autoComplete?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <TextInput
        id={id}
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        invalid={invalid}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className="pr-11"
        required
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-[6px] text-faint transition-colors hover:text-ink"
      >
        {show ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
      </button>
    </div>
  );
}

function FormError({ message, hint }: { message?: string; hint?: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-[9px] border border-danger/40 bg-danger-soft px-3.5 py-2.5">
      <p className="text-[13px] font-semibold text-danger">{message}</p>
      {hint && <p className="mt-0.5 text-xs leading-snug text-danger/80">{hint}</p>}
    </div>
  );
}

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const fe: typeof fieldErrors = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fe.email = "Enter a valid email address.";
    if (password.length === 0) fe.password = "Enter your password.";
    setFieldErrors(fe);
    if (Object.keys(fe).length > 0) return;

    setBusy(true);
    try {
      await api.post<{ user: SafeUser }>("/api/auth/login", { email, password });
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      if (err instanceof RequestFailed) setError({ message: err.message, hint: err.apiError.hint });
      else setError({ message: "Something went wrong. Check your connection and try again." });
      setBusy(false);
    }
  };

  return (
    <div>
      <h1 className="text-[26px] font-bold tracking-tight text-ink">Welcome back</h1>
      <p className="mt-1.5 text-sm text-muted">Sign in to continue where you left off.</p>

      <form onSubmit={submit} className="mt-7 flex flex-col gap-4" noValidate>
        <FormError message={error?.message} hint={error?.hint} />
        <Field label="Email" htmlFor="email" error={fieldErrors.email} required>
          <TextInput
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            invalid={Boolean(fieldErrors.email)}
            placeholder="you@example.com"
          />
        </Field>
        <Field label="Password" htmlFor="password" error={fieldErrors.password} required>
          <PasswordInput id="password" value={password} onChange={setPassword} invalid={Boolean(fieldErrors.password)} autoComplete="current-password" />
        </Field>
        <div className="flex justify-end">
          <Link href="/forgot-password" className="text-[13px] font-semibold text-primary hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" loading={busy} className="mt-1 w-full">
          Sign in
        </Button>
      </form>

      <p className="mt-6 text-center text-[13px] text-muted">
        New to SmartLearn AI?{" "}
        <Link href="/signup" className="font-semibold text-primary hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}

export function SignupForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string; password?: string }>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const fe: typeof fieldErrors = {};
    if (name.trim().length < 2) fe.name = "Enter your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fe.email = "Enter a valid email address.";
    if (password.length < 8) fe.password = "Use at least 8 characters.";
    setFieldErrors(fe);
    if (Object.keys(fe).length > 0) return;

    setBusy(true);
    try {
      await api.post<{ user: SafeUser }>("/api/auth/signup", { name, email, password });
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      if (err instanceof RequestFailed) setError({ message: err.message, hint: err.apiError.hint });
      else setError({ message: "Something went wrong. Check your connection and try again." });
      setBusy(false);
    }
  };

  const strength = cn(
    "mt-1.5 h-1 w-full overflow-hidden rounded-full bg-surface-2",
  );

  return (
    <div>
      <h1 className="text-[26px] font-bold tracking-tight text-ink">Create your account</h1>
      <p className="mt-1.5 text-sm text-muted">Start turning any material into a study system.</p>

      <form onSubmit={submit} className="mt-7 flex flex-col gap-4" noValidate>
        <FormError message={error?.message} hint={error?.hint} />
        <Field label="Name" htmlFor="name" error={fieldErrors.name} required>
          <TextInput id="name" value={name} onChange={(e) => setName(e.target.value)} invalid={Boolean(fieldErrors.name)} placeholder="Alex Rivera" autoComplete="name" />
        </Field>
        <Field label="Email" htmlFor="s-email" error={fieldErrors.email} required>
          <TextInput id="s-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} invalid={Boolean(fieldErrors.email)} placeholder="you@example.com" />
        </Field>
        <Field label="Password" htmlFor="s-password" error={fieldErrors.password} hint="At least 8 characters." required>
          <PasswordInput id="s-password" value={password} onChange={setPassword} invalid={Boolean(fieldErrors.password)} autoComplete="new-password" />
          <div className={strength} aria-hidden>
            <div
              className={cn(
                "h-full rounded-full transition-all",
                password.length === 0 ? "w-0" : password.length < 8 ? "w-1/4 bg-danger" : password.length < 12 ? "w-2/4 bg-warning" : "w-full bg-success",
              )}
            />
          </div>
        </Field>
        <Button type="submit" size="lg" loading={busy} className="mt-1 w-full">
          Create account
        </Button>
      </form>

      <p className="mt-6 text-center text-[13px] text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [fieldError, setFieldError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFieldError("Enter a valid email address.");
      return;
    }
    setFieldError(undefined);
    setBusy(true);
    // Honest behavior: this deployment has no email service configured, so we
    // confirm receipt without claiming an email was sent.
    await new Promise((r) => setTimeout(r, 400));
    setBusy(false);
    setSent(true);
  };

  if (sent) {
    return (
      <div>
        <h1 className="text-[26px] font-bold tracking-tight text-ink">Check your email</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          If <span className="font-semibold text-ink">{email}</span> belongs to an account, a reset link is on
          its way.
        </p>
        <p className="mt-3 rounded-[9px] border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-[13px] leading-relaxed text-warning">
          Note: this deployment doesn’t have an email service configured, so no message can actually be
          delivered here. Contact your administrator to reset the account.
        </p>
        <Link href="/login" className="mt-6 inline-block text-[13px] font-semibold text-primary hover:underline">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-[26px] font-bold tracking-tight text-ink">Reset your password</h1>
      <p className="mt-1.5 text-sm text-muted">Enter the email you signed up with and we’ll send a reset link.</p>
      <form onSubmit={submit} className="mt-7 flex flex-col gap-4" noValidate>
        <Field label="Email" htmlFor="f-email" error={fieldError} required>
          <TextInput id="f-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} invalid={Boolean(fieldError)} placeholder="you@example.com" />
        </Field>
        <Button type="submit" size="lg" loading={busy} className="w-full">
          Send reset link
        </Button>
      </form>
      <p className="mt-6 text-center text-[13px] text-muted">
        Remembered it after all?{" "}
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
