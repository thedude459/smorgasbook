import { hasNearbyHost, type ReaderSettings } from "./settings";

/** What people are told before their photos are sent away. */
export interface ReaderDescription {
  /** Who gets the photos, or `null` if they stay with the host. */
  service: string | null;
  /** Whether a model may learn from them. */
  mayTrain: boolean;
}

const names: Record<string, string> = {
  "ai-gateway.vercel.sh": "Vercel AI Gateway",
  "api.openai.com": "OpenAI",
  "generativelanguage.googleapis.com": "Google Gemini",
  "openrouter.ai": "OpenRouter",
};

/** Says who reads the photos, by the address the host set. */
export function describeReader(reader: ReaderSettings): ReaderDescription {
  if (reader.kind === "anthropic") {
    return { service: "Anthropic", mayTrain: false };
  }
  const url = new URL(reader.baseUrl);
  if (hasNearbyHost(url)) return { service: null, mayTrain: false };
  const service = names[url.hostname] ?? url.hostname;
  return { service, mayTrain: reader.mayTrain };
}
