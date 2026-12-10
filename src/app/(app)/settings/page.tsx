"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Monitor, Moon, Sun } from "lucide-react";
import { api, RequestFailed } from "@/lib/client";
import { Button, Field, Select, TextInput, cn } from "@/components/ui";
import { ConfirmDialog, useToast } from "@/components/overlays";
import { PageContainer, PageHeader } from "@/components/shell";
import type { SafeUser, UserPreferences } from "@/lib/types";

export default function SettingsPage() {
  const router = useRouter();
  const { push } = useToast();
  const [user, setUser] = useState<SafeUser | null>(null);
  const [loadError, setLoadError] = useState(false);

  // Profile
  const [name, setName] = useState("");
  const [profileBusy, setProfileBusy] = useState(false);

  // Preferences
  const [prefs, setPrefs] = useState<UserPreferences | null>(null);
  const [prefsBusy, setPrefsBusy] = useState(false);

  // Password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordBusy, setPasswordBusy] = useState(false);

  // Delete account
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const deleteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    api
      .get<{ user: SafeUser }>("/api/auth/me")
      .then((res) => {
        setUser(res.user);
        setName(res.user.name);
        setPrefs(res.user.preferences);
      })
      .catch(() => setLoadError(true));
    return () => {
      if (deleteTimer.current) clearTimeout(deleteTimer.current);
    };
  }, []);

  if (loadError) {
    return (
      <PageContainer width="narrow">
        <div role="alert" className="rounded-card border border-line bg-surface p-8 text-center text-sm text-muted">
          Couldn’t load your settings. Refresh the page to try again.
        </div>
      </PageContainer>
    );
  }

  if (!user || !prefs) {
    return (
      <PageContainer width="narrow">
        <div className="py-20 text-center text-sm text-muted">Loading settings…</div>
      </PageContainer>
    );
  }

  /* ------------------------------- mutations ------------------------------- */

  const saveProfile = async () => {
    setProfileBusy(true);
    try {
      const res = await api.patch<{ user: SafeUser }>("/api/auth/me", { name });
      setUser(res.user);
      push("success", "Profile saved");
    } catch (err) {
      push("error", "Couldn’t save profile", err instanceof RequestFailed ? err.message : undefined);
    } finally {
      setProfileBusy(false);
    }
  };

  const updateTheme = async (theme: UserPreferences["theme"]) => {
    const next = { ...prefs, theme };
    setPrefs(next);
    applyTheme(theme);
    try {
      await api.patch("/api/auth/me", { preferences: { theme } });
    } catch {
      push("error", "Couldn’t save appearance", "The theme applies for this visit; it will sync when the server is reachable.");
    }
  };

  const savePrefs = async () => {
    setPrefsBusy(true);
    try {
      const res = await api.patch<{ user: SafeUser }>("/api/auth/me", { preferences: prefs });
      setPrefs(res.user.preferences);
      push("success", "Learning preferences saved");
    } catch (err) {
      push("error", "Couldn’t save preferences", err instanceof RequestFailed ? err.message : undefined);
    } finally {
      setPrefsBusy(false);
    }
  };

  const changePassword = async () => {
    setPasswordError(null);
    if (newPassword.length < 8) {
      setPasswordError("New passwords need at least 8 characters.");
      return;
    }
    setPasswordBusy(true);
    try {
      await api.patch("/api/auth/me", { currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      push("success", "Password updated");
    } catch (err) {
      setPasswordError(err instanceof RequestFailed ? err.message : "Couldn’t update the password.");
    } finally {
      setPasswordBusy(false);
    }
  };

  const deleteAccount = async () => {
    setDeleteBusy(true);
    try {
      await api.del("/api/auth/me");
      router.push("/signup");
    } catch {
      push("error", "Couldn’t delete the account", "Try again in a moment.");
      setDeleteBusy(false);
      setConfirmDelete(false);
    }
  };

  return (
    <PageContainer width="narrow">
      <PageHeader title="Settings" subtitle="Profile, learning preferences, notifications, appearance, and account." />

      <div className="flex flex-col gap-5">
        {/* Profile */}
        <section className="rounded-card border border-line bg-surface p-6 shadow-card" aria-labelledby="profile-heading">
          <h2 id="profile-heading" className="text-[15px] font-bold text-ink">Profile</h2>
          <div className="mt-4 flex flex-col gap-4">
            <Field label="Name" htmlFor="set-name">
              <TextInput id="set-name" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Email" htmlFor="set-email" hint="The email you sign in with.">
              <TextInput id="set-email" value={user.email} disabled />
            </Field>
            <div>
              <Button loading={profileBusy} onClick={saveProfile} disabled={name.trim().length < 2}>
                Save profile
              </Button>
            </div>
          </div>
        </section>

        {/* Learning preferences */}
        <section className="rounded-card border border-line bg-surface p-6 shadow-card" aria-labelledby="prefs-heading">
          <h2 id="prefs-heading" className="text-[15px] font-bold text-ink">Learning preferences</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Daily study goal" htmlFor="set-goal" hint="Minutes per day — used for reminders and progress framing.">
              <TextInput
                id="set-goal"
                type="number"
                min={5}
                max={480}
                value={prefs.dailyGoalMinutes}
                onChange={(e) => setPrefs({ ...prefs, dailyGoalMinutes: Number(e.target.value) })}
              />
            </Field>
            <Field label="Difficulty preference" htmlFor="set-diff" hint="Default difficulty when generating.">
              <Select
                id="set-diff"
                value={prefs.difficulty}
                onChange={(e) => setPrefs({ ...prefs, difficulty: e.target.value as UserPreferences["difficulty"] })}
              >
                <option value="match">Match source level</option>
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </Select>
            </Field>
            <Field label="Reminder time" htmlFor="set-reminder" hint="When review reminders would fire.">
              <TextInput
                id="set-reminder"
                type="time"
                value={prefs.reminderTime}
                onChange={(e) => setPrefs({ ...prefs, reminderTime: e.target.value })}
              />
            </Field>
            <Field label="Preferred language" htmlFor="set-lang">
              <Select
                id="set-lang"
                value={prefs.language}
                onChange={(e) => setPrefs({ ...prefs, language: e.target.value })}
              >
                <option value="auto">Auto (follow the source)</option>
                <option value="en">English</option>
                <option value="de">German</option>
                <option value="fr">French</option>
                <option value="es">Spanish</option>
              </Select>
            </Field>
          </div>
          <div className="mt-4">
            <Button variant="secondary" loading={prefsBusy} onClick={savePrefs}>
              Save preferences
            </Button>
          </div>
        </section>

        {/* Notifications */}
        <section className="rounded-card border border-line bg-surface p-6 shadow-card" aria-labelledby="notif-heading">
          <h2 id="notif-heading" className="text-[15px] font-bold text-ink">Notifications</h2>
          <div className="mt-4 flex flex-col gap-3">
            <Toggle
              label="Review reminders"
              desc="Nudge me when cards are due."
              checked={prefs.notifyReviews}
              onChange={(v) => setPrefs({ ...prefs, notifyReviews: v })}
            />
            <Toggle
              label="Learning-plan reminders"
              desc="Nudges about daily plan tasks (plans arrive in v1.2)."
              checked={prefs.notifyPlans}
              onChange={(v) => setPrefs({ ...prefs, notifyPlans: v })}
            />
            <Toggle
              label="Processing-complete notifications"
              desc="Tell me when a source has finished processing."
              checked={prefs.notifyProcessing}
              onChange={(v) => setPrefs({ ...prefs, notifyProcessing: v })}
            />
          </div>
          <div className="mt-4">
            <Button variant="secondary" loading={prefsBusy} onClick={savePrefs}>
              Save notifications
            </Button>
          </div>
        </section>

        {/* Appearance */}
        <section className="rounded-card border border-line bg-surface p-6 shadow-card" aria-labelledby="appearance-heading">
          <h2 id="appearance-heading" className="text-[15px] font-bold text-ink">Appearance</h2>
          <div className="mt-4 grid grid-cols-3 gap-2.5">
            {([
              { key: "light", label: "Light", icon: Sun },
              { key: "dark", label: "Dark", icon: Moon },
              { key: "system", label: "System", icon: Monitor },
            ] as const).map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => updateTheme(key)}
                aria-pressed={prefs.theme === key}
                className={cn(
                  "flex flex-col items-center gap-1.5 rounded-[10px] border px-3 py-3.5 text-[13px] font-semibold transition-colors",
                  prefs.theme === key
                    ? "border-primary bg-primary-soft text-primary"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                <Icon size={17} aria-hidden />
                {label}
              </button>
            ))}
          </div>
        </section>

        {/* Account */}
        <section className="rounded-card border border-line bg-surface p-6 shadow-card" aria-labelledby="account-heading">
          <h2 id="account-heading" className="text-[15px] font-bold text-ink">Account</h2>

          <div className="mt-4 flex flex-col gap-4">
            <div className="rounded-[10px] border border-line p-4">
              <p className="text-sm font-semibold text-ink">Change password</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Current password" htmlFor="cur-pass">
                  <TextInput id="cur-pass" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
                </Field>
                <Field label="New password" htmlFor="new-pass" hint="At least 8 characters.">
                  <TextInput id="new-pass" type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                </Field>
              </div>
              {passwordError && (
                <p role="alert" className="mt-2 text-xs text-danger">{passwordError}</p>
              )}
              <Button variant="secondary" size="sm" className="mt-3" loading={passwordBusy} onClick={changePassword} disabled={!currentPassword || !newPassword}>
                Update password
              </Button>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-ink">Export your data</p>
                <p className="mt-0.5 text-[13px] text-muted">
                  Download everything that belongs to you — sources, decks, notes, and review history — as JSON.
                </p>
              </div>
              <a href="/api/export" download>
                <Button variant="secondary" size="sm">
                  <Download size={14} aria-hidden />
                  Export data
                </Button>
              </a>
            </div>

            <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-danger">Delete account</p>
                <p className="mt-0.5 text-[13px] text-muted">
                  Removes your account and all sources, decks, notes, and history. This cannot be undone.
                </p>
              </div>
              <Button variant="danger-quiet" size="sm" onClick={() => setConfirmDelete(true)}>
                Delete my account
              </Button>
            </div>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={deleteAccount}
        busy={deleteBusy}
        title="Delete your account?"
        message="Everything you’ve created in SmartLearn AI — sources, decks, notes, and progress — will be permanently deleted."
        consequence="Consider exporting your data first. This action cannot be undone."
        confirmLabel="Delete account forever"
      />
    </PageContainer>
  );
}

function applyTheme(theme: UserPreferences["theme"]) {
  try {
    localStorage.setItem("sl-theme", theme);
  } catch {
    // storage unavailable
  }
  const dark =
    theme === "dark" ||
    (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

function Toggle({
  label,
  desc,
  checked,
  onChange,
}: {
  label: string;
  desc: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{label}</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-muted">{desc}</span>
      </span>
      <span
        className={cn(
          "relative mt-0.5 inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors",
          checked ? "bg-primary" : "bg-surface-2 border border-line",
        )}
        aria-hidden
      >
        <span
          className={cn(
            "absolute h-4.5 w-4.5 rounded-full bg-white shadow-sm transition-all",
            checked ? "left-[calc(100%-1.375rem)]" : "left-1",
          )}
        />
      </span>
      <input
        type="checkbox"
        className="sr-only"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}
