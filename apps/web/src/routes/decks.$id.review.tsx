import type { Content, Element, StudentReport } from "@samata/api/domain";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import {
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Copy,
  Info,
  ListChecks,
  LoaderCircle,
  Scissors,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { LecturerShell } from "@/components/brand.tsx";
import { ReviewItem, itemName, type Decide, type Save } from "@/components/review/item.tsx";
import { Button } from "@/components/ui/button.tsx";
import { api, load } from "@/lib/api.ts";
import { plural, usePage } from "@/lib/page.ts";
import { nextAfter, sheetNumbers, waiting } from "@/lib/queue.ts";
import { cn } from "@/lib/utils.ts";

export const Route = createFileRoute("/decks/$id/review")({
  loader: async ({ params }) =>
    load(await api.decks[":id"].review.$get({ param: { id: params.id } })),
  component: Review,
});

type Data = ReturnType<typeof Route.useLoaderData>;

function Review() {
  const data = Route.useLoaderData();
  const router = useRouter();

  usePage(
    data.deck.state === "ready"
      ? `Review: ${data.deck.title}`
      : `${data.deck.state === "processing" ? "Converting" : "Failed"}: ${data.deck.title}`,
    "en",
  );

  // While the deck converts, poll the lightweight state endpoint without overlapping requests.
  useEffect(() => {
    if (data.deck.state !== "processing") return;

    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const poll = async () => {
      if (stopped) return;

      if (!document.hidden) {
        try {
          const res = await api.decks[":id"].state.$get({ param: { id: data.deck.id } });

          if (res.ok && (await res.json()).state !== "processing") {
            await router.invalidate();

            return;
          }
        } catch {
          // Transient error; retry on the next tick.
        }
      }

      if (!stopped) timer = setTimeout(() => void poll(), 2000);
    };

    timer = setTimeout(() => void poll(), 2000);

    return () => {
      stopped = true;

      if (timer) clearTimeout(timer);
    };
  }, [data.deck.id, data.deck.state, router]);

  return (
    <LecturerShell here={data.deck.title}>
      {data.deck.state === "ready" ? <Sheet data={data} /> : <Unfinished deck={data.deck} />}
    </LecturerShell>
  );
}

function DemoNote({ deck }: { deck: Data["deck"] }) {
  return deck.mode === "fixture" ? (
    <p
      role="note"
      className="flex gap-2 rounded-lg border border-rule bg-sheet px-3 py-3 text-sm leading-snug"
    >
      <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-green" />
      <span>
        <b>Demo mode.</b> No live model call ran: this deck&rsquo;s AI draft is a hand-written
        stand-in for model output, with one misread table cell and one value added that is not on
        the slide. The checks, review and release gate run for real.
      </span>
    </p>
  ) : (
    <p className="text-sm text-ink-soft">Converted by {deck.model}.</p>
  );
}

function Unfinished({ deck }: { deck: Data["deck"] }) {
  const processing = deck.state === "processing";

  return (
    <div className="max-w-2xl space-y-5">
      {processing && <DemoNote deck={deck} />}
      <h1 className="text-[2rem] leading-tight font-bold">
        {processing ? "Converting your deck" : "Conversion failed"}
      </h1>
      <p className="text-lg text-ink-soft">
        {deck.title}, {deck.course}
      </p>
      {processing ? (
        <>
          <div aria-hidden="true" className="flex gap-1.5">
            {Array.from({ length: deck.pageCount }, (_, i) => (
              <span
                key={i}
                className="size-3 animate-pulse rounded-full border-[1.5px] border-green motion-reduce:animate-none"
                style={{ animationDelay: `${i * 150}ms` }}
              />
            ))}
          </div>
          <p role="status" className="flex items-center gap-2">
            <LoaderCircle
              aria-hidden="true"
              className="size-4 animate-spin motion-reduce:animate-none"
            />
            Converting {plural(deck.pageCount, "slide")}. This page switches to the review once the
            items are ready.
          </p>
        </>
      ) : (
        <>
          <p
            role="status"
            className="flex gap-2 rounded-sm bg-red-wash px-4 py-3 font-bold text-red"
          >
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {deck.error ?? "Conversion failed."}
          </p>
          <Button asChild variant="primary">
            <Link to="/">Back to your decks</Link>
          </Button>
        </>
      )}
    </div>
  );
}

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;

  const tag = target.tagName;

  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function focusElementById(id: string) {
  const target = document.getElementById(id);

  target?.focus({ preventScroll: true });

  const reducedMotion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  target?.scrollIntoView({ block: "nearest", behavior: reducedMotion ? "auto" : "smooth" });
}

function shortcutAction(key: string) {
  switch (key) {
    case "a":
      return "accept";
    case "e":
      return "edit";
    case "r":
      return "reject";
    case "i":
      return "inspect";
    default:
      return null;
  }
}

function ShortcutHint() {
  const keys = [
    ["A", "accept"],
    ["E", "edit"],
    ["R", "reject"],
    ["I", "inspect slide"],
    ["J / K", "next / prev"],
  ] as const;

  return (
    <div className="hidden border-t border-rule pt-4 text-sm text-ink-soft lg:block">
      <p className="font-bold text-ink">Keyboard shortcuts</p>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5">
        {keys.map(([key, label]) => (
          <li key={key} className="inline-flex items-center gap-1">
            <kbd className="rounded-sm border border-rule-strong bg-sheet px-1.5 py-0.5 font-mono text-xs text-ink">
              {key}
            </kbd>
            <span>{label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function groupReports(reports: StudentReport[]) {
  const byElement = new Map<string, StudentReport[]>();

  for (const r of reports) {
    const list = byElement.get(r.elementId);

    if (list) list.push(r);
    else byElement.set(r.elementId, [r]);
  }

  return byElement;
}

function Sheet({ data }: { data: Data }) {
  const { deck, stats } = data;
  const elements: Element[] = data.elements;
  const reports: StudentReport[] = data.reports;
  const router = useRouter();
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const shownAt = useRef(0);
  const focusNext = useRef<string | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const numbers = sheetNumbers(elements);
  const reportsByElement = groupReports(reports);

  const reported = elements.filter(
    (e) => e.status === "accepted" && (reportsByElement.get(e.id)?.length ?? 0) > 0,
  );

  const queue = waiting(elements);
  const activeQueue = [...reported, ...queue];
  const flagged = queue.filter((e) => e.checks.length > 0);
  const clean = queue.filter((e) => e.checks.length === 0);

  const done = elements.filter(
    (e) => e.status !== "draft" && (reportsByElement.get(e.id)?.length ?? 0) === 0,
  );

  const totalVerified = elements.filter((e) => e.status !== "draft").length;
  const released = elements.filter((e) => e.status === "accepted").length;
  const rejected = elements.filter((e) => e.status === "rejected").length;

  // The item to check next is lifted off the sheet; it starts as the first in the queue.
  const current = activeQueue.some((e) => e.id === currentId)
    ? currentId
    : (activeQueue[0]?.id ?? null);

  // Reset the item timer whenever the active item or deck state changes so each item's review duration stays accurate.
  useEffect(() => {
    shownAt.current = Date.now();
  }, [current, elements]);

  const activeIds = useMemo(() => {
    const ids: string[] = [];

    for (const el of elements) {
      if (el.status === "accepted" && reports.some((r) => r.elementId === el.id)) ids.push(el.id);
    }

    for (const el of waiting(elements)) ids.push(el.id);

    return ids;
  }, [elements, reports]);

  // Rapid triage shortcuts for the lifted item in the active queue.
  useEffect(() => {
    if (!current || activeIds.length === 0) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target)) return;

      if (document.querySelector("dialog[open], article[data-review-editing='true']")) return;

      const key = e.key.toLowerCase();

      if (key === "j" || key === "k") {
        const index = activeIds.indexOf(current);

        if (index < 0) return;

        const nextIndex =
          key === "j" ? Math.min(index + 1, activeIds.length - 1) : Math.max(index - 1, 0);

        const nextId = activeIds[nextIndex];

        if (!nextId || nextId === current) return;

        e.preventDefault();
        setCurrentId(nextId);
        focusElementById(nextId);

        return;
      }

      const action = shortcutAction(key);

      if (!action) return;

      const button = document
        .getElementById(current)
        ?.querySelector<HTMLButtonElement>(`[data-action="${action}"]`);

      if (!button || button.disabled) return;

      e.preventDefault();
      button.click();
    };

    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIds, current]);

  // After a decision, move to the next item so a keyboard or screen-reader user carries on from there.
  useLayoutEffect(() => {
    if (!focusNext.current) return;

    const target = document.getElementById(focusNext.current);

    focusNext.current = null;
    target?.focus({ preventScroll: true });

    const reducedMotion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    target?.scrollIntoView({ block: "nearest", behavior: reducedMotion ? "auto" : "smooth" });
  }, [elements, reports]);

  const settle = async (el: Element, status: number, verb: string, revise?: boolean) => {
    if (status === 409) {
      setNote({
        text: `${itemName(el)} was already decided; the sheet now shows its current state.`,
      });
    } else if (revise) {
      focusNext.current = el.id;
      setNote({ text: `${numbers.get(el.id)} ${itemName(el)} ${verb}.` });
    } else {
      const remainingReported = reported.filter((e) => e.id !== el.id);

      const after = elements.map((e) =>
        e.id === el.id ? { ...e, status: "accepted" as const } : e,
      );

      const next = remainingReported[0]?.id ?? nextAfter(elements, after, el.id) ?? null;

      focusNext.current = next ?? "progress";
      setCurrentId(next);
      setNote({ text: `${numbers.get(el.id)} ${itemName(el)} ${verb}.` });
    }

    await router.invalidate();
  };

  const decide: Decide = async (el, action, revise) => {
    const res = await api.elements[":id"].decide.$post({
      param: { id: el.id },
      json: { action, shownAt: revise ? undefined : shownAt.current, revise },
    });

    if (!res.ok && res.status !== 409) {
      setNote({ text: `${itemName(el)} was not saved. Try again.`, error: true });

      return;
    }

    const hadReports = (reportsByElement.get(el.id)?.length ?? 0) > 0;

    const verb = revise
      ? action === "reject"
        ? "hidden from students"
        : "restored to students"
      : action === "reject"
        ? "rejected, hidden from students"
        : hadReports
          ? "kept as is and student report resolved"
          : "accepted and released to students";

    await settle(el, res.status, verb, revise);
  };

  const save: Save = async (el, content: Content, revise) => {
    const res = await api.elements[":id"].edit.$post({
      param: { id: el.id },
      json: { content, shownAt: revise ? undefined : shownAt.current, revise },
    });

    if (res.status === 400) {
      const body = await res.json();

      const problem =
        "field" in body
          ? body
          : { field: "kind", message: "The edit did not have the expected fields." };

      setNote({ text: `${itemName(el)} was not saved. ${problem.message}`, error: true });

      return problem;
    }

    if (!res.ok && res.status !== 409) {
      setNote({ text: `${itemName(el)} was not saved. Try again.`, error: true });

      return null;
    }

    await settle(
      el,
      res.status,
      revise
        ? `updated to v${el.version + 1} and released to students`
        : "edited and released to students",
      revise,
    );

    return null;
  };

  const copyStudentLink = async () => {
    const url = `${window.location.origin}/decks/${deck.id}/student`;

    try {
      await navigator.clipboard.writeText(url);
      setNote({ text: "Student link copied to clipboard." });
    } catch {
      setNote({ text: `Copy this student link: ${url}` });
    }
  };

  const acceptClean = async () => {
    setBulkBusy(true);
    const res = await api.decks[":id"]["accept-clean"].$post({ param: { id: deck.id } });
    const { accepted } = await res.json();

    setNote({
      text: `${plural(accepted, "item")} that passed every check accepted and released to students.`,
    });
    focusNext.current = reported[0]?.id ?? flagged[0]?.id ?? "progress";
    setCurrentId(reported[0]?.id ?? flagged[0]?.id ?? null);
    setBulkBusy(false);
    await router.invalidate();
  };

  const median = stats.median_seconds == null ? null : `${stats.median_seconds.toFixed(1)} s`;

  const row = (el: Element) => (
    <ReviewItem
      key={el.id}
      deckId={deck.id}
      el={el}
      no={numbers.get(el.id) ?? ""}
      reports={reportsByElement.get(el.id) ?? []}
      current={el.id === current}
      onFocusItem={(id) => {
        if (activeQueue.some((item) => item.id === id)) setCurrentId(id);
      }}
      onDecide={decide}
      onSave={save}
    />
  );

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="text-[2rem] leading-tight font-bold">Verify before students see it</h1>
        <p className="text-sm text-ink-soft">
          {elements.length} items &middot; {deck.pageCount} slides &middot; flagged first
        </p>
      </div>
      <p className="mt-2 max-w-[70ch] text-ink-soft">
        Compare Samata&rsquo;s accessible version with the original slide. Accepting an item makes
        it available to students immediately.
      </p>
      <div className="grid gap-x-10 mt-8 gap-y-8 lg:grid-cols-[19rem_minmax(0,1fr)]">
        <aside className="space-y-5 self-start lg:sticky lg:top-24" aria-label="Deck">
          <div>
            <p className="text-xl leading-snug font-bold">{deck.title}</p>
            <p className="mt-1 text-ink-soft">{deck.course}</p>
          </div>
          <DemoNote deck={deck} />

          <Tally
            verified={totalVerified}
            total={elements.length}
            released={released}
            reported={reports.length}
            flagged={flagged.length}
            clean={clean.length}
            median={median}
          />
          <Note note={note} />

          {clean.length > 0 && (
            <Button
              variant={flagged.length === 0 && reported.length === 0 ? "primary" : "outline"}
              className="h-auto w-full py-2.5 whitespace-normal"
              onClick={acceptClean}
              disabled={bulkBusy}
            >
              {bulkBusy ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="animate-spin motion-reduce:animate-none"
                />
              ) : (
                <ListChecks aria-hidden="true" />
              )}
              Accept and release {clean.length} items
            </Button>
          )}
          <div className="flex flex-col gap-2">
            <Button asChild variant="ghost" className="w-full">
              <Link
                to="/decks/$id/student"
                params={{ id: deck.id }}
                search={{ profile: "screen-reader", preview: "1" }}
              >
                Open the student view
              </Link>
            </Button>
            {released > 0 && (
              <Button type="button" variant="ghost" className="w-full" onClick={copyStudentLink}>
                <Copy aria-hidden="true" />
                Copy student link
              </Button>
            )}
          </div>
          {/* Keyboard shortcuts mean nothing on a phone, and the list would push the queue further down. */}
          {activeQueue.length > 0 && (
            <div className="hidden lg:block">
              <ShortcutHint />
            </div>
          )}
        </aside>

        <div className="min-w-0">
          <div className="overflow-hidden rounded-xl border border-rule bg-sheet shadow-[0_1px_2px_rgb(0_0_0/0.03)]">
            {/* The stub above the perforation: everything here has been decided. */}
            <section aria-labelledby="done-h" className="bg-sheet">
              <h2 id="done-h" className="sr-only">
                Reviewed ({totalVerified})
              </h2>
              {done.length === 0 ? (
                <p className="px-5 py-4 text-[0.9375rem] text-ink-soft">
                  No items reviewed yet. Accepted and rejected items appear here.
                </p>
              ) : (
                <>
                  <button
                    type="button"
                    aria-expanded={showDone}
                    aria-controls="done-list"
                    onClick={() => setShowDone(!showDone)}
                    className="flex w-full cursor-pointer items-center gap-2 px-5 py-4 text-left font-semibold text-ink hover:bg-band sm:px-6"
                  >
                    <ChevronRight
                      aria-hidden="true"
                      className={cn("size-4 transition-transform", showDone && "rotate-90")}
                    />
                    Reviewed ({totalVerified}): {released} released to students, {rejected} rejected
                    {reported.length > 0 && ` (${reported.length} reported below)`}
                  </button>
                  {showDone && <div id="done-list">{done.map(row)}</div>}
                </>
              )}
            </section>

            {/* Keyed on the count, so each item that crosses the line replays the pulse once. */}
            <div
              key={released}
              className="release-line flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-rule bg-desk/60 px-5 py-2 text-sm font-semibold text-green sm:px-6"
            >
              <Scissors aria-hidden="true" className="size-4 shrink-0 -scale-x-100" />
              <span aria-hidden="true" className="perforation h-[2px] min-w-0 flex-1" />
              <span className="w-full text-right sm:w-auto">
                Available to students: <span className="font-mono tabular-nums">{released}</span> of{" "}
                <span className="font-mono tabular-nums">{elements.length}</span> items
              </span>
            </div>

            {activeQueue.length === 0 ? (
              <div className="space-y-4 border-t border-rule px-5 py-8">
                <p className="flex items-center gap-2 text-lg font-semibold text-green">
                  <CircleCheck aria-hidden="true" className="size-5" />
                  Review complete. {plural(released, "item")} available to students.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="primary">
                    <Link
                      to="/decks/$id/student"
                      params={{ id: deck.id }}
                      search={{ profile: "screen-reader", preview: "1" }}
                    >
                      Open the student view
                    </Link>
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {reported.length > 0 && (
                  <Group
                    id="reported-h"
                    title={`Reported by students (${reported.length})`}
                    count={reported.length}
                    empty=""
                  >
                    <p className="px-5 pb-3 text-[0.9375rem]">
                      Students reported an issue on these released items. Edit to fix and resolve,
                      keep as is, or hide from students.
                    </p>
                    {reported.map(row)}
                  </Group>
                )}
                <Group
                  id="flagged-h"
                  title={`Needs a closer look (${flagged.length})`}
                  count={flagged.length}
                  empty="Nothing flagged is waiting for you."
                >
                  {flagged.length > 0 && (
                    <p className="px-5 pb-3 text-[0.9375rem]">
                      A check found a possible mismatch or could not verify part of the item.
                      Compare with the slide before deciding.
                    </p>
                  )}
                  {flagged.map(row)}
                </Group>
                <Group
                  id="clean-h"
                  title={`Passed automated checks (${clean.length})`}
                  count={clean.length}
                  empty="No items that passed automated checks are waiting."
                >
                  {clean.length > 0 && (
                    <p className="px-5 pb-3 text-[0.9375rem]">
                      Automated checks found no issues. Review the items before accepting them
                      together or one by one.
                    </p>
                  )}
                  {clean.map(row)}
                </Group>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

function Group({
  id,
  title,
  count,
  empty,
  children,
}: {
  id: string;
  title: string;
  count: number;
  empty: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="border-t border-rule">
      <h2 id={id} tabIndex={-1} className="scroll-mt-24 px-5 pt-7 pb-3 text-lg font-bold sm:px-6">
        {title}
      </h2>
      {count ? children : <p className="px-5 pb-5 text-ink-soft">{empty}</p>}
    </section>
  );
}

function Tally(t: {
  verified: number;
  total: number;
  released: number;
  reported: number;
  flagged: number;
  clean: number;
  median: string | null;
}) {
  const red = t.flagged > 0 && "font-bold text-red";
  const redReport = t.reported > 0 && "font-bold text-red";

  return (
    <div id="progress" tabIndex={-1} className="outline-none">
      <h2 className="sr-only">Progress</h2>
      <p className="font-bold">
        {t.verified} of {plural(t.total, "item")} reviewed
      </p>
      <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-2 border-y border-rule py-3 text-[0.9375rem]">
        <dt>Released to students</dt>
        <dd className="text-right font-mono">{t.released}</dd>
        {t.reported > 0 && (
          <>
            <dt className={cn(redReport)}>
              <a href="#reported-h">Student reports, open</a>
            </dt>
            <dd className={cn("text-right font-mono", redReport)}>{t.reported}</dd>
          </>
        )}
        <dt className={cn(red)}>
          {t.flagged > 0 ? <a href="#flagged-h">Flagged, waiting</a> : "Flagged, waiting"}
        </dt>
        <dd className={cn("text-right font-mono", red)}>{t.flagged}</dd>
        <dt>
          {t.clean > 0 ? <a href="#clean-h">Passed checks, waiting</a> : "Passed checks, waiting"}
        </dt>
        <dd className="text-right font-mono">{t.clean}</dd>
        {t.median && (
          <>
            <dt>Median time per item</dt>
            <dd className="text-right font-mono">{t.median}</dd>
          </>
        )}
      </dl>
    </div>
  );
}

// One live region for every decision, so a screen reader hears each outcome once.
function Note({ note }: { note: { text: string; error?: boolean } | null }) {
  const Icon = note?.error ? CircleAlert : CircleCheck;

  return (
    <p
      role="status"
      className={cn(
        "min-h-6 text-[0.9375rem]",
        note?.error ? "font-bold text-red" : "text-green",
        !note && "sr-only",
      )}
    >
      {note && (
        <span className="flex gap-1.5">
          <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {note.text}
        </span>
      )}
    </p>
  );
}
