import { afterEach, describe, expect, it, vi } from "vitest";
import { openReader } from "../../src/config/open-reader";
import { openAnthropic } from "../../src/adapters/reader/anthropic/open-anthropic";
import { openOpenAiCompatible } from "../../src/adapters/reader/openai-compatible/open-openai-compatible";
import { languages, makeAiService } from "./ai-service-stand-in";
import { describeRecipeReader } from "./recipe-reader.contract";

const openAiLike = {
  baseUrl: "https://ai.example.com/v1",
  model: "made-up",
  apiKey: "made-up-key",
  mayTrain: false,
};

describeRecipeReader(
  "Anthropic",
  () => openAnthropic({ model: "made-up", apiKey: "made-up-key" }),
  languages.anthropic,
);

describeRecipeReader(
  "An OpenAI-compatible service",
  () => openOpenAiCompatible(openAiLike),
  languages.openAi,
);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** Asks once, and tells what was sent. */
async function ask(settings: Parameters<typeof openReader>[0]) {
  const speak =
    settings.kind === "anthropic" ? languages.anthropic : languages.openAi;
  const { fetch, sent } = makeAiService(speak, { pieces: ["{}"] });
  vi.stubGlobal("fetch", fetch);
  await (
    await openReader(settings)
  ).read({
    instructions: "Copy.",
    pages: [new Uint8Array([1])],
    schema: { type: "object" },
    correction: null,
    signal: AbortSignal.timeout(20_000),
  });
  return sent[0]!;
}

describe("the reader the host chose (HOST-4)", () => {
  it("asks Anthropic, whatever else is set on the computer", async () => {
    vi.stubEnv("ANTHROPIC_BASE_URL", "https://elsewhere.example.com");
    vi.stubEnv("ANTHROPIC_AUTH_TOKEN", "another-secret");
    const { url, headers, body } = await ask({
      kind: "anthropic",
      model: "chosen",
      apiKey: "made-up-key",
    });
    expect(url).toMatch(/^https:\/\/api\.anthropic\.com\/v1\/messages/);
    expect(headers.get("authorization")).toBe("Bearer made-up-key");
    expect(body.model).toBe("chosen");
  });

  it("asks the address of an OpenAI-compatible service", async () => {
    vi.stubEnv("OPENAI_BASE_URL", "https://elsewhere.example.com");
    vi.stubEnv("OPENAI_ORG_ID", "another");
    const { url, headers } = await ask({
      ...openAiLike,
      kind: "openai-compatible",
    });
    expect(url).toBe("https://ai.example.com/v1/chat/completions");
    expect(headers.get("authorization")).toBe("Bearer made-up-key");
    expect(headers.get("openai-organization")).toBeNull();
  });

  it("asks a model at home without a real key (HOST-7)", async () => {
    vi.stubEnv("OPENAI_API_KEY", "another-secret");
    const { headers } = await ask({
      ...openAiLike,
      kind: "openai-compatible",
      baseUrl: "http://ollama:11434/v1",
      apiKey: null,
    });
    expect(headers.get("authorization")).toBe("Bearer none");
  });

  it("shows Vercel the project's identity instead of a key", async () => {
    // Made up, in the form of a real one that does not end for a long time
    const part = (value: object) =>
      Buffer.from(JSON.stringify(value)).toString("base64url");
    const identity = `${part({ alg: "none" })}.${part({ exp: 4_102_444_800 })}.x`;
    vi.stubEnv("VERCEL_OIDC_TOKEN", identity);
    const { headers } = await ask({
      ...openAiLike,
      kind: "openai-compatible",
      baseUrl: "https://ai-gateway.vercel.sh/v1",
      apiKey: { from: "vercel" },
    });
    expect(headers.get("authorization")).toBe(`Bearer ${identity}`);
  });

  it.each([
    [
      "https://ai-gateway.vercel.sh/v1",
      { providerOptions: { gateway: { disallowPromptTraining: true } } },
    ],
    ["https://openrouter.ai/api/v1", { provider: { data_collection: "deny" } }],
  ])("asks %s not to train, unless the host allows it", async (baseUrl, no) => {
    const settings = { ...openAiLike, kind: "openai-compatible", baseUrl };
    const strict = await ask({ ...settings, kind: "openai-compatible" });
    expect(strict.body).toMatchObject(no);
    const free = await ask({
      ...settings,
      kind: "openai-compatible",
      mayTrain: true,
    });
    expect(free.body).not.toHaveProperty(Object.keys(no)[0]!);
  });
});
