import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";
import { z } from "zod";

// The only module that knows which LLM providers exist. Everything else gets a ModelRef.
export const Provider = z.enum(["netra", "gemini"]);

export type Provider = z.infer<typeof Provider>;

const PROVIDERS = Provider.options;

export type ModelRef = { provider: Provider; id: string; label: string };

const DEFAULT_MODELS: Record<Provider, { primary: string; check: string }> = {
  netra: { primary: "deepseek/deepseek-v4.1-flash", check: "deepseek/deepseek-v4.1-flash" },
  gemini: { primary: "gemini-3.8-flash", check: "gemini-3.5-flash-lite" },
};

const KEY_VARS: Record<Provider, string> = { netra: "NETRA_API_KEY", gemini: "GEMINI_API_KEY" };

type Env = Record<string, string | undefined>;

const ref = (provider: Provider, id: string): ModelRef => ({
  provider,
  id,
  label: `${provider}:${id}`,
});

// "netra:deepseek/deepseek-v4.1-flash" -> provider netra, model id after the first colon.
export function parseModelRef(spec: string): ModelRef {
  const colon = spec.indexOf(":");
  const provider = Provider.safeParse(spec.slice(0, colon));

  if (colon < 1 || !provider.success) {
    throw new Error(
      `Model "${spec}" must look like <provider>:<model>, with provider one of ${PROVIDERS.join(", ")}.`,
    );
  }

  return ref(provider.data, spec.slice(colon + 1));
}

const hasKey = (env: Env, provider: Provider) => Boolean(env[KEY_VARS[provider]]);

// Primary: LLM_MODEL, else the first provider with a key. Check: LLM_CHECK_MODEL, else a model from a
// different provider when one has a key, because an independent second reading catches more misreads.
export function modelsFromEnv(env: Env): { primary: ModelRef; check: ModelRef } | null {
  const available = PROVIDERS.filter((p) => hasKey(env, p));
  const first = available[0];

  if (!env.LLM_MODEL && !first) return null;

  const primary = env.LLM_MODEL
    ? parseModelRef(env.LLM_MODEL)
    : ref(first!, DEFAULT_MODELS[first!].primary);

  if (env.LLM_CHECK_MODEL) return { primary, check: parseModelRef(env.LLM_CHECK_MODEL) };

  const other = available.find((p) => p !== primary.provider);

  const check = other
    ? ref(other, DEFAULT_MODELS[other].check)
    : ref(primary.provider, DEFAULT_MODELS[primary.provider].check);

  return { primary, check };
}

export function languageModel(model: ModelRef, env: Env): LanguageModel {
  const apiKey = env[KEY_VARS[model.provider]];

  if (!apiKey)
    throw new Error(`${KEY_VARS[model.provider]} is not set, so ${model.label} cannot be called.`);

  if (model.provider === "gemini") return createGoogleGenerativeAI({ apiKey })(model.id);

  return createOpenAICompatible({
    name: "netra",
    baseURL: env.NETRA_BASE_URL ?? "https://api.netraruntime.com/v1",
    apiKey,
    // Netra's tool requests default to high reasoning; pin it off so latency and cost stay predictable.
    transformRequestBody: (body) => ({ thinking: { type: "disabled" }, ...body }),
  }).chatModel(model.id);
}
