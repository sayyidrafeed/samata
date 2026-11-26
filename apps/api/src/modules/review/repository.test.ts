import assert from "node:assert/strict";
import { test } from "node:test";
import { openDb } from "../../platform/db.ts";
import {
  createDeck,
  deleteDeck,
  finishDeck,
  getDeck,
  getElement,
  listDecks,
} from "../decks/repository.ts";
import {
  barrierDashboard,
  createStudentReport,
  elementVersions,
  openReportsForDeck,
  recordProfileView,
  review,
} from "./repository.ts";

test("student reports reopen accepted items for review and feed the barrier dashboard", async () => {
  const db = await openDb();

  try {
    await createDeck(db, {
      id: "deck1",
      title: "Penyajian Data",
      course: "Statistika Dasar",
      pageCount: 2,
      mode: "fixture",
      model: "demo",
    });

    await finishDeck(db, "deck1", [
      {
        id: "deck1-1-0",
        page: 1,
        ord: 0,
        bbox: [100, 100, 300, 900],
        content: { kind: "paragraph", text: "Jumlah mahasiswa adalah 381." },
        checks: [{ code: "invented-number", message: "Not found on the source slide: 381." }],
      },
      {
        id: "deck1-2-0",
        page: 2,
        ord: 0,
        bbox: [200, 100, 400, 900],
        content: { kind: "paragraph", text: "Ringkasan materi." },
        checks: [],
      },
    ]);

    const el = (await getElement(db, "deck1-1-0"))!;

    await review(db, el, "accept", 8.5);
    await recordProfileView(db, "deck1", "screen-reader");
    await recordProfileView(db, "deck1", "simplified");
    await recordProfileView(db, "deck1", "screen-reader");

    await createStudentReport(db, "deck1", "deck1-1-0", {
      profile: "screen-reader",
      reason: "wrong-number",
      note: "Di slide tertulis 301, bukan 381.",
    });

    const open = await openReportsForDeck(db, "deck1");

    assert.equal(open.length, 1);
    assert.equal(open[0]?.reason, "wrong-number");

    const decks = await listDecks(db);

    assert.equal(decks[0]?.openReports, 1);

    const before = await barrierDashboard(db);

    assert.equal(before.totals.openReports, 1);
    assert.equal(before.totals.resolvedReports, 0);
    assert.equal(before.totals.profileViews, 3);
    assert.deepEqual(before.profileDemand, [
      { profile: "screen-reader", views: 2 },
      { profile: "simplified", views: 1 },
    ]);
    assert.deepEqual(before.checkBarriers, [{ code: "invented-number", count: 1 }]);
    assert.equal(before.openReports.length, 1);

    const updated = (await getElement(db, "deck1-1-0"))!;

    await review(db, updated, "edit", 6.0, {
      kind: "paragraph",
      text: "Jumlah mahasiswa adalah 301.",
    });

    assert.equal((await openReportsForDeck(db, "deck1")).length, 0);

    const after = await barrierDashboard(db);

    assert.equal(after.totals.openReports, 0);
    assert.equal(after.totals.resolvedReports, 1);
    assert.deepEqual(after.reportReasons, [{ reason: "wrong-number", open: 0, resolved: 1 }]);

    // Revising an already-verified item appends a new version and keeps full version history.
    const v2 = (await getElement(db, "deck1-1-0"))!;

    assert.equal(v2.version, 2);

    await review(db, v2, "edit", null, {
      kind: "paragraph",
      text: "Jumlah mahasiswa adalah 301 (terverifikasi ulang).",
    });

    const v3 = (await getElement(db, "deck1-1-0"))!;

    assert.equal(v3.version, 3);
    assert.equal(v3.author, "lecturer");

    const versions = await elementVersions(db, "deck1-1-0");

    assert.deepEqual(
      versions.map((r) => r.version),
      [3, 2, 1],
    );
    assert.equal(versions[0]?.author, "lecturer");
    assert.equal(versions[2]?.author, "ai");
    assert.equal(versions[2]?.checks.length, 1);

    // Deleting a deck cascades through elements, versions, reports and views.
    assert.equal(await deleteDeck(db, "deck1"), true);
    assert.equal(await deleteDeck(db, "deck1"), false);
    assert.equal(await getDeck(db, "deck1"), null);
    assert.equal(await getElement(db, "deck1-1-0"), null);
  } finally {
    await db.close();
  }
});
