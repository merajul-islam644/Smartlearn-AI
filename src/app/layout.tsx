import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Inter } from "next/font/google";
import { ToastProvider } from "@/components/overlays";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: { default: "SmartLearn AI", template: "%s · SmartLearn AI" },
  description:
    "Turn learning materials into structured, active-recall study experiences — flashcards, notes, and spaced repetition.",
};

export const viewport: Viewport = {
  themeColor: "#5b5ce2",
  width: "device-width",
  initialScale: 1,
};

/* Theme persistence, in order of authority:
 * 1. The `sl-theme` cookie — set by applyTheme() whenever the learner toggles.
 *    The server reads it here, so SSR HTML already carries the right theme and
 *    a refresh can never flash back to light.
 * 2. localStorage via the inline script — covers "system" preference and any
 *    visitor whose cookie wasn't set yet (first toggle writes both). */
const themeScript = `
try {
  var pref = localStorage.getItem('sl-theme') || 'system';
  var dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  if (dark) document.documentElement.classList.add('dark');
} catch (e) {}
`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const themeCookie = cookieStore.get("sl-theme")?.value;
  const dark = themeCookie === "dark";

  return (
    <html
      lang="en"
      className={`${inter.variable}${dark ? " dark" : ""}`}
      suppressHydrationWarning
    >
      <body>
        {!dark && <script dangerouslySetInnerHTML={{ __html: themeScript }} />}
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
