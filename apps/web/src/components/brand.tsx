import { Link } from "@tanstack/react-router";
import type * as React from "react";

// Samata means equality: two bars of the same length.
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="20"
      height="20"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <rect x="2" y="5" width="16" height="3.4" rx="1" fill="currentColor" />
      <rect x="2" y="11.6" width="16" height="3.4" rx="1" fill="currentColor" />
    </svg>
  );
}

export function SkipLink({ children }: { children: React.ReactNode }) {
  return (
    <a
      href="#main"
      className="sr-only z-50 rounded-sm bg-sheet px-3 py-2 font-bold text-green focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
    >
      {children}
    </a>
  );
}

const navLink =
  "inline-flex min-h-10 items-center rounded-sm px-3 py-1.5 text-[0.9375rem] text-on-header-soft no-underline hover:bg-header-hover hover:text-on-header aria-[current=page]:bg-header-active aria-[current=page]:text-on-header aria-[current=page]:font-bold";

// The lecturer shell: a printer-green bar with the mark, the product name and navigation.
export function LecturerShell({ children, here }: { children: React.ReactNode; here?: string }) {
  return (
    <>
      <SkipLink>Skip to content</SkipLink>
      <header className="bg-header text-on-header">
        <div className="mx-auto flex min-h-14 max-w-[90rem] flex-wrap items-center gap-x-5 gap-y-1 px-4 py-1.5 sm:px-8">
          <Link
            to="/"
            className="flex min-h-10 items-center gap-2.5 text-lg font-bold text-on-header no-underline"
          >
            <BrandMark />
            Samata
          </Link>
          <nav aria-label="Lecturer" className="flex min-w-0 flex-wrap items-center gap-1">
            <Link to="/" className={navLink} activeOptions={{ exact: true }}>
              Decks
            </Link>
            <Link to="/dashboard" className={navLink}>
              Barrier overview
            </Link>
            <Link to="/materi" search={{ profile: "screen-reader" }} className={navLink}>
              Student catalogue
            </Link>
          </nav>
          {here && (
            <span className="ml-auto hidden truncate text-sm text-on-header-soft md:block">
              {here}
            </span>
          )}
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto max-w-[90rem] px-4 pt-8 pb-20 outline-none sm:px-8"
      >
        {children}
      </main>
    </>
  );
}
