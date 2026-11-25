import type { BBox, Content, Element, ReportReason, StudentReport } from "@samata/api/domain";
import {
  Check,
  CircleCheck,
  ExternalLink,
  EyeOff,
  Flag,
  Maximize2,
  MessageSquareWarning,
  Pencil,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ContentView } from "@/components/content.tsx";
import { Button } from "@/components/ui/button.tsx";
import { cn } from "@/lib/utils.ts";
import { Editor, type Problem } from "./editor.tsx";

export type Decide = (el: Element, action: "accept" | "reject") => Promise<void>;

export type Save = (el: Element, content: Content) => Promise<Problem | null>;

const REASON_LABEL: Record<ReportReason, string> = {
  "wrong-number": "Wrong number or data",
  "missing-info": "Missing information from the slide",
  "unclear-description": "Unclear image or chart description",
  formatting: "Hard to read structure or layout",
  other: "Other issue",
};

const PROFILE_LABEL = {
  "screen-reader": "Screen reader",
  simplified: "Simplified",
} as const;

// Crops share a readable slide-to-screen scale: small paragraph and list regions stay close to 1:1
// (never upscaled past natural pixels), while wider tables fit smoothly inside the column.
const CROP_SCALE = 0.85;
const MIN_READABLE_WIDTH = 440;

function readableCropWidth(naturalWidth: number) {
  return Math.min(
    naturalWidth,
    Math.max(Math.round(naturalWidth * CROP_SCALE), MIN_READABLE_WIDTH),
  );
}

function SlideCrop({
  src,
  pageSrc,
  bbox,
  alt,
  title,
  highlighted,
}: {
  src: string;
  pageSrc: string;
  bbox: BBox;
  alt: string;
  title: string;
  highlighted: boolean;
}) {
  const [width, setWidth] = useState<number | undefined>();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"slide" | "crop">("slide");
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialog.current;

    if (!node) return;

    if (open && !node.open) {
      node.showModal();
    } else if (!open && node.open) {
      node.close();
    }
  }, [open]);

  const [ymin, xmin, ymax, xmax] = bbox;

  const boxStyle = {
    top: `${ymin! / 10}%`,
    left: `${xmin! / 10}%`,
    height: `${(ymax! - ymin!) / 10}%`,
    width: `${(xmax! - xmin!) / 10}%`,
  };

  return (
    <div className="space-y-2">
      <img
        src={src}
        alt={alt}
        onLoad={(e) => setWidth(readableCropWidth(e.currentTarget.naturalWidth))}
        style={{ width }}
        className="h-auto max-w-full rounded-sm border border-rule bg-white"
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <button
          type="button"
          onClick={() => {
            setMode("slide");
            setOpen(true);
          }}
          className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 font-bold text-green underline underline-offset-4 hover:no-underline"
        >
          <Maximize2 aria-hidden="true" className="size-3.5" />
          Inspect slide
          <span className="sr-only"> ({title})</span>
        </button>
        <a
          href={src}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-8 items-center gap-1 text-ink-soft hover:text-green"
        >
          <ExternalLink aria-hidden="true" className="size-3.5" />
          Open crop<span className="sr-only"> ({alt}, new tab)</span>
        </a>
      </div>

      {open && (
        <dialog
          ref={dialog}
          aria-labelledby={`inspect-${title}`}
          onClose={() => setOpen(false)}
          onClick={(e) => {
            if (e.target === dialog.current) setOpen(false);
          }}
          className="m-auto w-[min(94vw,64rem)] max-w-none rounded-md border border-rule-strong bg-sheet p-0 text-ink shadow-lift backdrop:bg-black/55"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-5 py-3.5">
            <h4 id={`inspect-${title}`} className="text-lg font-bold">
              {title}
            </h4>
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Preview mode"
                className="inline-flex rounded-md border border-rule-strong p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={mode === "slide"}
                  onClick={() => setMode("slide")}
                  className={cn(
                    "min-h-8 cursor-pointer rounded-sm px-3 text-sm font-bold",
                    mode === "slide" ? "bg-green text-on-green" : "text-green hover:bg-band",
                  )}
                >
                  Full slide
                </button>
                <button
                  type="button"
                  aria-pressed={mode === "crop"}
                  onClick={() => setMode("crop")}
                  className={cn(
                    "min-h-8 cursor-pointer rounded-sm px-3 text-sm font-bold",
                    mode === "crop" ? "bg-green text-on-green" : "text-green hover:bg-band",
                  )}
                >
                  Cropped region
                </button>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)}>
                <X aria-hidden="true" />
                Close
              </Button>
            </div>
          </div>

          <div className="max-h-[78vh] overflow-auto bg-desk p-5">
            {mode === "slide" ? (
              <div className="relative mx-auto w-fit max-w-full">
                <img
                  src={pageSrc}
                  alt={`Full slide for ${title}`}
                  className="block max-h-[70vh] w-auto max-w-full rounded-sm border border-rule bg-white"
                />
                <div
                  aria-hidden="true"
                  style={boxStyle}
                  className={cn(
                    "pointer-events-none absolute rounded-sm border-[2.5px]",
                    highlighted ? "border-red bg-red/10" : "border-green bg-green/10",
                  )}
                />
              </div>
            ) : (
              <img
                src={src}
                alt={alt}
                className="mx-auto block max-h-[70vh] w-auto max-w-full rounded-sm border border-rule bg-white"
              />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule px-5 py-3 text-sm text-ink-soft">
            <span>
              {mode === "slide"
                ? "The outlined box marks the slide region linked to this item."
                : "Shown at full captured resolution."}
            </span>
            <a
              href={mode === "slide" ? pageSrc : src}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-bold text-green"
            >
              <ExternalLink aria-hidden="true" className="size-3.5" />
              Open image in new tab
            </a>
          </div>
        </dialog>
      )}
    </div>
  );
}

export const itemName = (el: Element) => `Slide ${el.page}, ${el.content.kind}`;

function StudentReportsBox({ reports }: { reports: StudentReport[] }) {
  return (
    <div className="space-y-1.5 rounded-sm bg-red-wash px-3.5 py-3 text-red">
      <p className="flex items-center gap-1.5 font-bold">
        <MessageSquareWarning aria-hidden="true" className="size-4 shrink-0" />
        Reported by students ({reports.length})
      </p>
      <ul className="space-y-1.5 pl-6 text-[0.9375rem]">
        {reports.map((r) => (
          <li key={r.id}>
            <span className="font-bold">{REASON_LABEL[r.reason]}</span>{" "}
            <span className="text-sm">({PROFILE_LABEL[r.profile]})</span>
            {r.note && <span className="block text-ink">{r.note}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ItemActions({
  no,
  current,
  isFlagged,
  hasReports,
  busy,
  onAccept,
  onEdit,
  onReject,
}: {
  no: string;
  current: boolean;
  isFlagged: boolean;
  hasReports: boolean;
  busy: boolean;
  onAccept: () => void;
  onEdit: () => void;
  onReject: () => void;
}) {
  const needsAttention = isFlagged || hasReports;

  return (
    <div className="flex flex-wrap content-start gap-2 xl:flex-col">
      <Button
        variant={current && !needsAttention ? "primary" : "outline"}
        onClick={onAccept}
        disabled={busy}
      >
        <Check aria-hidden="true" />
        {hasReports ? "Keep as is" : isFlagged ? "Accept as is" : "Accept"}
        <span className="sr-only"> {no}</span>
      </Button>
      <Button
        variant={current && needsAttention ? "primary" : "outline"}
        onClick={onEdit}
        disabled={busy}
      >
        <Pencil aria-hidden="true" />
        {hasReports ? "Edit & resolve" : "Edit"}
        <span className="sr-only"> {no}</span>
      </Button>
      <Button variant="danger" onClick={onReject} disabled={busy}>
        <X aria-hidden="true" />
        {hasReports ? "Hide item" : "Reject"}
        <span className="sr-only"> {no}</span>
      </Button>
    </div>
  );
}

// One line of the sheet: its tractor hole, sheet number, the slide region, Samata's version and the decision.
export function ReviewItem({
  deckId,
  el,
  no,
  reports = [],
  onDecide,
  onSave,
  current,
}: {
  deckId: string;
  el: Element;
  no: string;
  reports?: StudentReport[];
  current: boolean;
  onDecide: Decide;
  onSave: Save;
}) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const flagged = el.checks.flatMap((c) => c.cells ?? []);
  const hasReports = reports.length > 0;
  const done = el.status !== "draft" && !hasReports;
  const isFlagged = el.checks.length > 0 && el.status === "draft";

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
      {/* Tractor hole: red ring flagged/reported, open waiting, filled once decided. Status is also given in text. */}
      <div
        aria-hidden="true"
        className="flex justify-center border-r border-dashed border-rule-strong pt-6"
      >
        <Hole el={el} reported={hasReports} />
      </div>

      <div className="grid gap-x-6 gap-y-4 px-5 py-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_11rem]">
        <div className="min-w-0">
          <h3 id={`${el.id}-h`} className="mb-2 flex items-baseline gap-2 text-sm text-ink-soft">
            <span className="font-mono font-bold text-ink">{no}</span>
            <span>{itemName(el)}, slide region</span>
          </h3>
          <SlideCrop
            src={`/review/decks/${deckId}/crop/${el.id}.png`}
            pageSrc={`/review/decks/${deckId}/page/${el.page}.png`}
            bbox={el.bbox}
            alt={`Original ${el.content.kind} from slide ${el.page}`}
            title={`${no} ${itemName(el)}`}
            highlighted={isFlagged || hasReports}
          />
        </div>

        <div className="min-w-0 space-y-3">
          <p className="text-sm text-ink-soft">
            Samata&rsquo;s version, {el.author === "lecturer" ? "edited by lecturer" : "AI draft"}
          </p>
          {hasReports && <StudentReportsBox reports={reports} />}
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
          <ItemActions
            no={no}
            current={current}
            isFlagged={isFlagged}
            hasReports={hasReports}
            busy={busy}
            onAccept={() => void decide("accept")}
            onEdit={() => setEditing(true)}
            onReject={() => void decide("reject")}
          />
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

function Hole({ el, reported }: { el: Element; reported: boolean }) {
  const tone = reported
    ? "border-[2.5px] border-red"
    : el.status === "accepted"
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
