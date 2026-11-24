import type { AppType } from "@samata/api";
import { notFound } from "@tanstack/react-router";
import { hc } from "hono/client";

// Typed calls to apps/api: request and response shapes come from its routes.
export const api = hc<AppType>("/").api;

type Answer = { status: number; json(): Promise<object> };

// The body of the 200 answer among a route's typed answers.
type Ok<R> = R extends { status: 200; json(): Promise<infer T> } ? T : never;

// A loader that meets a missing record shows the not-found page instead of a crash.
export async function load<R extends Answer>(res: R): Promise<Ok<R>> {
  if (res.status === 404) throw notFound();

  if (res.status !== 200) throw new Error(`The server answered ${res.status}.`);

  // SAFETY: the status is 200, and Ok<R> is the body type the route declares for 200.
  return res.json() as Promise<Ok<R>>;
}
