import type { Db } from "../../platform/db.ts";
import type { Author, BBox, Check, Content, Deck, Element, Status } from "../../shared/domain.ts";

type DeckRow = {
  id: string;
  title: string;
  course: string;
  page_count: number;
  mode: Deck["mode"];
  model: string;
  state: Deck["state"];
  error: string | null;
};

const toDeck = (r: DeckRow): Deck => ({
  id: r.id,
  title: r.title,
  course: r.course,
  pageCount: r.page_count,
  mode: r.mode,
  model: r.model,
  state: r.state,
  error: r.error,
});

export async function createDeck(db: Db, deck: Omit<Deck, "state" | "error">) {
  await db.rows(
    "insert into decks (id, title, course, page_count, mode, model, state) values ($1, $2, $3, $4, $5, $6, 'processing')",
    [deck.id, deck.title, deck.course, deck.pageCount, deck.mode, deck.model],
  );
}

export async function finishDeck(
  db: Db,
  deckId: string,
  elements: {
    id: string;
    page: number;
    ord: number;
    bbox: BBox;
    content: Content;
    checks: Check[];
  }[],
) {
  await db.transaction(async (tx) => {
    for (const el of elements) {
      await tx.rows(
        "insert into elements (id, deck_id, page, ord, bbox) values ($1, $2, $3, $4, $5)",
        [el.id, deckId, el.page, el.ord, el.bbox],
      );
      await tx.rows(
        "insert into element_versions (element_id, version, author, content, checks) values ($1, 1, 'ai', $2, $3)",
        [el.id, el.content, el.checks],
      );
    }

    await tx.rows("update decks set state = 'ready' where id = $1", [deckId]);
  });
}

export async function failDeck(db: Db, deckId: string, error: string) {
  await db.rows("update decks set state = 'failed', error = $2 where id = $1", [deckId, error]);
}

// Conversions run inside the app process, so one still marked processing at startup died with the
// previous process. Assumes a single app instance.
export async function failInterruptedDecks(db: Db) {
  await db.rows(
    "update decks set state = 'failed', error = 'The server restarted during conversion. Upload the deck again.' where state = 'processing'",
  );
}

export type DeckProgress = {
  total: number;
  drafts: number;
  flagged: number;
  released: number;
  openReports: number;
};

export async function listDecks(db: Db): Promise<(Deck & DeckProgress)[]> {
  const rows = await db.rows<
    DeckRow & Omit<DeckProgress, "openReports"> & { open_reports: number }
  >(
    `select d.*, count(e.id)::int as total,
  (count(e.id) filter (where e.status = 'draft'))::int as drafts,
  (count(e.id) filter (where e.status = 'draft' and jsonb_array_length(v.checks) > 0))::int as flagged,
  (count(e.id) filter (where e.status = 'accepted'))::int as released,
  coalesce(r.open_reports, 0)::int as open_reports
from decks d
left join elements e on e.deck_id = d.id
left join lateral (
  select checks from element_versions where element_id = e.id order by version desc limit 1
) v on true
left join (
  select deck_id, count(*)::int as open_reports
  from student_reports
  where status = 'open'
  group by deck_id
) r on r.deck_id = d.id
group by d.id, r.open_reports
order by d.created_at desc`,
  );

  return rows.map((r) => ({
    ...toDeck(r),
    total: r.total,
    drafts: r.drafts,
    flagged: r.flagged,
    released: r.released,
    openReports: r.open_reports,
  }));
}

// The student catalogue: ready decks with at least one element a lecturer has released.
export async function releasedDecks(db: Db): Promise<(Deck & { released: number })[]> {
  const rows = await db.rows<DeckRow & { released: number }>(
    `select d.*, count(*)::int as released
from decks d join elements e on e.deck_id = d.id and e.status = 'accepted'
where d.state = 'ready'
group by d.id
order by d.course, d.created_at desc`,
  );

  return rows.map((r) => ({ ...toDeck(r), released: r.released }));
}

export async function getDeck(db: Db, id: string): Promise<Deck | null> {
  const rows = await db.rows<DeckRow>("select * from decks where id = $1", [id]);

  return rows[0] ? toDeck(rows[0]) : null;
}

export async function deleteDeck(db: Db, id: string): Promise<boolean> {
  const rows = await db.rows<{ id: string }>("delete from decks where id = $1 returning id", [id]);

  return rows.length > 0;
}

type ElementRow = {
  id: string;
  deck_id: string;
  page: number;
  ord: number;
  bbox: BBox;
  status: Status;
  version: number;
  author: Author;
  content: Content;
  checks: Check[];
};

const ELEMENTS = `
select e.id, e.deck_id, e.page, e.ord, e.bbox, e.status, v.version, v.author, v.content, v.checks
from elements e
join lateral (
  select * from element_versions where element_id = e.id order by version desc limit 1
) v on true`;

const toElement = (r: ElementRow): Element => ({
  id: r.id,
  deckId: r.deck_id,
  page: r.page,
  ord: r.ord,
  bbox: r.bbox,
  status: r.status,
  version: r.version,
  author: r.author,
  content: r.content,
  checks: r.checks,
});

export async function deckElements(db: Db, deckId: string): Promise<Element[]> {
  const rows = await db.rows<ElementRow>(
    `${ELEMENTS} where e.deck_id = $1 order by e.page, e.ord`,
    [deckId],
  );

  return rows.map(toElement);
}

export async function getElement(db: Db, id: string): Promise<Element | null> {
  const rows = await db.rows<ElementRow>(`${ELEMENTS} where e.id = $1`, [id]);

  return rows[0] ? toElement(rows[0]) : null;
}
