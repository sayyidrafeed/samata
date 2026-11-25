import type { CheckCode, Profile, ReportReason } from "@samata/api/domain";
import { Link, createFileRoute } from "@tanstack/react-router";
import { CircleCheck, Flag, ShieldCheck } from "lucide-react";
import { LecturerShell } from "@/components/brand.tsx";
import { Button } from "@/components/ui/button.tsx";
import { api, load } from "@/lib/api.ts";
import { usePage } from "@/lib/page.ts";
import { cn } from "@/lib/utils.ts";

export const Route = createFileRoute("/dashboard")({
  loader: async () => load(await api.dashboard.$get()),
  component: BarrierOverview,
});

const PROFILE_LABEL: Record<Profile, string> = {
  "screen-reader": "Screen reader (Pembaca layar)",
  simplified: "Simplified (Sederhana)",
};

const CHECK_INFO: Record<CheckCode, { label: string; meaning: string }> = {
  "invented-number": {
    label: "Number not on slide",
    meaning: "AI output contained a number that does not appear in the slide text layer.",
  },
  "table-cell": {
    label: "Table cell mismatch",
    meaning: "The two independent extractions disagreed on one or more cell values.",
  },
  "row-mismatch": {
    label: "Row alignment mismatch",
    meaning: "A table cell did not match the values on its corresponding slide row.",
  },
  "missing-numbers": {
    label: "Dropped slide numbers",
    meaning: "One or more numbers on the slide were omitted from the converted output.",
  },
  "table-shape": {
    label: "Table shape mismatch",
    meaning: "The two extractions produced different row or column counts.",
  },
  "unverifiable-numbers": {
    label: "Image-based table or chart",
    meaning:
      "Numbers were absent from the text layer (likely a pasted image) and required manual review.",
  },
  "no-text-layer": {
    label: "Scanned slide without text layer",
    meaning: "The slide had no extractable PDF text layer for automated number verification.",
  },
  "unreadable-value": {
    label: "Unreadable visual value",
    meaning: "The model explicitly flagged a label or value it could not read reliably.",
  },
};

const REASON_LABEL: Record<ReportReason, string> = {
  "wrong-number": "Wrong number or data",
  "missing-info": "Missing information from the slide",
  "unclear-description": "Unclear image or chart description",
  formatting: "Hard to read structure or layout",
  other: "Other issue",
};

function BarrierOverview() {
  const data = Route.useLoaderData();
  const { totals } = data;
  const median = totals.medianSeconds == null ? null : `${totals.medianSeconds.toFixed(1)} s`;

  usePage("Barrier overview — Samata", "en");

  return (
    <LecturerShell here="Barrier overview">
      <h1 className="text-[2rem] leading-tight font-bold">Barrier overview</h1>
      <p className="mt-2 max-w-[70ch] text-ink-soft">
        Aggregate view of slide accessibility barriers, reading profile usage and student error
        reports across your decks.
      </p>
      <p
        role="note"
        className="mt-4 flex max-w-[72ch] items-start gap-2 rounded-sm border border-dashed border-rule-strong bg-sheet px-4 py-3 text-sm"
      >
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-green" />
        <span>
          <b>Aggregate data only.</b> Samata does not store student identities, accounts or
          disability diagnoses. Reading profile counts reflect anonymous page opens.
        </span>
      </p>

      <div className="mt-8 grid gap-x-10 gap-y-8 lg:grid-cols-[19rem_minmax(0,1fr)]">
        <aside className="space-y-5 self-start lg:sticky lg:top-6" aria-label="Aggregate summary">
          <div>
            <h2 className="font-bold">Across all decks</h2>
            <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-2 border-y border-dashed border-rule-strong py-3 text-[0.9375rem]">
              <dt>Ready decks</dt>
              <dd className="text-right font-mono">
                {totals.decksReady} / {totals.decksTotal}
              </dd>
              <dt>Elements released</dt>
              <dd className="text-right font-mono">
                {totals.elementsReleased} / {totals.elementsTotal}
              </dd>
              <dt className={cn(totals.elementsFlagged > 0 && "font-bold text-red")}>
                Flagged drafts waiting
              </dt>
              <dd
                className={cn(
                  "text-right font-mono",
                  totals.elementsFlagged > 0 && "font-bold text-red",
                )}
              >
                {totals.elementsFlagged}
              </dd>
              <dt className={cn(totals.openReports > 0 && "font-bold text-red")}>
                Open student reports
              </dt>
              <dd
                className={cn(
                  "text-right font-mono",
                  totals.openReports > 0 && "font-bold text-red",
                )}
              >
                {totals.openReports}
              </dd>
              <dt>Resolved reports</dt>
              <dd className="text-right font-mono">{totals.resolvedReports}</dd>
              <dt>Student reading views</dt>
              <dd className="text-right font-mono">{totals.profileViews}</dd>
              {median && (
                <>
                  <dt>Median review time</dt>
                  <dd className="text-right font-mono">{median}</dd>
                </>
              )}
            </dl>
          </div>
          <Button asChild variant="outline" className="w-full">
            <Link to="/">Back to decks</Link>
          </Button>
        </aside>

        <div className="min-w-0 overflow-hidden rounded-md border border-rule bg-sheet">
          <section aria-labelledby="open-reports-h" className="px-5 py-5">
            <h2 id="open-reports-h" className="text-lg font-bold">
              Open student reports ({data.openReports.length})
            </h2>
            {data.openReports.length === 0 ? (
              <p className="mt-2 flex items-center gap-2 text-ink-soft">
                <CircleCheck aria-hidden="true" className="size-4 text-green" />
                No open student reports right now.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-[0.9375rem]">
                  <thead>
                    <tr className="border-b-2 border-ink">
                      <th scope="col" className="px-3 py-2 text-left font-bold">
                        Deck &amp; item
                      </th>
                      <th scope="col" className="px-3 py-2 text-left font-bold">
                        Barrier reported
                      </th>
                      <th scope="col" className="px-3 py-2 text-left font-bold">
                        Profile
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-bold">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.openReports.map((r) => (
                      <tr key={r.id} className="border-b border-rule even:bg-band">
                        <th scope="row" className="px-3 py-2.5 text-left font-normal">
                          <span className="font-bold">{r.deckTitle}</span>
                          <span className="block text-sm text-ink-soft">
                            {r.course} &middot; Slide {r.page}, {r.kind}
                          </span>
                        </th>
                        <td className="px-3 py-2.5">
                          <span className="flex items-center gap-1.5 font-bold text-red">
                            <Flag aria-hidden="true" className="size-3.5 shrink-0" />
                            {REASON_LABEL[r.reason]}
                          </span>
                          {r.note && <span className="mt-0.5 block text-sm">{r.note}</span>}
                        </td>
                        <td className="px-3 py-2.5 text-sm text-ink-soft">
                          {PROFILE_LABEL[r.profile]}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <Link
                            to="/decks/$id/review"
                            params={{ id: r.deckId }}
                            className="font-bold text-green"
                          >
                            Review
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-labelledby="profiles-h" className="border-t border-rule px-5 py-5">
            <h2 id="profiles-h" className="text-lg font-bold">
              Reading profile usage
            </h2>
            <p className="mt-1 text-sm text-ink-soft">
              Shows which accessible formats students open most often, without tracking individuals.
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-[0.9375rem]">
                <thead>
                  <tr className="border-b-2 border-ink">
                    <th scope="col" className="px-3 py-2 text-left font-bold">
                      Reading profile
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-bold">
                      Views
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-bold">
                      Share
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.profileDemand.map((row) => {
                    const pct =
                      totals.profileViews > 0
                        ? Math.round((row.views / totals.profileViews) * 100)
                        : 0;

                    return (
                      <tr key={row.profile} className="border-b border-rule even:bg-band">
                        <th scope="row" className="px-3 py-2.5 text-left font-normal">
                          <span>{PROFILE_LABEL[row.profile]}</span>
                          <div
                            aria-hidden="true"
                            className="mt-1.5 h-2 w-full max-w-xs overflow-hidden rounded-sm bg-rule"
                          >
                            <div className="h-full bg-green" style={{ width: `${pct}%` }} />
                          </div>
                        </th>
                        <td className="px-3 py-2.5 text-right font-mono">{row.views}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{pct}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section aria-labelledby="checks-h" className="border-t border-rule px-5 py-5">
            <h2 id="checks-h" className="text-lg font-bold">
              Slide barriers caught before release
            </h2>
            <p className="mt-1 text-sm text-ink-soft">
              Counts every automated check flag raised on initial AI drafts (version 1), so
              recurring slide problems stay visible even after lecturers fix them.
            </p>
            {data.checkBarriers.length === 0 ? (
              <p className="mt-3 text-ink-soft">
                No automated check flags recorded yet. Load or upload a deck to see barrier
                diagnostics.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-[0.9375rem]">
                  <thead>
                    <tr className="border-b-2 border-ink">
                      <th scope="col" className="px-3 py-2 text-left font-bold">
                        Barrier type
                      </th>
                      <th scope="col" className="px-3 py-2 text-left font-bold">
                        What it means
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-bold">
                        Flags
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.checkBarriers.map((b) => {
                      const info = CHECK_INFO[b.code];

                      return (
                        <tr key={b.code} className="border-b border-rule even:bg-band">
                          <th scope="row" className="px-3 py-2.5 text-left font-bold">
                            {info.label}
                          </th>
                          <td className="px-3 py-2.5 text-ink-soft">{info.meaning}</td>
                          <td className="px-3 py-2.5 text-right font-mono">{b.count}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {data.reportReasons.length > 0 && (
            <section aria-labelledby="reasons-h" className="border-t border-rule px-5 py-5">
              <h2 id="reasons-h" className="text-lg font-bold">
                Student report categories
              </h2>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-[0.9375rem]">
                  <thead>
                    <tr className="border-b-2 border-ink">
                      <th scope="col" className="px-3 py-2 text-left font-bold">
                        Category
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-bold">
                        Open
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-bold">
                        Resolved
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.reportReasons.map((r) => (
                      <tr key={r.reason} className="border-b border-rule even:bg-band">
                        <th scope="row" className="px-3 py-2.5 text-left font-normal">
                          {REASON_LABEL[r.reason]}
                        </th>
                        <td
                          className={cn(
                            "px-3 py-2.5 text-right font-mono",
                            r.open > 0 && "font-bold text-red",
                          )}
                        >
                          {r.open}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">{r.resolved}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section aria-labelledby="decks-readiness-h" className="border-t border-rule px-5 py-5">
            <h2 id="decks-readiness-h" className="text-lg font-bold">
              Deck accessibility readiness
            </h2>
            {data.decks.length === 0 ? (
              <p className="mt-3 text-ink-soft">No decks uploaded yet.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-[0.9375rem]">
                  <thead>
                    <tr className="border-b-2 border-ink">
                      <th scope="col" className="px-3 py-2 text-left font-bold">
                        Deck
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-bold">
                        Released
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-bold">
                        Open reports
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-bold">
                        Student views
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.decks.map((d) => (
                      <tr key={d.id} className="border-b border-rule even:bg-band">
                        <th scope="row" className="px-3 py-2.5 text-left font-normal">
                          <Link
                            to="/decks/$id/review"
                            params={{ id: d.id }}
                            className="font-bold text-ink hover:text-green"
                          >
                            {d.title}
                          </Link>
                          <span className="block text-sm text-ink-soft">{d.course}</span>
                        </th>
                        <td className="px-3 py-2.5 text-right font-mono">
                          {d.released} / {d.total}
                        </td>
                        <td
                          className={cn(
                            "px-3 py-2.5 text-right font-mono",
                            d.openReports > 0 && "font-bold text-red",
                          )}
                        >
                          {d.openReports}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          {d.screenReaderViews + d.simplifiedViews}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </LecturerShell>
  );
}
