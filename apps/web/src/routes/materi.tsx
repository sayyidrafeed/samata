import { Link, createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  PROFILE_NOTE,
  StudentShell,
  Verified,
  profileSearch,
} from "@/components/student-shell.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input, fieldClass } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { api, load } from "@/lib/api.ts";
import { usePage } from "@/lib/page.ts";
import { cn } from "@/lib/utils.ts";

export const Route = createFileRoute("/materi")({
  validateSearch: profileSearch,
  loader: async () => load(await api.materi.$get()),
  component: Catalogue,
});

function Catalogue() {
  const decks = Route.useLoaderData();
  const { profile } = Route.useSearch();
  const [query, setQuery] = useState("");
  const [selectedCourse, setSelectedCourse] = useState("");

  usePage("Materi kuliah", "id");

  const courseNames = [...new Set(decks.map((d) => d.course))];
  const needle = query.trim().toLowerCase();

  const visible = decks.filter((d) => {
    if (selectedCourse && d.course !== selectedCourse) return false;

    if (!needle) return true;

    return d.title.toLowerCase().includes(needle) || d.course.toLowerCase().includes(needle);
  });

  const filtering = needle.length > 0 || selectedCourse.length > 0;
  const courses = Map.groupBy(visible, (d) => d.course);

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
        <>
          <div
            role="search"
            aria-label="Cari materi kuliah"
            className="mt-6 grid gap-3 border-y border-rule py-4 sm:grid-cols-[minmax(0,1fr)_auto]"
          >
            <div className="space-y-1">
              <Label htmlFor="materi-search">Cari judul atau mata kuliah</Label>
              <Input
                id="materi-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Contoh: Penyajian Data atau Statistika"
              />
            </div>
            {courseNames.length > 1 && (
              <div className="space-y-1 sm:w-56">
                <Label htmlFor="materi-course">Mata kuliah</Label>
                <select
                  id="materi-course"
                  value={selectedCourse}
                  onChange={(e) => setSelectedCourse(e.target.value)}
                  className={cn(fieldClass, "h-10 w-full pr-8")}
                >
                  <option value="">Semua mata kuliah</option>
                  {courseNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          {filtering && (
            <p role="status" className="mt-3 text-sm text-ink-soft">
              Menampilkan {visible.length} dari {decks.length} materi.
            </p>
          )}
          {visible.length === 0 ? (
            <div className="mt-6 space-y-3 rounded-md border border-dashed border-rule-strong px-5 py-6">
              <p>Tidak ada materi yang cocok dengan pencarian Anda.</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setQuery("");
                  setSelectedCourse("");
                }}
              >
                Reset pencarian
              </Button>
            </div>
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
                        <span className="text-lg font-bold text-green">
                          {d.title}
                          {d.demo && (
                            <span className="ml-2 rounded-sm border border-dashed border-rule-strong px-1.5 py-0.5 align-middle text-xs font-normal text-ink-soft">
                              Contoh demo
                            </span>
                          )}
                        </span>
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
        </>
      )}
    </StudentShell>
  );
}
