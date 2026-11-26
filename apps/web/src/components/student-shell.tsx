import { Link } from "@tanstack/react-router";
import { AudioLines, BookOpenText, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { z } from "zod";
import { cn } from "@/lib/utils.ts";
import { BrandMark, SkipLink } from "./brand.tsx";

export const PROFILES = ["screen-reader", "simplified"] as const;

export type Profile = (typeof PROFILES)[number];

// The reading profile travels in the query string, so it survives moving between catalogue and deck.
export const profileSearch = z.object({
  profile: z.enum(PROFILES).catch("screen-reader"),
  preview: z.literal("1").optional().catch(undefined),
});

const PROFILE_NAME: Record<Profile, string> = {
  "screen-reader": "Pembaca layar",
  simplified: "Sederhana",
};

const PROFILE_ICON = { "screen-reader": AudioLines, simplified: BookOpenText };

const TEXT_SCALES = [
  { id: "normal", label: "Normal", cls: "" },
  { id: "large", label: "Besar", cls: "text-[1.1875rem] leading-relaxed" },
  { id: "xlarge", label: "Sangat besar", cls: "text-[1.375rem] leading-relaxed" },
] as const;

type TextScale = (typeof TEXT_SCALES)[number]["id"];

const THEMES = [
  { id: "system", label: "Sistem" },
  { id: "light", label: "Terang" },
  { id: "dark", label: "Gelap" },
  { id: "high-contrast", label: "Kontras tinggi" },
] as const;

type StudentTheme = (typeof THEMES)[number]["id"];

const SCALE_KEY = "samata-student-scale";
const THEME_KEY = "samata-student-theme";

function readStored<T extends string>(key: string, valid: readonly T[], fallback: T): T {
  try {
    const raw = globalThis.localStorage?.getItem(key);

    return valid.find((v) => v === raw) ?? fallback;
  } catch {
    return fallback;
  }
}

export const isStudentPath = (path: string) =>
  path === "/materi" || /^\/decks\/\w+\/student$/.test(path);

function ReadingPrefs({
  scale,
  theme,
  onScale,
  onTheme,
}: {
  scale: TextScale;
  theme: StudentTheme;
  onScale: (next: TextScale) => void;
  onTheme: (next: StudentTheme) => void;
}) {
  return (
    <details className="border-b border-rule bg-band/60">
      <summary className="mx-auto flex max-w-3xl cursor-pointer list-none items-center gap-2 px-4 py-2.5 text-sm font-bold text-green sm:px-6">
        <SlidersHorizontal aria-hidden="true" className="size-4 shrink-0" />
        Pengaturan bacaan (ukuran teks &amp; kontras)
      </summary>
      <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-6 gap-y-3 border-t border-rule px-4 py-3 text-sm sm:px-6">
        <div role="group" aria-label="Ukuran teks" className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-ink">Ukuran teks</span>
          <span className="inline-flex flex-wrap rounded-md border border-rule-strong bg-sheet p-0.5">
            {TEXT_SCALES.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={scale === s.id}
                onClick={() => onScale(s.id)}
                className={cn(
                  "min-h-9 cursor-pointer rounded-sm px-2.5 font-bold",
                  scale === s.id ? "bg-green text-on-green" : "text-green hover:bg-band",
                )}
              >
                {s.label}
              </button>
            ))}
          </span>
        </div>

        <div
          role="group"
          aria-label="Tampilan warna dan kontras"
          className="flex flex-wrap items-center gap-2"
        >
          <span className="font-bold text-ink">Kontras</span>
          <span className="inline-flex flex-wrap rounded-md border border-rule-strong bg-sheet p-0.5">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={theme === t.id}
                onClick={() => onTheme(t.id)}
                className={cn(
                  "min-h-9 cursor-pointer rounded-sm px-2.5 font-bold",
                  theme === t.id ? "bg-green text-on-green" : "text-green hover:bg-band",
                )}
              >
                {t.label}
              </button>
            ))}
          </span>
        </div>
      </div>
    </details>
  );
}

// The student shell is the same Continuous Form paper with review chrome removed: calm single column on bg-sheet.
export function StudentShell({ children, profile }: { children: ReactNode; profile?: Profile }) {
  const [scale, setScale] = useState<TextScale>(() =>
    readStored(
      SCALE_KEY,
      TEXT_SCALES.map((s) => s.id),
      "normal",
    ),
  );

  const [theme, setTheme] = useState<StudentTheme>(() =>
    readStored(
      THEME_KEY,
      THEMES.map((t) => t.id),
      "system",
    ),
  );

  useEffect(() => {
    const root = document.documentElement;

    if (theme === "system") root.removeAttribute("data-theme");
    else root.dataset.theme = theme;

    return () => {
      root.removeAttribute("data-theme");
    };
  }, [theme]);

  const changeScale = (next: TextScale) => {
    setScale(next);

    try {
      globalThis.localStorage?.setItem(SCALE_KEY, next);
    } catch {
      // Storage may be unavailable in private browsing.
    }
  };

  const changeTheme = (next: StudentTheme) => {
    setTheme(next);

    try {
      globalThis.localStorage?.setItem(THEME_KEY, next);
    } catch {
      // Storage may be unavailable in private browsing.
    }
  };

  const scaleClass = TEXT_SCALES.find((s) => s.id === scale)?.cls ?? "";

  return (
    <>
      <SkipLink>Langsung ke isi</SkipLink>
      <header className="border-b border-rule bg-sheet">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
          <Link
            to="/materi"
            search={{ profile: profile ?? "screen-reader" }}
            className="flex min-h-10 items-center gap-2.5 text-lg font-bold text-ink no-underline"
          >
            <BrandMark className="text-green" />
            Samata
            <span className="font-normal text-ink-soft">Ruang mahasiswa</span>
          </Link>
          {profile && (
            <nav
              aria-label="Tampilan bacaan"
              className="ml-auto flex min-w-0 flex-wrap items-center gap-2"
            >
              <span aria-hidden="true" className="text-sm text-ink-soft">
                Tampilan
              </span>
              <span className="flex flex-wrap rounded-md border border-rule-strong p-0.5">
                {PROFILES.map((p) => {
                  const Icon = PROFILE_ICON[p];

                  return (
                    <Link
                      key={p}
                      to="."
                      search={{ profile: p }}
                      aria-current={p === profile ? "page" : undefined}
                      className={cn(
                        "flex min-h-10 items-center gap-1.5 rounded-sm px-3 text-[0.9375rem] no-underline",
                        p === profile
                          ? "bg-green font-bold text-on-green"
                          : "text-green hover:bg-band",
                      )}
                    >
                      <Icon aria-hidden="true" className="size-4 shrink-0" />
                      {PROFILE_NAME[p]}
                    </Link>
                  );
                })}
              </span>
            </nav>
          )}
        </div>
      </header>
      {profile && (
        <ReadingPrefs scale={scale} theme={theme} onScale={changeScale} onTheme={changeTheme} />
      )}
      <div className="mx-auto max-w-3xl px-0 pt-0 pb-16 sm:px-6 sm:pt-8">
        <main
          id="main"
          tabIndex={-1}
          className={cn(
            "min-h-[70vh] border-b border-rule bg-sheet px-5 py-8 outline-none sm:rounded-md sm:border sm:px-9 sm:py-10",
            scaleClass,
          )}
        >
          {children}
        </main>
      </div>
    </>
  );
}

export const PROFILE_NOTE: Record<Profile, string> = {
  "screen-reader":
    "Tampilan pembaca layar: tabel lengkap dengan judul kolom, dan deskripsi untuk setiap gambar.",
  simplified:
    "Tampilan sederhana: huruf lebih besar, satu kalimat per baris, dan tabel diubah menjadi daftar.",
};

export function Verified({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 font-bold text-green">
      <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
