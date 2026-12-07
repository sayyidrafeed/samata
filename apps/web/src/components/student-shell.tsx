import { Link } from "@tanstack/react-router";
import { AudioLines, BookOpenText, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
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

const LINE_SPACINGS = [
  { id: "normal", label: "Normal", cls: "" },
  { id: "wide", label: "Lega", cls: "leading-[1.9] tracking-[0.015em]" },
] as const;

type LineSpacing = (typeof LINE_SPACINGS)[number]["id"];

const THEMES = [
  { id: "system", label: "Sistem" },
  { id: "light", label: "Terang" },
  { id: "dark", label: "Gelap" },
  { id: "high-contrast", label: "Kontras tinggi" },
] as const;

type StudentTheme = (typeof THEMES)[number]["id"];

const SPEECH_RATES = [
  { id: "0.8", label: "0,8×", rate: 0.8 },
  { id: "1", label: "1×", rate: 1 },
  { id: "1.25", label: "1,25×", rate: 1.25 },
  { id: "1.5", label: "1,5×", rate: 1.5 },
] as const;

type SpeechRateId = (typeof SPEECH_RATES)[number]["id"];

const SCALE_KEY = "samata-student-scale";
const SPACING_KEY = "samata-student-spacing";
const THEME_KEY = "samata-student-theme";
const RATE_KEY = "samata-student-rate";

const StudentPrefsContext = createContext({ speechRate: 1 });

export function useStudentPrefs() {
  return useContext(StudentPrefsContext);
}

function readStored<T extends string>(key: string, valid: readonly T[], fallback: T): T {
  try {
    const raw = globalThis.localStorage?.getItem(key);

    return valid.find((v) => v === raw) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStored(key: string, value: string) {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // Storage may be unavailable in private browsing.
  }
}

export const isStudentPath = (path: string) =>
  path === "/materi" || /^\/decks\/\w+\/student$/.test(path);

function OptionGroup<T extends string>({
  label,
  ariaLabel,
  value,
  options,
  onChange,
}: {
  label: string;
  ariaLabel: string;
  value: T;
  options: readonly { readonly id: T; readonly label: string }[];
  onChange: (next: T) => void;
}) {
  return (
    <div role="group" aria-label={ariaLabel} className="flex flex-wrap items-center gap-2">
      <span className="font-semibold text-ink">{label}</span>
      <span className="inline-flex flex-wrap rounded-md border border-rule bg-desk p-0.5">
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            aria-pressed={value === opt.id}
            onClick={() => onChange(opt.id)}
            className={cn(
              "min-h-9 cursor-pointer rounded-sm px-2.5 font-semibold",
              value === opt.id
                ? "bg-sheet text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)] ring-1 ring-rule-strong/60"
                : "text-ink-soft hover:text-ink",
            )}
          >
            {opt.label}
          </button>
        ))}
      </span>
    </div>
  );
}

function ReadingPrefs({
  scale,
  spacing,
  theme,
  rateId,
  onScale,
  onSpacing,
  onTheme,
  onRate,
}: {
  scale: TextScale;
  spacing: LineSpacing;
  theme: StudentTheme;
  rateId: SpeechRateId;
  onScale: (next: TextScale) => void;
  onSpacing: (next: LineSpacing) => void;
  onTheme: (next: StudentTheme) => void;
  onRate: (next: SpeechRateId) => void;
}) {
  const speechSupported = "speechSynthesis" in globalThis;

  return (
    <details className="border-b border-rule bg-sheet print:hidden">
      <summary className="mx-auto flex max-w-3xl cursor-pointer list-none items-center gap-2 px-4 py-2.5 text-sm font-semibold text-ink-soft hover:text-ink sm:px-6">
        <SlidersHorizontal aria-hidden="true" className="size-4 shrink-0" />
        Pengaturan bacaan (ukuran teks, jarak baris, kontras
        {speechSupported ? " & kecepatan suara" : ""})
      </summary>
      <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-6 gap-y-3 border-t border-rule px-4 py-3 text-sm sm:px-6">
        <OptionGroup
          label="Ukuran teks"
          ariaLabel="Ukuran teks"
          value={scale}
          options={TEXT_SCALES}
          onChange={onScale}
        />
        <OptionGroup
          label="Jarak baris"
          ariaLabel="Jarak baris"
          value={spacing}
          options={LINE_SPACINGS}
          onChange={onSpacing}
        />
        <OptionGroup
          label="Kontras"
          ariaLabel="Tampilan warna dan kontras"
          value={theme}
          options={THEMES}
          onChange={onTheme}
        />
        {speechSupported && (
          <OptionGroup
            label="Kecepatan suara"
            ariaLabel="Kecepatan baca suara"
            value={rateId}
            options={SPEECH_RATES}
            onChange={onRate}
          />
        )}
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

  const [spacing, setSpacing] = useState<LineSpacing>(() =>
    readStored(
      SPACING_KEY,
      LINE_SPACINGS.map((s) => s.id),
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

  const [rateId, setRateId] = useState<SpeechRateId>(() =>
    readStored(
      RATE_KEY,
      SPEECH_RATES.map((r) => r.id),
      "1",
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

  const scaleClass = TEXT_SCALES.find((s) => s.id === scale)?.cls ?? "";
  const spacingClass = LINE_SPACINGS.find((s) => s.id === spacing)?.cls ?? "";
  const speechRate = SPEECH_RATES.find((r) => r.id === rateId)?.rate ?? 1;

  return (
    <StudentPrefsContext.Provider value={{ speechRate }}>
      <div className="print:hidden">
        <SkipLink>Langsung ke isi</SkipLink>
      </div>
      <header className="border-b border-rule bg-sheet print:hidden">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
          <Link
            to="/materi"
            search={{ profile: profile ?? "screen-reader" }}
            className="flex min-h-10 items-center gap-2.5 text-[1.0625rem] font-bold tracking-tight text-ink no-underline"
          >
            <BrandMark className="text-green" />
            Samata
            <span className="border-l border-rule pl-2.5 font-normal text-ink-soft">
              Ruang mahasiswa
            </span>
          </Link>
          {profile && (
            <nav
              aria-label="Tampilan bacaan"
              className="ml-auto flex min-w-0 flex-wrap items-center gap-2"
            >
              <span aria-hidden="true" className="text-sm text-ink-soft">
                Tampilan
              </span>
              <span className="flex flex-wrap rounded-md border border-rule bg-desk p-0.5">
                {PROFILES.map((p) => {
                  const Icon = PROFILE_ICON[p];

                  return (
                    <Link
                      key={p}
                      to="."
                      search={{ profile: p }}
                      aria-current={p === profile ? "page" : undefined}
                      className={cn(
                        "flex min-h-9 items-center gap-1.5 rounded-sm px-3 text-[0.9375rem] no-underline",
                        p === profile
                          ? "bg-sheet font-semibold text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)] ring-1 ring-rule-strong/60"
                          : "text-ink-soft hover:text-ink",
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
        <ReadingPrefs
          scale={scale}
          spacing={spacing}
          theme={theme}
          rateId={rateId}
          onScale={(next) => {
            setScale(next);
            writeStored(SCALE_KEY, next);
          }}
          onSpacing={(next) => {
            setSpacing(next);
            writeStored(SPACING_KEY, next);
          }}
          onTheme={(next) => {
            setTheme(next);
            writeStored(THEME_KEY, next);
          }}
          onRate={(next) => {
            setRateId(next);
            writeStored(RATE_KEY, next);
          }}
        />
      )}
      <div className="mx-auto max-w-3xl px-0 pt-0 pb-20 sm:px-6 sm:pt-10 print:max-w-none print:p-0">
        <main
          id="main"
          tabIndex={-1}
          className={cn(
            "min-h-[70vh] border-b border-rule bg-sheet px-5 py-8 outline-none sm:rounded-xl sm:border sm:px-12 sm:py-12 sm:shadow-lift print:min-h-0 print:border-0 print:p-0",
            scaleClass,
            spacingClass,
          )}
        >
          {children}
        </main>
      </div>
    </StudentPrefsContext.Provider>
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
    <p className="flex items-start gap-2 font-semibold text-green">
      <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
