import { expect, test } from "bun:test";
import { modelsFromEnv, parseModelRef } from "../src/llm.ts";

test("no key and no LLM_MODEL means demo mode", () => {
  expect(modelsFromEnv({})).toBeNull();
});

test("Netra alone checks with the same model, the only one Netra serves", () => {
  const models = modelsFromEnv({ NETRA_API_KEY: "k" });

  expect(models?.primary.label).toBe("netra:deepseek/deepseek-v4.1-flash");
  expect(models?.check.label).toBe("netra:deepseek/deepseek-v4.1-flash");
});

test("with a second provider's key, the check runs on that provider", () => {
  const models = modelsFromEnv({ NETRA_API_KEY: "k", GEMINI_API_KEY: "k" });

  expect(models?.primary.provider).toBe("netra");
  expect(models?.check.provider).toBe("gemini");
});

test("explicit models win, and the model id keeps everything after the first colon", () => {
  const models = modelsFromEnv({
    LLM_MODEL: "gemini:gemini-3.8-flash",
    LLM_CHECK_MODEL: "netra:a/b:c",
  });

  expect(models?.primary.label).toBe("gemini:gemini-3.8-flash");
  expect(models?.check.id).toBe("a/b:c");
});

test("an unknown provider is refused", () => {
  expect(() => parseModelRef("openai:gpt")).toThrow(/provider one of netra, gemini/);
});
