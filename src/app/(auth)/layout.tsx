import { LogoMark } from "@/components/shell";

/* Split auth layout (spec §6.1): quiet product statement on the left,
 * focused form on the right; single column on mobile. */

const POINTS = [
  {
    title: "Bring your material",
    body: "A website, a PDF, or your own notes — SmartLearn AI finds the knowledge that matters.",
  },
  {
    title: "Get a study system",
    body: "Flashcards, structured notes, and spaced-repetition review — built from your sources, editable by you.",
  },
  {
    title: "See retention, not guesswork",
    body: "Review scheduling and progress insights show what’s sticking and what needs another pass.",
  },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <aside className="relative hidden w-[46%] flex-col justify-between overflow-hidden bg-primary p-10 lg:flex xl:p-14">
        {/* Layered flashcards motif — quiet, geometric, on-brand */}
        <svg className="absolute -right-16 -top-16 opacity-25" width="420" height="420" viewBox="0 0 420 420" fill="none" aria-hidden>
          <rect x="60" y="80" width="240" height="160" rx="18" fill="#fff" />
          <rect x="110" y="140" width="240" height="160" rx="18" fill="#fff" opacity="0.55" />
          <rect x="160" y="200" width="240" height="160" rx="18" fill="#fff" opacity="0.3" />
        </svg>

        <div className="relative flex items-center gap-2.5 text-white">
          <span className="rounded-[8px] bg-white/15 p-1.5 backdrop-blur-sm">
            <LogoMark size={26} />
          </span>
          <span className="text-[15px] font-bold tracking-tight">SmartLearn AI</span>
        </div>

        <div className="relative max-w-md">
          <h2 className="text-[30px] font-bold leading-tight tracking-tight text-white xl:text-[34px]">
            Bring your learning material. Get a complete study system.
          </h2>
          <ul className="mt-8 flex flex-col gap-5">
            {POINTS.map((p) => (
              <li key={p.title} className="flex gap-3.5">
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-accent" aria-hidden />
                <div>
                  <p className="text-[15px] font-semibold text-white">{p.title}</p>
                  <p className="mt-0.5 text-[13.5px] leading-relaxed text-white/75">{p.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-[12.5px] text-white/60">
          A focused learning workspace — not another chat window.
        </p>
      </aside>

      <main className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <LogoMark />
            <span className="text-[15px] font-bold tracking-tight text-ink">
              SmartLearn<span className="text-primary"> AI</span>
            </span>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
