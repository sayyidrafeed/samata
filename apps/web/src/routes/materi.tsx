import { Link, createFileRoute } from "@tanstack/react-router";
import {
  PROFILE_NOTE,
  StudentShell,
  Verified,
  profileSearch,
} from "@/components/student-shell.tsx";
import { api, load } from "@/lib/api.ts";
import { usePage } from "@/lib/page.ts";

export const Route = createFileRoute("/materi")({
  validateSearch: profileSearch,
  loader: async () => load(await api.materi.$get()),
  component: Catalogue,
});

function Catalogue() {
  const decks = Route.useLoaderData();
  const { profile } = Route.useSearch();
  const courses = Map.groupBy(decks, (d) => d.course);

  usePage("Materi kuliah", "id");

  return (
    <StudentShell profile={profile}>
      <h1 className="text-[2rem] leading-tight font-bold">Materi kuliah</h1>
      <div className="mt-4 space-y-2">
        <Verified>Hanya materi yang sudah diperiksa dosen yang tampil di sini.</Verified>
        <p className="text-ink-soft">
          {PROFILE_NOTE[profile]} Pilihan ini ikut terbawa saat Anda membuka materi.
        </p>
      </div>
      {decks.length === 0 ? (
        <p
          role="status"
          className="mt-10 rounded-md border border-dashed border-rule-strong px-5 py-6"
        >
          Belum ada materi yang sudah diverifikasi dosen.
        </p>
      ) : (
        [...courses].map(([course, list]) => (
          <section key={course} className="mt-10">
            <h2 className="border-b-2 border-ink pb-2 text-xl font-bold">{course}</h2>
            <ul>
              {list.map((d) => (
                <li key={d.id} className="border-b border-rule even:bg-band">
                  <Link
                    to="/decks/$id/student"
                    params={{ id: d.id }}
                    search={{ profile }}
                    className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-3 py-4 no-underline hover:underline"
                  >
                    <span className="text-lg font-bold text-green">{d.title}</span>
                    <span className="text-sm text-ink-soft">
                      {d.pageCount} slide, {d.released} bagian terverifikasi
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </StudentShell>
  );
}
