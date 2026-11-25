import type { Kind, ReportReason } from "@samata/api/domain";
import { Link, createFileRoute } from "@tanstack/react-router";
import { CircleAlert, CircleCheck, Flag, Hourglass, LoaderCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ContentView } from "@/components/content.tsx";
import {
  PROFILE_NOTE,
  StudentShell,
  Verified,
  profileSearch,
  type Profile,
} from "@/components/student-shell.tsx";
import { Button } from "@/components/ui/button.tsx";
import { fieldClass } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { api, load } from "@/lib/api.ts";
import { usePage } from "@/lib/page.ts";
import { cn } from "@/lib/utils.ts";

export const Route = createFileRoute("/decks/$id/student")({
  validateSearch: profileSearch,
  loaderDeps: ({ search }) => ({ profile: search.profile }),
  loader: async ({ params, deps }) =>
    load(
      await api.student.decks[":id"].$get({
        param: { id: params.id },
        query: { profile: deps.profile },
      }),
    ),
  component: StudentDeck,
});

const KIND_ID: Record<Kind, string> = {
  heading: "judul",
  paragraph: "paragraf",
  list: "daftar",
  table: "tabel",
  figure: "gambar atau grafik",
};

const REASONS: { value: ReportReason; label: string }[] = [
  { value: "wrong-number", label: "Angka atau data tidak sesuai" },
  { value: "missing-info", label: "Ada informasi slide yang terlewat" },
  { value: "unclear-description", label: "Deskripsi gambar/grafik kurang jelas" },
  { value: "formatting", label: "Susunan teks atau tabel sulit dibaca" },
  { value: "other", label: "Kendala lainnya" },
];

function ReportControl({
  deckId,
  elementId,
  page,
  kind,
  profile,
}: {
  deckId: string;
  elementId: string;
  page: number;
  kind: Kind;
  profile: Profile;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason>("wrong-number");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formId = `report-${elementId}`;
  const reasonId = `${formId}-reason`;
  const noteId = `${formId}-note`;
  const contextLabel = `Slide ${page}, ${KIND_ID[kind]}`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);

    const res = await api.student.decks[":id"].elements[":elementId"].report.$post({
      param: { id: deckId, elementId },
      json: { profile, reason, note },
    });

    setBusy(false);

    if (!res.ok) {
      setError("Laporan belum berhasil dikirim. Coba lagi beberapa saat.");

      return;
    }

    setSent(true);
    setOpen(false);
    setNote("");
  };

  if (sent) {
    return (
      <p role="status" className="mt-2 flex items-center gap-1.5 text-sm font-bold text-green">
        <CircleCheck aria-hidden="true" className="size-4 shrink-0" />
        Laporan terkirim ke dosen untuk diperiksa ulang. Terima kasih.
      </p>
    );
  }

  return (
    <div className="mt-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={formId}
        onClick={() => setOpen(!open)}
        className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-sm text-ink-soft underline underline-offset-4 hover:text-green hover:no-underline"
      >
        <Flag aria-hidden="true" className="size-3.5" />
        Laporkan kesalahan
        <span className="sr-only"> pada {contextLabel}</span>
      </button>

      {open && (
        <form
          id={formId}
          onSubmit={submit}
          aria-label={`Laporkan kesalahan pada ${contextLabel}`}
          className="mt-2 space-y-3 rounded-sm border border-rule bg-sheet p-4 text-base"
        >
          <p className="text-sm text-ink-soft">
            Laporan bersifat anonim dan akan masuk ke antrean pemeriksaan dosen untuk{" "}
            <span className="font-bold text-ink">{contextLabel}</span>.
          </p>
          {error && (
            <p role="alert" className="flex items-start gap-1.5 text-sm font-bold text-red">
              <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {error}
            </p>
          )}
          <div className="space-y-1.5">
            <Label htmlFor={reasonId}>Jenis kendala</Label>
            <select
              id={reasonId}
              value={reason}
              onChange={(e) => {
                const picked = REASONS.find((r) => r.value === e.target.value);

                if (picked) setReason(picked.value);
              }}
              className={cn(fieldClass, "h-10 w-full pr-8")}
            >
              {REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={noteId}>Catatan tambahan (opsional)</Label>
            <Textarea
              id={noteId}
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: angka pada baris kedua berbeda dengan penjelasan di kelas."
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" variant="primary" disabled={busy}>
              {busy && <LoaderCircle aria-hidden="true" className="animate-spin" />}
              Kirim laporan
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              Batal
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

function StudentDeck() {
  const { deck, slides } = Route.useLoaderData();
  const { profile } = Route.useSearch();
  const simple = profile === "simplified";

  usePage(deck.title, "id");

  return (
    <StudentShell profile={profile}>
      <article className={cn(simple && "text-[1.1875rem] leading-relaxed")}>
        <h1 className="text-[2rem] leading-tight font-bold">{deck.title}</h1>
        {deck.ready ? (
          <>
            <p className="mt-2 text-ink-soft">{deck.course}</p>
            <div className="mt-4 space-y-2">
              <Verified>Semua isi yang tampil di sini sudah diperiksa dosen.</Verified>
              <p className="text-ink-soft">{PROFILE_NOTE[profile]}</p>
            </div>
            {slides.map((slide) => (
              <section
                key={slide.page}
                aria-labelledby={`s${slide.page}`}
                className="mt-12 space-y-6"
              >
                <h2
                  id={`s${slide.page}`}
                  className="border-b-2 border-ink pb-2 text-[1.375rem] font-bold"
                >
                  <span className="mr-2 font-mono text-base font-normal text-ink-soft">
                    Slide {slide.page}
                    {slide.title && <span className="sr-only">:</span>}
                  </span>
                  {slide.title}
                </h2>
                {slide.items.map((item) => (
                  <div key={item.id}>
                    <ContentView
                      content={item.content}
                      view={profile}
                      imageSrc={`/decks/${deck.id}/crop/${item.id}.png`}
                    />
                    {!(
                      item.content.kind === "figure" && item.content.figureType === "decorative"
                    ) && (
                      <ReportControl
                        deckId={deck.id}
                        elementId={item.id}
                        page={slide.page}
                        kind={item.content.kind}
                        profile={profile}
                      />
                    )}
                  </div>
                ))}
                {slide.held > 0 && (
                  <p
                    role="note"
                    className="flex items-center gap-2 rounded-sm border border-dashed border-rule-strong px-4 py-3 text-ink-soft"
                  >
                    <Hourglass aria-hidden="true" className="size-4 shrink-0" />
                    {slide.held} bagian di slide ini masih menunggu verifikasi dosen.
                  </p>
                )}
              </section>
            ))}
          </>
        ) : (
          <>
            <p
              role="status"
              className="mt-6 rounded-md border border-dashed border-rule-strong px-5 py-6"
            >
              Materi ini belum siap. Dosen masih menyiapkannya.
            </p>
            <p className="mt-6">
              <Link to="/materi" search={{ profile }} className="font-bold text-green">
                Lihat materi lain yang sudah siap
              </Link>
            </p>
          </>
        )}
      </article>
    </StudentShell>
  );
}
