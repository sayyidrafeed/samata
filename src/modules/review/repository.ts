import type { Db } from "../../platform/db.ts";
import type { Content, Element, ReviewAction } from "../../shared/domain.ts";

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
