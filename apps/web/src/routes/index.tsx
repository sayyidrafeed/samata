import { Link, createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import {
  CircleAlert,
  CircleCheck,
  FileUp,
  Flag,
  LoaderCircle,
  Presentation,
  Trash2,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { LecturerShell } from "@/components/brand.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { api, load } from "@/lib/api.ts";
import { plural, usePage } from "@/lib/page.ts";
import { cn } from "@/lib/utils.ts";

const MAX_PDF_MB = 50;

export const Route = createFileRoute("/")({
  loader: async () => load(await api.decks.$get()),
  component: Home,
});

type Deck = Awaited<ReturnType<typeof Route.useLoaderData>>["decks"][number];

const STEPS = [
  ["Upload", "Add a lecture deck as a PDF."],
  ["Convert", "Samata drafts an accessible version of every heading, list, table and chart."],
  ["Check", "Each number and table cell is compared with the slide; mismatches are flagged."],
  ["Verify", "You accept, fix or reject each item beside its slide."],
  ["Students read", "Students see only the items you accepted."],
] as const;

function Home() {
  const { decks, canUpload } = Route.useLoaderData();
  const router = useRouter();
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

  usePage("Samata", "en");

  // While a deck converts, the list refreshes itself so its state changes without a reload.
  const converting = decks.some((d) => d.state === "processing");

  useEffect(() => {
    if (!converting) return;

    const timer = setInterval(() => void router.invalidate(), 2000);

    return () => clearInterval(timer);
  }, [converting, router]);

  const removeDeck = async (deck: Deck) => {
    setNotice(null);

    const res = await api.decks[":id"].$delete({ param: { id: deck.id } });

    if (!res.ok) {
      const body = await res
        .json()
        .catch(() => ({ error: "Could not delete this deck. Try again." }));

      setNotice({
        text: "error" in body ? body.error : "Could not delete this deck. Try again.",
        error: true,
      });

      return false;
    }

    setNotice({ text: `Deleted "${deck.title}".` });
    await router.invalidate();

    return true;
  };

  return (
    <LecturerShell>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0">
          <h1 className="text-[2rem] leading-tight font-bold">Course materials</h1>
          <p className="mt-3 max-w-[60ch] text-lg text-ink-soft">
            Samata turns lecture slides into accessible course material. Nothing reaches students
            until you have checked it against the slide.
          </p>

          <section aria-labelledby="how-h" className="mt-8">
            {decks.length === 0 ? (
              <>
                <h2 id="how-h" className="sr-only">
                  How a deck reaches students
                </h2>
                <ol className="grid overflow-hidden rounded-md border border-rule bg-sheet sm:grid-cols-5">
                  {STEPS.map(([name, detail], i) => (
                    <li
                      key={name}
                      className="border-b border-rule px-3 py-3 last:border-b-0 even:bg-band sm:border-r sm:border-b-0 sm:last:border-r-0"
                    >
                      <span className="font-mono text-sm text-ink-soft">{i + 1}</span>
                      <b className="mt-0.5 block">{name}</b>
                      <span className="mt-1 block text-sm leading-snug text-ink-soft">
                        {detail}
                      </span>
                    </li>
                  ))}
                </ol>
              </>
            ) : (
              <details className="rounded-md border border-rule bg-sheet">
                <summary
                  id="how-h"
                  className="cursor-pointer px-4 py-3 text-sm font-bold text-green"
                >
                  How a deck reaches students (5 steps)
                </summary>
                <ol className="grid border-t border-rule sm:grid-cols-5">
                  {STEPS.map(([name, detail], i) => (
                    <li
                      key={name}
                      className="border-b border-rule px-3 py-3 last:border-b-0 even:bg-band sm:border-r sm:border-b-0 sm:last:border-r-0"
                    >
                      <span className="font-mono text-sm text-ink-soft">{i + 1}</span>
                      <b className="mt-0.5 block">{name}</b>
                      <span className="mt-1 block text-sm leading-snug text-ink-soft">
                        {detail}
                      </span>
                    </li>
                  ))}
                </ol>
              </details>
            )}
          </section>

          <section aria-labelledby="decks-h" className="mt-8">
            <h2 id="decks-h" className="text-xl font-bold">
              Your decks
            </h2>
            {notice && (
              <p
                role="status"
                className={cn(
                  "mt-3 flex items-center gap-1.5 text-sm font-bold",
                  notice.error ? "text-red" : "text-green",
                )}
              >
                {notice.error ? (
                  <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
                ) : (
                  <CircleCheck aria-hidden="true" className="size-4 shrink-0" />
                )}
                {notice.text}
              </p>
            )}
            {decks.length === 0 ? (
              <p className="mt-4 rounded-md border border-dashed border-rule-strong bg-sheet px-5 py-6">
                No decks yet. Load the sample deck to walk through the whole flow, or upload your
                own PDF.
              </p>
            ) : (
              <ul className="mt-4 overflow-hidden rounded-md border border-rule bg-sheet">
                {decks.map((d) => (
                  <DeckRow key={d.id} deck={d} onDelete={removeDeck} />
                ))}
              </ul>
            )}
          </section>
        </div>

        <AddDeck canUpload={canUpload} hasDecks={decks.length > 0} />
      </div>
    </LecturerShell>
  );
}

function deckStatus(d: Deck) {
  const verified = d.total - d.drafts;

  if (d.state === "processing")
    return {
      icon: LoaderCircle,
      tone: "text-ink-soft",
      label: "Converting",
      detail: "Drafting and checking each slide.",
      action: "See progress",
    };

  if (d.state === "failed")
    return {
      icon: CircleAlert,
      tone: "text-red",
      label: "Conversion failed",
      detail: d.error ?? "The conversion stopped.",
      action: "See what happened",
    };

  if (d.drafts > 0)
    return {
      icon: d.flagged || d.openReports ? Flag : Presentation,
      tone: d.flagged || d.openReports ? "text-red" : "text-green",
      label: d.flagged
        ? `${d.flagged} flagged`
        : d.openReports
          ? plural(d.openReports, "student report")
          : "Ready to verify",
      detail: `${verified} of ${plural(d.total, "item")} verified. Students see ${d.released}.${
        d.openReports ? ` ${plural(d.openReports, "student report")} open.` : ""
      }`,
      action: verified ? "Continue review" : "Start review",
      primary: true,
    };

  if (d.openReports > 0)
    return {
      icon: Flag,
      tone: "text-red",
      label: plural(d.openReports, "student report"),
      detail: `All ${d.total} verified, ${d.released} released. ${plural(d.openReports, "item")} reported by students for re-checking.`,
      action: "Review reports",
      primary: true,
    };

  return {
    icon: CircleCheck,
    tone: "text-green",
    label: "All verified",
    detail: `All ${d.total} verified. ${plural(d.released, "item")} released to students.`,
    action: "Open review",
  };
}

function DeckRow({
  deck: d,
  onDelete,
}: {
  deck: Deck;
  onDelete: (deck: Deck) => Promise<boolean>;
}) {
  const s = deckStatus(d);
  const verified = d.total - d.drafts;
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const confirmDelete = async () => {
    setDeleting(true);
    const removed = await onDelete(d);

    if (!removed) {
      setDeleting(false);
      setConfirming(false);
    }
  };

  return (
    <li className="grid gap-x-6 gap-y-3 border-b border-rule px-5 py-4 last:border-b-0 even:bg-band sm:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <h3 className="text-lg font-bold">
          <Link to="/decks/$id/review" params={{ id: d.id }} className="text-ink hover:text-green">
            {d.title}
          </Link>
        </h3>
        <p className="mt-0.5 text-ink-soft">
          {d.course}, {plural(d.pageCount, "slide")}{" "}
          <span className="text-sm">
            (#<span className="font-mono">{d.id}</span>)
          </span>
        </p>
        <p className={cn("mt-2 flex items-center gap-1.5 font-bold", s.tone)}>
          <s.icon
            aria-hidden="true"
            className={cn(
              "size-4",
              d.state === "processing" && "animate-spin motion-reduce:animate-none",
            )}
          />
          {s.label}
        </p>
        <p className="mt-1 text-[0.9375rem]">{s.detail}</p>
        {d.state === "ready" && d.total > 0 && (
          // Tractor holes: one per item, filled once the item is verified.
          <div aria-hidden="true" className="mt-3 flex flex-wrap gap-1.5">
            {Array.from({ length: d.total }, (_, i) => (
              <span
                key={i}
                className={cn(
                  "size-2.5 rounded-full border-[1.5px]",
                  i < verified ? "border-green bg-green" : "border-rule-strong",
                )}
              />
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 self-center">
        {confirming ? (
          <>
            <Button
              type="button"
              size="sm"
              variant="danger"
              disabled={deleting}
              onClick={() => void confirmDelete()}
            >
              {deleting ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="animate-spin motion-reduce:animate-none"
                />
              ) : (
                <Trash2 aria-hidden="true" />
              )}
              Delete permanently<span className="sr-only"> {d.title}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={deleting}
              onClick={() => setConfirming(false)}
            >
              Cancel
            </Button>
          </>
        ) : (
          <>
            <Button asChild variant="ghost">
              <Link
                to="/decks/$id/student"
                params={{ id: d.id }}
                search={{ profile: "screen-reader", preview: "1" }}
              >
                Student view
              </Link>
            </Button>
            <Button asChild variant={s.primary ? "primary" : "outline"}>
              <Link to="/decks/$id/review" params={{ id: d.id }}>
                {s.action}
              </Link>
            </Button>
            {d.state !== "processing" && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setConfirming(true)}
                className="text-ink-soft hover:text-red"
              >
                <Trash2 aria-hidden="true" />
                Delete<span className="sr-only"> {d.title}</span>
              </Button>
            )}
          </>
        )}
      </div>
    </li>
  );
}

function AddDeck({ canUpload, hasDecks }: { canUpload: boolean; hasDecks: boolean }) {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"sample" | "upload" | null>(null);

  const opened = async (res: {
    status: number;
    json(): Promise<{ id: string } | { error: string }>;
  }) => {
    const body = await res
      .json()
      .catch(() => ({ error: `The upload failed (${res.status}). Try again.` }));

    if ("id" in body) return navigate({ to: "/decks/$id/review", params: { id: body.id } });

    setError(body.error);
    setBusy(null);
    requestAnimationFrame(() => document.getElementById("upload-err")?.focus());
  };

  const loadSample = async () => {
    setBusy("sample");
    setError(null);
    await opened(await api.decks.sample.$post());
  };

  const upload = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy("upload");
    setError(null);
    const form = new FormData(e.currentTarget);

    await opened(
      await api.decks.$post({
        form: {
          title: String(form.get("title") ?? ""),
          course: String(form.get("course") ?? ""),
          pdf: form.get("pdf") ?? "",
        },
      }),
    );
  };

  return (
    <section
      aria-labelledby="add-h"
      className="self-start rounded-md border border-rule bg-sheet lg:sticky lg:top-6"
    >
      <h2 id="add-h" className="border-b border-rule px-5 py-4 text-xl font-bold">
        Add a deck
      </h2>
      <div className="space-y-3 border-b border-dashed border-rule-strong px-5 py-5">
        <p className="text-[0.9375rem]">
          See the whole flow with a six-slide statistics deck
          {canUpload ? "." : " that has two planted errors for the checks to catch."}
        </p>
        <Button
          variant={hasDecks ? "outline" : "primary"}
          className="h-auto min-h-10 w-full py-2 whitespace-normal"
          onClick={loadSample}
          disabled={busy !== null}
        >
          {busy === "sample" ? (
            <LoaderCircle aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          ) : (
            <Presentation aria-hidden="true" />
          )}
          Load the sample deck (Statistika Dasar)
        </Button>
      </div>
      <form
        onSubmit={upload}
        className="space-y-4 px-5 py-5"
        aria-describedby={error ? "upload-err" : undefined}
      >
        <h3 className="font-bold">Upload your own PDF</h3>
        {!canUpload && (
          <p role="note" className="rounded-sm bg-band px-3 py-2.5 text-sm">
            Demo mode is active: live AI conversion is turned off on this server, so only the sample
            deck above can be converted right now.
          </p>
        )}
        {error && (
          <p
            id="upload-err"
            role="alert"
            tabIndex={-1}
            className="flex gap-2 rounded-sm bg-red-wash px-3 py-2.5 font-bold text-red outline-none"
          >
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        )}
        <fieldset disabled={!canUpload || busy !== null} className="space-y-4 disabled:opacity-60">
          <div className="space-y-1.5">
            <Label htmlFor="title">Title</Label>
            <Input id="title" name="title" required maxLength={200} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="course">Course</Label>
            <Input id="course" name="course" required maxLength={120} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pdf">PDF file</Label>
            <Input
              id="pdf"
              name="pdf"
              type="file"
              accept="application/pdf,.pdf"
              required
              aria-describedby="pdf-hint"
            />
            <p id="pdf-hint" className="text-sm text-ink-soft">
              A PDF export of the slides, up to {MAX_PDF_MB} MB.
            </p>
          </div>
          <Button type="submit" className="w-full" disabled={!canUpload || busy !== null}>
            {busy === "upload" ? (
              <LoaderCircle
                aria-hidden="true"
                className="animate-spin motion-reduce:animate-none"
              />
            ) : (
              <FileUp aria-hidden="true" />
            )}
            Upload and convert
          </Button>
        </fieldset>
      </form>
    </section>
  );
}
