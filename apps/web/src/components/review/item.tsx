import type { Content, Element } from "@samata/api/domain";
import { Check, CircleCheck, EyeOff, Flag, Pencil, X, ZoomIn } from "lucide-react";
import { useState } from "react";
import { ContentView } from "@/components/content.tsx";
import { Button } from "@/components/ui/button.tsx";
import { cn } from "@/lib/utils.ts";
import { Editor, type Problem } from "./editor.tsx";

export type Decide = (el: Element, action: "accept" | "reject") => Promise<void>;

export type Save = (el: Element, content: Content) => Promise<Problem | null>;

// Crops of one deck share one slide-to-screen scale, so a small region is not blown up and a wide one not
// shrunk to illegibility next to its neighbours. Only a crop wider than the column is scaled down to fit.
const CROP_SCALE = 0.6;

function SlideCrop({ src, alt }: { src: string; alt: string }) {
  const [width, setWidth] = useState<number | undefined>();

  return (
    <div className="space-y-1.5">
      <img
        src={src}
        alt={alt}
        onLoad={(e) => setWidth(Math.round(e.currentTarget.naturalWidth * CROP_SCALE))}
        style={{ width }}
        className="h-auto max-w-full rounded-sm border border-rule bg-white"
      />
      <a
        href={src}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 text-sm text-green"
      >
        <ZoomIn aria-hidden="true" className="size-3.5" />
        Open at full size<span className="sr-only"> ({alt}, new tab)</span>
      </a>
    </div>
  );
}

export const itemName = (el: Element) => `Slide ${el.page}, ${el.content.kind}`;

// One line of the sheet: its tractor hole, sheet number, the slide region, Samata's version and the decision.
export function ReviewItem({
  deckId,
  el,
  no,
  onDecide,
  onSave,
  current,
}: {
  deckId: string;
  el: Element;
  no: string;
  current: boolean;
  onDecide: Decide;
  onSave: Save;
}) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const flagged = el.checks.flatMap((c) => c.cells ?? []);
  const done = el.status !== "draft";
  const isFlagged = el.checks.length > 0 && !done;

  const decide = async (action: "accept" | "reject") => {
    setBusy(true);
    await onDecide(el, action);
    setBusy(false);
  };

  const save = async (content: Content) => {
    setBusy(true);
    const refused = await onSave(el, content);

    setProblem(refused);
    setBusy(false);

    if (!refused) setEditing(false);
  };

  return (
    <article
      id={el.id}
      tabIndex={-1}
      aria-labelledby={`${el.id}-h`}
      className={cn(
        "relative grid scroll-mt-6 grid-cols-[2.5rem_minmax(0,1fr)] border-b border-rule even:bg-band",
        "transition-[box-shadow,background-color] duration-200 ease-out",
        current &&
          "z-10 bg-sheet shadow-lift outline-2 outline-solid -outline-offset-2 outline-green",
        "focus-within:z-10 focus-within:bg-sheet focus-within:shadow-lift focus-within:outline-2 focus-within:outline-solid focus-within:-outline-offset-2 focus-within:outline-green",
        "focus:z-10 focus:bg-sheet focus:shadow-lift focus:outline-2 focus:outline-solid focus:-outline-offset-2 focus:outline-green",
      )}
    >
      {/* Tractor hole: red ring flagged, open waiting, filled once decided. Status is also given in text. */}
      <div
        aria-hidden="true"
        className="flex justify-center border-r border-dashed border-rule-strong pt-6"
      >
        <Hole el={el} />
      </div>

      <div className="grid gap-x-6 gap-y-4 px-5 py-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_11rem]">
        <div className="min-w-0">
          <h3 id={`${el.id}-h`} className="mb-2 flex items-baseline gap-2 text-sm text-ink-soft">
            <span className="font-mono font-bold text-ink">{no}</span>
            <span>{itemName(el)}, slide region</span>
          </h3>
          <SlideCrop
            src={`/review/decks/${deckId}/crop/${el.id}.png`}
            alt={`Original ${el.content.kind} from slide ${el.page}`}
          />
        </div>

        <div className="min-w-0 space-y-3">
          <p className="text-sm text-ink-soft">
            Samata&rsquo;s version, {el.author === "lecturer" ? "edited by lecturer" : "AI draft"}
          </p>
          {isFlagged && (
            <div className="space-y-1 text-red">
              <p className="flex items-center gap-1.5 font-bold">
                <Flag aria-hidden="true" className="size-4" />
                Why this was flagged
              </p>
              <ul className="space-y-0.5 pl-6 text-[0.9375rem]">
                {el.checks.map((c, i) => (
                  <li key={i}>{c.message}</li>
                ))}
              </ul>
              {flagged.length > 0 && (
                <p className="pl-6 text-sm">
                  The highlighted cell is the value to compare with the slide.
                </p>
              )}
            </div>
          )}
          <div className="rounded-sm bg-sheet/60">
            <ContentView content={el.content} view="review" flagged={isFlagged ? flagged : []} />
          </div>
          {done && <Decided el={el} />}
        </div>

        {!done && !editing && (
          <div className="flex flex-wrap content-start gap-2 xl:flex-col">
            <Button
              variant={current && !isFlagged ? "primary" : "outline"}
              onClick={() => decide("accept")}
              disabled={busy}
            >
              <Check aria-hidden="true" />
              {isFlagged ? "Accept as is" : "Accept"}
              <span className="sr-only"> {no}</span>
            </Button>
            <Button
              variant={current && isFlagged ? "primary" : "outline"}
              onClick={() => setEditing(true)}
              disabled={busy}
            >
              <Pencil aria-hidden="true" />
              Edit<span className="sr-only"> {no}</span>
            </Button>
            <Button variant="danger" onClick={() => decide("reject")} disabled={busy}>
              <X aria-hidden="true" />
              Reject<span className="sr-only"> {no}</span>
            </Button>
          </div>
        )}

        {editing && (
          <div className="rounded-md border border-rule-strong bg-sheet p-5 xl:col-span-3">
            <Editor
              id={el.id}
              content={el.content}
              flagged={flagged}
              problem={problem}
              saving={busy}
              onSave={save}
              onCancel={() => {
                setEditing(false);
                setProblem(null);
                document.getElementById(el.id)?.focus();
              }}
            />
          </div>
        )}
      </div>
    </article>
  );
}

function Hole({ el }: { el: Element }) {
  const tone =
    el.status === "accepted"
      ? "border-green bg-green"
      : el.status === "rejected"
        ? "border-ink-soft bg-ink-soft"
        : el.checks.length > 0
          ? "border-[2.5px] border-red"
          : "border-rule-strong";

  return <span className={cn("size-3.5 rounded-full border-[1.5px] bg-desk", tone)} />;
}

function Decided({ el }: { el: Element }) {
  const accepted = el.status === "accepted";
  const Icon = accepted ? CircleCheck : EyeOff;

  const text = !accepted
    ? "Rejected, hidden from students"
    : el.author === "lecturer"
      ? "Edited and released to students"
      : "Accepted and released to students";

  return (
    <p
      className={cn(
        "flex items-center gap-1.5 font-bold",
        accepted ? "text-green" : "text-ink-soft",
      )}
    >
      <Icon aria-hidden="true" className="size-4" />
      {text}
    </p>
  );
}
