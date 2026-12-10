import type { Metadata, Viewport } from "next";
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

/* Theme is applied before first paint to avoid a flash of the wrong theme. */
const themeScript = `
try {
  var pref = localStorage.getItem('sl-theme') || 'system';
  var dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  if (dark) document.documentElement.classList.add('dark');
} catch (e) {}
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
