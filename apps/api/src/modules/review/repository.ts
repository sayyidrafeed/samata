import type { Db } from "../../platform/db.ts";
import type {
  Author,
  Check,
  CheckCode,
  Content,
  Element,
  ElementVersion,
  Profile,
  ReportReason,
  ReportStatus,
  ReviewAction,
  StudentReport,
  StudentReportInput,
} from "../../shared/domain.ts";

export async function review(
  db: Db,
  el: Element,
  action: ReviewAction,
  secondsOnItem: number | null,
  edited?: Content,
) {
  await db.transaction(async (tx) => {
    let version = el.version;

    if (action === "edit") {
      version = el.version + 1;
      await tx.rows(
        "insert into element_versions (element_id, version, author, content, checks) values ($1, $2, 'lecturer', $3, '[]')",
        [el.id, version, edited ?? null],
      );
    }

    await tx.rows("update elements set status = $2 where id = $1", [
      el.id,
      action === "reject" ? "rejected" : "accepted",
    ]);
    await tx.rows(
      "update student_reports set status = 'resolved', resolved_at = now() where element_id = $1 and status = 'open'",
      [el.id],
    );
    await tx.rows(
      "insert into review_events (element_id, action, version, seconds_on_item) values ($1, $2, $3, $4)",
      [el.id, action, version, secondsOnItem],
    );
  });
}

export async function reviewStats(db: Db, deckId: string) {
  const rows = await db.rows<{ reviewed: number; median_seconds: number | null }>(
    `select count(*)::int as reviewed,
            percentile_cont(0.5) within group (order by r.seconds_on_item) as median_seconds
     from review_events r join elements e on e.id = r.element_id
     where e.deck_id = $1 and r.seconds_on_item is not null`,
    [deckId],
  );

  return rows[0]!;
}

type ReportRow = {
  id: number;
  deck_id: string;
  element_id: string;
  profile: Profile;
  reason: ReportReason;
  note: string;
  status: ReportStatus;
  created_at: string | Date;
  resolved_at: string | Date | null;
};

const toIso = (value: string | Date) => (value instanceof Date ? value.toISOString() : value);

const toReport = (r: ReportRow): StudentReport => ({
  id: r.id,
  deckId: r.deck_id,
  elementId: r.element_id,
  profile: r.profile,
  reason: r.reason,
  note: r.note,
  status: r.status,
  createdAt: toIso(r.created_at),
  resolvedAt: r.resolved_at ? toIso(r.resolved_at) : null,
});

export async function createStudentReport(
  db: Db,
  deckId: string,
  elementId: string,
  input: StudentReportInput,
): Promise<StudentReport> {
  const rows = await db.rows<ReportRow>(
    `insert into student_reports (deck_id, element_id, profile, reason, note)
     values ($1, $2, $3, $4, $5)
     returning *`,
    [deckId, elementId, input.profile, input.reason, input.note],
  );

  return toReport(rows[0]!);
}

export async function openReportsForDeck(db: Db, deckId: string): Promise<StudentReport[]> {
  const rows = await db.rows<ReportRow>(
    `select * from student_reports
     where deck_id = $1 and status = 'open'
     order by created_at desc`,
    [deckId],
  );

  return rows.map(toReport);
}

export async function openReportCountForElement(db: Db, elementId: string): Promise<number> {
  const rows = await db.rows<{ count: number }>(
    "select count(*)::int as count from student_reports where element_id = $1 and status = 'open'",
    [elementId],
  );

  return rows[0]?.count ?? 0;
}

type VersionRow = {
  version: number;
  author: Author;
  content: Content;
  checks: Check[];
  created_at: string | Date;
};

export async function elementVersions(db: Db, elementId: string): Promise<ElementVersion[]> {
  const rows = await db.rows<VersionRow>(
    `select version, author, content, checks, created_at
     from element_versions
     where element_id = $1
     order by version desc`,
    [elementId],
  );

  return rows.map((r) => ({
    version: r.version,
    author: r.author,
    content: r.content,
    checks: r.checks,
    createdAt: toIso(r.created_at),
  }));
}

export async function recordProfileView(db: Db, deckId: string, profile: Profile) {
  await db.rows("insert into profile_views (deck_id, profile) values ($1, $2)", [deckId, profile]);
}

export type BarrierDashboard = {
  totals: {
    decksReady: number;
    decksTotal: number;
    decksDemo: number;
    elementsTotal: number;
    elementsReleased: number;
    elementsDraft: number;
    elementsFlagged: number;
    openReports: number;
    resolvedReports: number;
    profileViews: number;
    medianSeconds: number | null;
  };
  profileDemand: { profile: Profile; views: number }[];
  checkBarriers: { code: CheckCode; count: number }[];
  reportReasons: { reason: ReportReason; open: number; resolved: number }[];
  openReports: {
    id: number;
    deckId: string;
    deckTitle: string;
    course: string;
    elementId: string;
    page: number;
    kind: string;
    profile: Profile;
    reason: ReportReason;
    note: string;
    createdAt: string;
  }[];
  decks: {
    id: string;
    title: string;
    course: string;
    state: string;
    total: number;
    released: number;
    drafts: number;
    openReports: number;
    screenReaderViews: number;
    simplifiedViews: number;
  }[];
};

type DeckCounts = { ready: number; total: number; demo: number };

type ElementCounts = { total: number; released: number; drafts: number; flagged: number };

type ReportCounts = { open: number; resolved: number };

function buildTotals(
  deckRow: DeckCounts | undefined,
  elemRow: ElementCounts | undefined,
  reportRow: ReportCounts | undefined,
  timingRow: { median_seconds: number | null } | undefined,
  profileViews: number,
): BarrierDashboard["totals"] {
  const decks = deckRow ?? { ready: 0, total: 0, demo: 0 };
  const elements = elemRow ?? { total: 0, released: 0, drafts: 0, flagged: 0 };
  const reports = reportRow ?? { open: 0, resolved: 0 };

  return {
    decksReady: decks.ready,
    decksTotal: decks.total,
    decksDemo: decks.demo,
    elementsTotal: elements.total,
    elementsReleased: elements.released,
    elementsDraft: elements.drafts,
    elementsFlagged: elements.flagged,
    openReports: reports.open,
    resolvedReports: reports.resolved,
    profileViews,
    medianSeconds: timingRow?.median_seconds ?? null,
  };
}

export async function barrierDashboard(db: Db): Promise<BarrierDashboard> {
  const [
    deckStats,
    elemStats,
    reportStats,
    timingStats,
    profileRows,
    checkRows,
    reasonRows,
    openRows,
    deckRows,
  ] = await Promise.all([
    db.rows<{ ready: number; total: number; demo: number }>(
      `select count(*)::int as total,
                (count(*) filter (where state = 'ready'))::int as ready,
                (count(*) filter (where mode = 'fixture'))::int as demo
         from decks`,
    ),
    db.rows<{ total: number; released: number; drafts: number; flagged: number }>(
      `select count(e.id)::int as total,
                (count(e.id) filter (where e.status = 'accepted'))::int as released,
                (count(e.id) filter (where e.status = 'draft'))::int as drafts,
                (count(e.id) filter (where e.status = 'draft' and jsonb_array_length(v.checks) > 0))::int as flagged
         from elements e
         join lateral (
           select checks from element_versions where element_id = e.id order by version desc limit 1
         ) v on true`,
    ),
    db.rows<{ open: number; resolved: number }>(
      `select (count(*) filter (where status = 'open'))::int as open,
                (count(*) filter (where status = 'resolved'))::int as resolved
         from student_reports`,
    ),
    db.rows<{ median_seconds: number | null }>(
      `select percentile_cont(0.5) within group (order by seconds_on_item) as median_seconds
         from review_events where seconds_on_item is not null`,
    ),
    db.rows<{ profile: Profile; views: number }>(
      `select profile, count(*)::int as views
         from profile_views
         group by profile`,
    ),
    db.rows<{ code: CheckCode; count: number }>(
      `select chk->>'code' as code, count(*)::int as count
         from element_versions v,
              lateral jsonb_array_elements(v.checks) as chk
         where v.version = 1
         group by chk->>'code'
         order by count desc, code asc`,
    ),
    db.rows<{ reason: ReportReason; open: number; resolved: number }>(
      `select reason,
                (count(*) filter (where status = 'open'))::int as open,
                (count(*) filter (where status = 'resolved'))::int as resolved
         from student_reports
         group by reason
         order by open desc, resolved desc, reason asc`,
    ),
    db.rows<{
      id: number;
      deck_id: string;
      deck_title: string;
      course: string;
      element_id: string;
      page: number;
      kind: string;
      profile: Profile;
      reason: ReportReason;
      note: string;
      created_at: string | Date;
    }>(
      `select r.id, r.deck_id, d.title as deck_title, d.course, r.element_id,
                e.page, v.content->>'kind' as kind, r.profile, r.reason, r.note, r.created_at
         from student_reports r
         join decks d on d.id = r.deck_id
         join elements e on e.id = r.element_id
         join lateral (
           select content from element_versions where element_id = e.id order by version desc limit 1
         ) v on true
         where r.status = 'open'
         order by r.created_at desc
         limit 50`,
    ),
    db.rows<{
      id: string;
      title: string;
      course: string;
      state: string;
      total: number;
      released: number;
      drafts: number;
      open_reports: number;
      sr_views: number;
      simple_views: number;
    }>(
      `select d.id, d.title, d.course, d.state,
                coalesce(e.total, 0)::int as total,
                coalesce(e.released, 0)::int as released,
                coalesce(e.drafts, 0)::int as drafts,
                coalesce(r.open_reports, 0)::int as open_reports,
                coalesce(p.sr_views, 0)::int as sr_views,
                coalesce(p.simple_views, 0)::int as simple_views
         from decks d
         left join (
           select deck_id,
                  count(*)::int as total,
                  (count(*) filter (where status = 'accepted'))::int as released,
                  (count(*) filter (where status = 'draft'))::int as drafts
           from elements group by deck_id
         ) e on e.deck_id = d.id
         left join (
           select deck_id, count(*)::int as open_reports
           from student_reports where status = 'open' group by deck_id
         ) r on r.deck_id = d.id
         left join (
           select deck_id,
                  (count(*) filter (where profile = 'screen-reader'))::int as sr_views,
                  (count(*) filter (where profile = 'simplified'))::int as simple_views
           from profile_views group by deck_id
         ) p on p.deck_id = d.id
         order by open_reports desc, d.created_at desc`,
    ),
  ]);

  const viewsByProfile = new Map(profileRows.map((r) => [r.profile, r.views]));
  const srViews = viewsByProfile.get("screen-reader") ?? 0;
  const simpleViews = viewsByProfile.get("simplified") ?? 0;

  return {
    totals: buildTotals(
      deckStats[0],
      elemStats[0],
      reportStats[0],
      timingStats[0],
      srViews + simpleViews,
    ),
    profileDemand: [
      { profile: "screen-reader", views: srViews },
      { profile: "simplified", views: simpleViews },
    ],
    checkBarriers: checkRows,
    reportReasons: reasonRows,
    openReports: openRows.map((r) => ({
      id: r.id,
      deckId: r.deck_id,
      deckTitle: r.deck_title,
      course: r.course,
      elementId: r.element_id,
      page: r.page,
      kind: r.kind,
      profile: r.profile,
      reason: r.reason,
      note: r.note,
      createdAt: toIso(r.created_at),
    })),
    decks: deckRows.map((d) => ({
      id: d.id,
      title: d.title,
      course: d.course,
      state: d.state,
      total: d.total,
      released: d.released,
      drafts: d.drafts,
      openReports: d.open_reports,
      screenReaderViews: d.sr_views,
      simplifiedViews: d.simple_views,
    })),
  };
}
