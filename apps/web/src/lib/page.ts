import { useEffect } from "react";

// Each route names its page and its language: lecturer pages are English, student pages Indonesian.
export function usePage(title: string, lang: "en" | "id") {
  useEffect(() => {
    document.title = title;
    document.documentElement.lang = lang;
  }, [title, lang]);
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
