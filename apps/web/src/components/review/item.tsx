import type {
  BBox,
  Check as CheckResult,
  Content,
  Element,
  ElementVersion,
  ReportReason,
  StudentReport,
} from "@samata/api/domain";
import {
  Check,
  CircleCheck,
  ExternalLink,
  EyeOff,
  Flag,
  History,
  LoaderCircle,
  Maximize2,
  MessageSquareWarning,
  Pencil,
  X,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ContentView } from "@/components/content.tsx";
import { Button } from "@/components/ui/button.tsx";
import { api } from "@/lib/api.ts";
import { cn } from "@/lib/utils.ts";
import { Editor, type Problem } from "./editor.tsx";

export type Decide = (el: Element, action: "accept" | "reject", revise?: boolean) => Promise<void>;

export type Save = (el: Element, content: Content, revise?: boolean) => Promise<Problem | null>;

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
  compactHeight = false,
}: {
  src: string;
  pageSrc: string;
  bbox: BBox;
  alt: string;
  title: string;
  highlighted: boolean;
  compactHeight?: boolean;
}) {
  const [width, setWidth] = useState<number | undefined>();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"slide" | "crop">("slide");
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    const node = dialog.current;

    if (!node) return;

    if (open && !node.open) {
      node.showModal();
    } else if (!open && node.open) {
      node.close();
    }
  }, [open]);

  const closeDialog = () => {
    setOpen(false);
    requestAnimationFrame(() => trigger.current?.focus());
  };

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
        loading="lazy"
        decoding="async"
        onLoad={(e) => setWidth(readableCropWidth(e.currentTarget.naturalWidth))}
        style={{ width }}
        className={cn(
          "h-auto max-w-full rounded-sm border border-rule bg-slide-paper",
          compactHeight && "max-h-24 w-auto object-contain",
        )}
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <button
          ref={trigger}
          type="button"
          data-action="inspect"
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
          aria-labelledby={titleId}
          onClose={closeDialog}
          onClick={(e) => {
            if (e.target === dialog.current) closeDialog();
          }}
          className="m-auto w-[min(94vw,64rem)] max-w-none rounded-md border border-rule-strong bg-sheet p-0 text-ink shadow-lift backdrop:bg-backdrop"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-5 py-3.5">
            <h2 id={titleId} className="text-lg font-bold">
              {title}
            </h2>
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
              <Button type="button" size="sm" variant="outline" onClick={closeDialog}>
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
                  decoding="async"
                  className="block max-h-[70vh] w-auto max-w-full rounded-sm border border-rule bg-slide-paper"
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
                decoding="async"
                className="mx-auto block max-h-[70vh] w-auto max-w-full rounded-sm border border-rule bg-slide-paper"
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
              className="inline-flex min-h-8 items-center gap-1 font-bold text-green"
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

const valuesOf = (checks: CheckResult[], code: CheckResult["code"]) =>
  checks.filter((c) => c.code === code).flatMap((c) => c.values ?? []);

const list = (values: string[]) => values.join("; ");

const isAre = (values: string[]) => (values.length === 1 ? "is" : "are");

// The one comparison a lecturer needs before anything else: what the slide says against the draft.
export function evidenceLine(checks: CheckResult[]) {
  const invented = valuesOf(checks, "invented-number");
  const missing = valuesOf(checks, "missing-numbers");
  const has = (code: CheckResult["code"]) => checks.some((c) => c.code === code);

  if (invented.length && missing.length)
    return `The slide shows ${list(missing)}, but the draft says ${list(invented)}.`;

  if (invented.length)
    return `The draft has ${list(invented)}, which ${isAre(invented)} not on the slide.`;

  if (missing.length) return `The slide has ${list(missing)}, which the draft leaves out.`;

  if (has("unverifiable-numbers"))
    return "These numbers could not be checked automatically. Compare every value with the slide.";

  if (has("no-text-layer"))
    return "This slide has no text layer, so its numbers were not checked. Compare them by eye.";

  if (has("table-cell") || has("row-mismatch") || has("table-shape"))
    return "A table cell may not match the slide. Compare the highlighted cell.";

  if (has("unreadable-value")) return "The model could not read part of this figure.";

  return checks[0]?.message ?? "";
}

function WhyFlagged({ checks, cells }: { checks: CheckResult[]; cells: number }) {
  return (
    <div className="space-y-2 rounded-sm bg-red-wash px-3.5 py-3 text-red">
      <p className="flex items-start gap-1.5 font-bold">
        <Flag aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>
          <span className="sr-only">Flagged: </span>
          {evidenceLine(checks)}
        </span>
      </p>
      {cells > 0 && (
        <p className="pl-6 text-sm">The highlighted cell is the value to compare with the slide.</p>
      )}
      <details className="pl-6 text-sm">
        <summary className="cursor-pointer font-bold">All checks ({checks.length})</summary>
        <ul className="mt-1 list-disc space-y-0.5 pl-5">
          {checks.map((c, i) => (
            <li key={i}>{c.message}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}

// Releasing an item that still carries a flag takes a second, deliberate step that restates the evidence.
function ConfirmRelease({
  evidence,
  busy,
  onRelease,
  onEdit,
  onCancel,
}: {
  evidence: string;
  busy: boolean;
  onRelease: () => void;
  onEdit: () => void;
  onCancel: () => void;
}) {
  const message = useRef<HTMLParagraphElement>(null);
  const id = useId();

  useEffect(() => {
    message.current?.focus();
  }, []);

  return (
    <div
      role="group"
      aria-labelledby={id}
      className="space-y-3 rounded-md border-2 border-red bg-sheet p-4"
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
    >
      <p ref={message} id={id} tabIndex={-1} className="font-bold text-ink outline-none">
        Release this item with its flag still open? {evidence} Students will get it exactly as
        shown.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={onEdit} disabled={busy}>
          <Pencil aria-hidden="true" />
          Fix it first
        </Button>
        <Button variant="danger" onClick={onRelease} disabled={busy}>
          <Check aria-hidden="true" />
          Release anyway
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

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

function VersionHistory({
  elementId,
  currentVersion,
  no,
}: {
  elementId: string;
  currentVersion: number;
  no: string;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [loadedFor, setLoadedFor] = useState<number | null>(null);
  const [versions, setVersions] = useState<ElementVersion[]>([]);
  const panelId = useId();

  const toggle = async () => {
    if (open) {
      setOpen(false);

      return;
    }

    setOpen(true);

    if (loadedFor === currentVersion) return;

    setLoading(true);
    setError(false);

    try {
      const res = await api.elements[":id"].versions.$get({ param: { id: elementId } });

      if (!res.ok) {
        setError(true);
      } else {
        const body = await res.json();

        setVersions(body.versions);
        setLoadedFor(currentVersion);
      }
    } catch {
      setError(true);
    }

    setLoading(false);
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => void toggle()}
        className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-sm font-bold text-green underline underline-offset-4 hover:no-underline"
      >
        <History aria-hidden="true" className="size-3.5" />
        {open ? "Hide version history" : "Version history"}
        <span className="sr-only">
          {" "}
          ({no}, {currentVersion} versions)
        </span>
      </button>

      {open && (
        <div
          id={panelId}
          className="space-y-3 rounded-sm border border-rule bg-band/50 p-3.5 text-sm"
        >
          {loading ? (
            <p role="status" className="flex items-center gap-1.5 text-ink-soft">
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin motion-reduce:animate-none"
              />
              Loading version history&hellip;
            </p>
          ) : error ? (
            <p role="alert" className="font-bold text-red">
              Could not load version history. Try closing and opening again.
            </p>
          ) : (
            <ol className="space-y-3">
              {versions.map((v) => (
                <li
                  key={v.version}
                  className="space-y-2 border-b border-rule pb-3 last:border-b-0 last:pb-0"
                >
                  <p className="font-bold text-ink">
                    v<span className="font-mono tabular-nums">{v.version}</span> &middot;{" "}
                    {v.author === "lecturer" ? "Edited by lecturer" : "AI draft"}
                    {v.checks.length > 0 && (
                      <span className="ml-2 text-red">
                        ({v.checks.length} {v.checks.length === 1 ? "flag" : "flags"})
                      </span>
                    )}
                  </p>
                  {v.checks.length > 0 && (
                    <ul className="list-disc space-y-0.5 pl-5 text-red">
                      {v.checks.map((c, i) => (
                        <li key={i}>{c.message}</li>
                      ))}
                    </ul>
                  )}
                  <div className="rounded-sm border border-rule bg-sheet p-3 text-base">
                    <ContentView content={v.content} view="review" />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}

function ItemActions({
  name,
  current,
  isFlagged,
  hasReports,
  busy,
  onAccept,
  onEdit,
  onReject,
}: {
  name: string;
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
    <div className="flex flex-wrap items-center gap-2 border-t border-rule pt-3">
      <Button
        data-action="accept"
        variant={current && !needsAttention ? "primary" : "outline"}
        onClick={onAccept}
        disabled={busy}
      >
        <Check aria-hidden="true" />
        {hasReports ? "Keep as is" : isFlagged ? "Accept as is" : "Accept"}
        <span className="sr-only">, {name}</span>
      </Button>
      <Button
        data-action="edit"
        variant={current && needsAttention ? "primary" : "outline"}
        onClick={onEdit}
        disabled={busy}
      >
        <Pencil aria-hidden="true" />
        {hasReports ? "Edit & resolve" : "Edit"}
        <span className="sr-only">, {name}</span>
      </Button>
      <Button data-action="reject" variant="danger" onClick={onReject} disabled={busy}>
        <X aria-hidden="true" />
        {hasReports ? "Hide item" : "Reject"}
        <span className="sr-only">, {name}</span>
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
  onFocusItem,
  current,
}: {
  deckId: string;
  el: Element;
  no: string;
  reports?: StudentReport[];
  current: boolean;
  onDecide: Decide;
  onSave: Save;
  onFocusItem?: (id: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [confirming, setConfirming] = useState(false);
  const name = `${no}, ${itemName(el)}`;
  const flagged = el.checks.flatMap((c) => c.cells ?? []);
  const hasReports = reports.length > 0;
  const done = el.status !== "draft" && !hasReports;
  const isFlagged = el.checks.length > 0 && el.status === "draft";

  const decide = async (action: "accept" | "reject", revise = false) => {
    setBusy(true);
    await onDecide(el, action, revise);
    setBusy(false);
  };

  const save = async (content: Content) => {
    setBusy(true);
    const refused = await onSave(el, content, done);

    setProblem(refused);
    setBusy(false);

    if (!refused) setEditing(false);
  };

  return (
    <article
      id={el.id}
      tabIndex={-1}
      aria-labelledby={`${el.id}-h`}
      data-review-editing={editing || undefined}
      onFocus={() => onFocusItem?.(el.id)}
      className={rowClass(current)}
    >
      {/* Tractor hole: red ring flagged/reported, open waiting, filled once decided. Status is also given in text. */}
      <div
        aria-hidden="true"
        className="hidden justify-center border-r border-dashed border-rule-strong pt-6 sm:flex"
      >
        <Hole el={el} reported={hasReports} />
      </div>

      {/* Editing stacks the slide region above the editor so the grid gets the full width. */}
      <div
        className={cn(
          "grid min-w-0 grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-4 px-4 py-5 sm:px-5",
          !editing && "xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.2fr)]",
        )}
      >
        <div className={cn("min-w-0", editing && "max-w-2xl")}>
          <h3 id={`${el.id}-h`} className="mb-2 flex items-center gap-2 text-sm text-ink-soft">
            <span aria-hidden="true" className="inline-flex sm:hidden">
              <Hole el={el} reported={hasReports} />
            </span>
            <span className="font-mono font-bold tabular-nums text-ink">{no}</span>
            <span>{itemName(el)}, slide region</span>
          </h3>
          <SlideCrop
            src={`/review/decks/${deckId}/crop/${el.id}.png`}
            pageSrc={`/review/decks/${deckId}/page/${el.page}.png`}
            bbox={el.bbox}
            alt={`Original ${el.content.kind} from slide ${el.page}`}
            title={`${no} ${itemName(el)}`}
            highlighted={isFlagged || hasReports}
            compactHeight={el.content.kind === "heading"}
          />
        </div>

        <div className="min-w-0 space-y-3">
          <p className="text-sm text-ink-soft">
            Samata&rsquo;s version, {el.author === "lecturer" ? "edited by lecturer" : "AI draft"}
            {el.version > 1 && (
              <>
                {" "}
                (v<span className="font-mono tabular-nums">{el.version}</span>)
              </>
            )}
          </p>
          {el.version > 1 && (
            <VersionHistory elementId={el.id} currentVersion={el.version} no={no} />
          )}
          {hasReports && <StudentReportsBox reports={reports} />}
          {isFlagged && <WhyFlagged checks={el.checks} cells={flagged.length} />}

          {editing ? (
            <div
              className="min-w-0 rounded-md border border-rule-strong bg-sheet p-4 sm:p-5"
              onKeyDown={(e) => {
                if (e.key !== "Escape") return;

                setEditing(false);
                setProblem(null);
                document.getElementById(el.id)?.focus();
              }}
            >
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
          ) : (
            <>
              <div className="min-w-0">
                <ContentView
                  content={el.content}
                  view="review"
                  flagged={isFlagged ? flagged : []}
                />
              </div>
              {done && (
                <DoneActions
                  el={el}
                  name={name}
                  busy={busy}
                  onEdit={() => setEditing(true)}
                  onToggle={() => void decide(el.status === "accepted" ? "reject" : "accept", true)}
                />
              )}
              {!done && confirming && (
                <ConfirmRelease
                  evidence={evidenceLine(el.checks)}
                  busy={busy}
                  onRelease={() => {
                    setConfirming(false);
                    void decide("accept");
                  }}
                  onEdit={() => {
                    setConfirming(false);
                    setEditing(true);
                  }}
                  onCancel={() => {
                    setConfirming(false);
                    document.getElementById(el.id)?.focus();
                  }}
                />
              )}
              {!done && !confirming && (
                <ItemActions
                  name={name}
                  current={current}
                  isFlagged={isFlagged}
                  hasReports={hasReports}
                  busy={busy}
                  onAccept={() => (isFlagged ? setConfirming(true) : void decide("accept"))}
                  onEdit={() => setEditing(true)}
                  onReject={() => void decide("reject")}
                />
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
}

// A decided item stays editable, and its release can be withdrawn or restored.
function DoneActions({
  el,
  name,
  busy,
  onEdit,
  onToggle,
}: {
  el: Element;
  name: string;
  busy: boolean;
  onEdit: () => void;
  onToggle: () => void;
}) {
  const accepted = el.status === "accepted";

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-3">
      <Decided el={el} />
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" variant="outline" onClick={onEdit} disabled={busy}>
          <Pencil aria-hidden="true" />
          Edit<span className="sr-only">, {name}</span>
        </Button>
        <Button size="sm" variant="ghost" onClick={onToggle} disabled={busy}>
          {accepted ? <EyeOff aria-hidden="true" /> : <Check aria-hidden="true" />}
          {accepted ? "Hide from students" : "Restore to students"}
          <span className="sr-only">, {name}</span>
        </Button>
      </div>
    </div>
  );
}

// The item to check next is lifted off the sheet and outlined.
const rowClass = (current: boolean) =>
  cn(
    "relative grid scroll-mt-6 grid-cols-[minmax(0,1fr)] border-b border-rule even:bg-band sm:grid-cols-[2.5rem_minmax(0,1fr)]",
    "transition-[box-shadow,background-color] duration-200 ease-out",
    current && "z-10 bg-sheet shadow-lift outline-2 outline-solid -outline-offset-2 outline-green",
  );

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
