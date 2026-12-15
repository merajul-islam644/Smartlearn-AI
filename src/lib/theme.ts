"use client";

/* Theme helpers shared by the Settings → Appearance section and the topbar
 * theme toggle. Preference lives in localStorage ('sl-theme'), applied to
 * <html class="dark">; the Settings page additionally syncs it to the server. */

export type ThemePref = "light" | "dark" | "system";

export function getStoredTheme(): ThemePref {
  try {
    const pref = localStorage.getItem("sl-theme");
    return pref === "light" || pref === "dark" || pref === "system" ? pref : "system";
  } catch {
    return "system";
  }
}

export function systemPrefersDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function applyTheme(theme: ThemePref): void {
  try {
    localStorage.setItem("sl-theme", theme);
  } catch {
    // storage unavailable
  }
  // Also mirror into a cookie: the server reads it during SSR so a refresh
  // renders the right theme even if localStorage is unavailable or blocked
  // (e.g. strict browser settings, or accessing over a LAN IP).
  try {
    document.cookie = `sl-theme=${theme}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    // cookie unavailable
  }
  const dark = theme === "dark" || (theme === "system" && systemPrefersDark());
  document.documentElement.classList.toggle("dark", dark);
}
