import { expect, it } from "vitest";
import { describeReader } from "./describe-reader";
import type { ReaderSettings } from "./settings";

function at(baseUrl: string, mayTrain = false): ReaderSettings {
  const model = "made-up";
  return { kind: "openai-compatible", model, baseUrl, apiKey: null, mayTrain };
}

it("names the service that gets the photos (HOST-4)", () => {
  const key = { model: "made-up", apiKey: "made-up" };
  expect(describeReader({ kind: "anthropic", ...key })).toEqual({
    service: "Anthropic",
    mayTrain: false,
  });
  expect(describeReader(at("https://openrouter.ai/api/v1", true))).toEqual({
    service: "OpenRouter",
    mayTrain: true,
  });
  expect(describeReader(at("https://ai.example.com/v1")).service).toBe(
    "ai.example.com",
  );
});

it("says when photos stay with the host (HOST-7)", () => {
  for (const url of ["http://localhost:11434/v1", "http://ollama:11434/v1"]) {
    expect(describeReader(at(url)).service).toBeNull();
  }
});
