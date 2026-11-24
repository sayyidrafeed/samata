import { Link } from "@tanstack/react-router";
import { BookOpenText, Glasses, ShieldCheck } from "lucide-react";
import type * as React from "react";
import { z } from "zod";
import { cn } from "@/lib/utils.ts";
import { BrandMark, SkipLink } from "./brand.tsx";

export const PROFILES = ["screen-reader", "simplified"] as const;

export type Profile = (typeof PROFILES)[number];

// The reading profile travels in the query string, so it survives moving between catalogue and deck.
export const profileSearch = z.object({ profile: z.enum(PROFILES).catch("screen-reader") });

const PROFILE_NAME: Record<Profile, string> = {
  "screen-reader": "Pembaca layar",
  simplified: "Sederhana",
};

const PROFILE_ICON = { "screen-reader": Glasses, simplified: BookOpenText };

export const isStudentPath = (path: string) =>
  path === "/materi" || /^\/decks\/\w+\/student$/.test(path);

// The student shell is quiet: the sheet colour, the mark, and the reading-profile switch. No review chrome.
export function StudentShell({
  children,
  profile,
}: {
  children: React.ReactNode;
  profile?: Profile;
}) {
  return (
    <>
      <SkipLink>Langsung ke isi</SkipLink>
      <header className="border-b border-rule bg-sheet">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
          <Link
            to="/materi"
            search={{ profile: profile ?? "screen-reader" }}
            className="flex items-center gap-2.5 text-lg font-bold text-ink no-underline"
          >
            <BrandMark className="text-green" />
            Samata
            <span className="font-normal text-ink-soft">Ruang mahasiswa</span>
          </Link>
          {profile && (
            <nav aria-label="Tampilan bacaan" className="ml-auto flex items-center gap-2">
              <span aria-hidden="true" className="text-sm text-ink-soft">
                Tampilan
              </span>
              <span className="flex rounded-md border border-rule-strong p-0.5">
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
                      <Icon aria-hidden="true" className="size-4" />
                      {PROFILE_NAME[p]}
                    </Link>
                  );
                })}
              </span>
            </nav>
          )}
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto max-w-3xl px-4 pt-10 pb-24 outline-none sm:px-6"
      >
        {children}
      </main>
    </>
  );
}

export const PROFILE_NOTE: Record<Profile, string> = {
  "screen-reader":
    "Tampilan pembaca layar: tabel lengkap dengan judul kolom, dan deskripsi untuk setiap gambar.",
  simplified:
    "Tampilan sederhana: huruf lebih besar, satu kalimat per baris, dan tabel diubah menjadi daftar.",
};

export function Verified({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 font-bold text-green">
      <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
