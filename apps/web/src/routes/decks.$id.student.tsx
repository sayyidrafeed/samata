import type { Content, Kind, ReportReason } from "@samata/api/domain";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowLeft,
  CircleAlert,
  CircleCheck,
  Download,
  Flag,
  Hourglass,
  LoaderCircle,
  Printer,
  Square,
  Volume2,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ContentView } from "@/components/content.tsx";
import {
  PROFILE_NOTE,
  StudentShell,
  Verified,
  profileSearch,
  useStudentPrefs,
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
  loaderDeps: ({ search }) => ({ profile: search.profile, preview: search.preview }),
  loader: async ({ params, deps }) =>
    load(
      await api.student.decks[":id"].$get({
        param: { id: params.id },
        query: { profile: deps.profile, preview: deps.preview },
      }),
    ),
  component: StudentDeck,
});

type SlideData = ReturnType<typeof Route.useLoaderData>["slides"][number];

type ReportableItem = { id: string; content: Content };

const KIND_ID: Record<Kind, string> = {
  heading: "Judul",
  paragraph: "Paragraf",
  list: "Daftar",
  table: "Tabel",
  figure: "Gambar atau grafik",
};

const REASONS: { value: ReportReason; label: string }[] = [
  { value: "wrong-number", label: "Angka atau data tidak sesuai" },
  { value: "missing-info", label: "Ada informasi slide yang terlewat" },
  { value: "unclear-description", label: "Deskripsi gambar/grafik kurang jelas" },
  { value: "formatting", label: "Susunan teks atau tabel sulit dibaca" },
  { value: "other", label: "Kendala lainnya" },
];

function itemPreviewLabel(item: ReportableItem) {
  const c = item.content;
  let snippet = "";

  switch (c.kind) {
    case "heading":
    case "paragraph":
      snippet = c.text;
      break;
    case "list":
      snippet = c.items[0] ?? "";
      break;
    case "table":
      snippet = c.caption;
      break;
    case "figure":
      snippet = c.alt;
      break;
  }

  const trimmed = snippet.length > 52 ? `${snippet.slice(0, 52)}…` : snippet;

  return trimmed ? `${KIND_ID[c.kind]}: ${trimmed}` : KIND_ID[c.kind];
}

function slideSpeechText(slide: SlideData): string {
  const parts: string[] = [
    slide.title ? `Slide ${slide.page}. ${slide.title}.` : `Slide ${slide.page}.`,
  ];

  for (const item of slide.items) {
    const c = item.content;

    switch (c.kind) {
      case "heading":
      case "paragraph":
        parts.push(c.text);
        break;
      case "list":
        parts.push(c.items.join(". "));
        break;
      case "table": {
        parts.push(`Tabel: ${c.caption}.`);

        for (const row of c.table.rows) {
          parts.push(
            row.map((val: string, i: number) => `${c.table.header[i] ?? ""} ${val}`).join(", "),
          );
        }

        break;
      }

      case "figure": {
        if (c.figureType === "decorative") break;

        parts.push(c.alt);

        if (c.longDescription) parts.push(c.longDescription);

        break;
      }
    }
  }

  return parts.join(" ");
}

function SlideReadAloud({
  slide,
  speaking,
  onSpeakingChange,
}: {
  slide: SlideData;
  speaking: boolean;
  onSpeakingChange: (page: number | null) => void;
}) {
  const supported = "speechSynthesis" in globalThis;
  const { speechRate } = useStudentPrefs();

  if (!supported) return null;

  const toggle = () => {
    const synth = globalThis.speechSynthesis;

    if (speaking) {
      synth.cancel();
      onSpeakingChange(null);

      return;
    }

    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(slideSpeechText(slide));

    utterance.lang = "id-ID";
    utterance.rate = speechRate;
    utterance.onend = () => onSpeakingChange(null);
    utterance.onerror = () => onSpeakingChange(null);
    onSpeakingChange(slide.page);
    synth.speak(utterance);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={speaking}
      className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-sm px-2.5 text-sm font-semibold text-green hover:bg-band print:hidden"
    >
      {speaking ? (
        <>
          <Square aria-hidden="true" className="size-3.5" />
          Hentikan bacaan<span className="sr-only"> Slide {slide.page}</span>
        </>
      ) : (
        <>
          <Volume2 aria-hidden="true" className="size-4" />
          Bacakan slide<span className="sr-only"> {slide.page}</span>
        </>
      )}
    </button>
  );
}

function SlideReportControl({
  deckId,
  page,
  items,
  profile,
}: {
  deckId: string;
  page: number;
  items: ReportableItem[];
  profile: Profile;
}) {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(items[0]?.id ?? "");
  const [reason, setReason] = useState<ReportReason>("wrong-number");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const firstFieldRef = useRef<HTMLSelectElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const formId = `report-slide-${page}`;
  const itemSelectId = `${formId}-item`;
  const reasonId = `${formId}-reason`;
  const noteId = `${formId}-note`;
  const elementId = items.some((i) => i.id === selectedId) ? selectedId : (items[0]?.id ?? "");

  if (items.length === 0) return null;

  const openForm = () => {
    setOpen(true);
    setSent(false);
    requestAnimationFrame(() => firstFieldRef.current?.focus());
  };

  const closeForm = () => {
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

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
    requestAnimationFrame(() => statusRef.current?.focus());
  };

  return (
    <div className="pt-2 print:hidden">
      {sent && (
        <p
          ref={statusRef}
          tabIndex={-1}
          role="status"
          className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-green outline-none"
        >
          <CircleCheck aria-hidden="true" className="size-4 shrink-0" />
          Laporan untuk Slide {page} terkirim ke dosen untuk diperiksa ulang. Terima kasih.
        </p>
      )}
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={formId}
        onClick={() => (open ? closeForm() : openForm())}
        className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-sm text-ink-soft underline underline-offset-4 hover:text-green hover:no-underline"
      >
        <Flag aria-hidden="true" className="size-3.5" />
        Laporkan kesalahan pada Slide {page}
      </button>

      {open && (
        <form
          id={formId}
          onSubmit={submit}
          aria-label={`Laporkan kesalahan pada Slide ${page}`}
          className="mt-3 space-y-3 rounded-sm border border-rule-strong bg-sheet p-4 text-base"
        >
          <p className="text-sm text-ink-soft">
            Laporan bersifat anonim dan langsung masuk ke antrean pemeriksaan dosen untuk{" "}
            <span className="font-bold text-ink">Slide {page}</span>.
          </p>
          {error && (
            <p role="alert" className="flex items-start gap-1.5 text-sm font-bold text-red">
              <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {error}
            </p>
          )}
          {items.length > 1 && (
            <div className="space-y-1.5">
              <Label htmlFor={itemSelectId}>Bagian yang dilaporkan</Label>
              <select
                ref={firstFieldRef}
                id={itemSelectId}
                value={elementId}
                onChange={(e) => setSelectedId(e.target.value)}
                className={cn(fieldClass, "h-10 w-full pr-8")}
              >
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {itemPreviewLabel(item)}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor={reasonId}>Jenis kendala</Label>
            <select
              ref={items.length === 1 ? firstFieldRef : undefined}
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
              {busy && (
                <LoaderCircle
                  aria-hidden="true"
                  className="animate-spin motion-reduce:animate-none"
                />
              )}
              Kirim laporan
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={closeForm}>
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
  const [speakingPage, setSpeakingPage] = useState<number | null>(null);
  const simple = profile === "simplified";
  const hasReleased = slides.some((s) => s.title !== null || s.items.length > 0);

  usePage(deck.title, "id");

  useEffect(
    () => () => {
      if ("speechSynthesis" in globalThis) globalThis.speechSynthesis.cancel();
    },
    [],
  );

  return (
    <StudentShell profile={profile}>
      <article className={cn(simple && "text-[1.1875rem] leading-relaxed")}>
        <p className="mb-4 print:hidden">
          <Link
            to="/materi"
            search={{ profile }}
            className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-green"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Semua materi
          </Link>
        </p>
        <h1 className="text-[2rem] leading-tight font-bold">{deck.title}</h1>
        {deck.ready ? (
          <>
            <p className="mt-2 text-ink-soft">{deck.course}</p>
            <div className="mt-4 space-y-2">
              <Verified>Semua isi yang tampil di sini sudah diperiksa dosen.</Verified>
              {deck.demo && (
                <p role="note" className="rounded-sm border border-rule px-3 py-2 text-sm">
                  <b>Contoh data demo.</b> Materi ini adalah dek contoh untuk demonstrasi Samata;
                  angkanya fiktif.
                </p>
              )}
              <p className="text-ink-soft">{PROFILE_NOTE[profile]}</p>
            </div>
            {hasReleased && (
              <details className="mt-5 border-y border-rule text-sm print:hidden">
                <summary className="min-h-11 cursor-pointer py-3 font-semibold text-green">
                  Unduh atau cetak materi
                </summary>
                <div className="flex flex-wrap items-center gap-2 pb-3">
                  <a
                    href={`/api/student/decks/${deck.id}/export?format=html&profile=${profile}`}
                    download
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-rule-strong/70 bg-sheet px-3 font-semibold text-ink no-underline hover:bg-band"
                  >
                    <Download aria-hidden="true" className="size-4" />
                    Unduh HTML (offline)
                  </a>
                  <a
                    href={`/api/student/decks/${deck.id}/export?format=md&profile=${profile}`}
                    download
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-rule-strong/70 bg-sheet px-3 font-semibold text-ink no-underline hover:bg-band"
                  >
                    <Download aria-hidden="true" className="size-4" />
                    Unduh Markdown
                  </a>
                  <button
                    type="button"
                    onClick={() => globalThis.print?.()}
                    className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border border-rule-strong/70 bg-sheet px-3 font-semibold text-ink hover:bg-band"
                  >
                    <Printer aria-hidden="true" className="size-4" />
                    Cetak / PDF
                  </button>
                </div>
              </details>
            )}
            {slides.length > 1 && (
              <details className="mt-6 rounded-lg border border-rule bg-desk/60 print:hidden">
                <summary
                  id="slide-list"
                  className="scroll-mt-4 cursor-pointer px-4 py-2.5 text-base font-semibold text-green"
                >
                  Daftar slide ({slides.length})
                </summary>
                <nav aria-label="Daftar slide" className="border-t border-rule px-4 py-3">
                  <ol className="space-y-1.5 text-base">
                    {slides.map((s) => (
                      <li key={s.page}>
                        <a
                          href={`#s${s.page}`}
                          className="inline-flex min-h-8 items-baseline gap-2 text-green"
                        >
                          <span className="text-ink-soft">
                            Slide <span className="font-mono tabular-nums">{s.page}</span>
                          </span>
                          {s.title && <span>{s.title}</span>}
                        </a>
                      </li>
                    ))}
                  </ol>
                </nav>
              </details>
            )}
            {slides.map((slide) => {
              const reportable = slide.items.filter(
                (item) =>
                  !(item.content.kind === "figure" && item.content.figureType === "decorative"),
              );

              const displayTitle =
                slide.page === 1 && slide.title === deck.title ? null : slide.title;

              return (
                <section
                  key={slide.page}
                  aria-labelledby={`s${slide.page}`}
                  className="mt-12 space-y-5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule pb-3">
                    <h2
                      id={`s${slide.page}`}
                      tabIndex={-1}
                      className="scroll-mt-4 text-[1.375rem] font-bold"
                    >
                      <span className="mr-2 text-base font-normal text-ink-soft">
                        Slide <span className="font-mono tabular-nums">{slide.page}</span>
                        {displayTitle && <span className="sr-only">:</span>}
                      </span>
                      {displayTitle}
                    </h2>
                    {slide.items.length > 0 && (
                      <SlideReadAloud
                        slide={slide}
                        speaking={speakingPage === slide.page}
                        onSpeakingChange={setSpeakingPage}
                      />
                    )}
                  </div>
                  {slide.items.map((item) => (
                    <ContentView
                      key={item.id}
                      content={item.content}
                      view={profile}
                      imageSrc={`/decks/${deck.id}/crop/${item.id}.png`}
                    />
                  ))}
                  {slide.held > 0 && (
                    <p
                      role="note"
                      className="flex items-center gap-2 rounded-sm border border-rule px-4 py-3 text-ink-soft"
                    >
                      <Hourglass aria-hidden="true" className="size-4 shrink-0" />
                      {slide.held} bagian di slide ini masih menunggu verifikasi dosen.
                    </p>
                  )}
                  <SlideReportControl
                    deckId={deck.id}
                    page={slide.page}
                    items={reportable}
                    profile={profile}
                  />
                  {slides.length > 1 && (
                    <a
                      href="#slide-list"
                      className="inline-flex min-h-11 items-center text-sm print:hidden"
                    >
                      Kembali ke daftar slide
                    </a>
                  )}
                </section>
              );
            })}
          </>
        ) : (
          <>
            <p role="status" className="mt-6 rounded-md border border-rule px-5 py-6">
              Materi ini belum siap. Dosen masih menyiapkannya.
            </p>
            <p className="mt-6">
              <Link to="/materi" search={{ profile }} className="font-semibold text-green">
                Lihat materi lain yang sudah siap
              </Link>
            </p>
          </>
        )}
      </article>
    </StudentShell>
  );
}
