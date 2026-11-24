import type { AppType } from "@samata/api";
import { hc } from "hono/client";

// Typed calls to apps/api: request and response shapes come from its routes.
export const api = hc<AppType>("/");
