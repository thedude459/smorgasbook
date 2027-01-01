import { getVercelOidcToken } from "@vercel/oidc";
import OpenAI from "openai";
import type { RecipeReader } from "../../../core/ports/recipe-reader";
import { withLittleThinking } from "../little-thinking.ts";
import {
  answerRefused,
  answerTooLong,
  translateError,
} from "../translate-error.ts";

/** Which model, and how to reach it. */
interface OpenAiCompatibleOptions {
  /** Such as `https://openrouter.ai/api/v1`. */
  baseUrl: string;
  model: string;
  /**
   * `null` for a model at home that needs none. With `"vercel"`, the app shows
   * the identity that Vercel gives to the project.
   */
  apiKey: string | { from: "vercel" } | null;
  /** Whether the service may learn from what it is sent. */
  mayTrain: boolean;
}

/**
 * Asks a model of any service that speaks the language of OpenAI's "chat
 * completions": Vercel AI Gateway, OpenRouter, Gemini, OpenAI, Ollama and more.
 */
export function openOpenAiCompatible(
  options: OpenAiCompatibleOptions,
): RecipeReader {
  const { baseUrl, model, apiKey, mayTrain } = options;
  const client = new OpenAI({
    baseURL: baseUrl,
    apiKey:
      apiKey === null
        ? "none"
        : typeof apiKey === "string"
          ? apiKey
          : () => getVercelOidcToken(),
    // Said here so that the library does not look for other settings, and
    // never writes a family's photos to the log.
    organization: null,
    project: null,
    logLevel: "off",
    fetchOptions: { redirect: "error" },
  });

  return {
    async read({ instructions, pages, schema, correction, signal }) {
      const content = pages.flatMap(
        (page, index): OpenAI.ChatCompletionContentPart[] => [
          { type: "text", text: `Page ${index + 1}:` },
          {
            type: "image_url",
            image_url: {
              url: `data:image/jpeg;base64,${Buffer.from(page).toString("base64")}`,
              detail: "high",
            },
          },
        ],
      );
      const messages: OpenAI.ChatCompletionMessageParam[] = [
        { role: "system", content: instructions },
        { role: "user", content },
      ];
      if (correction) {
        messages.push(
          { role: "assistant", content: correction.reply },
          { role: "user", content: correction.problem },
        );
      }
      try {
        const parts = await withLittleThinking(
          { reasoning_effort: "low" } as const,
          (effort) =>
            client.chat.completions.create(
              {
                model,
                messages,
                response_format: {
                  type: "json_schema",
                  json_schema: { name: "recipes", strict: true, schema },
                },
                // In pieces, so that a long answer does not look like a lost
                // connection
                stream: true,
                ...effort,
                ...privacyFor(new URL(baseUrl).hostname, mayTrain),
              },
              { signal },
            ),
        );
        return await join(parts);
      } catch (error) {
        throw translateError(error, signal);
      }
    },
  };
}

/** Asks services that pass requests on to use only makers that do not train. */
function privacyFor(host: string, mayTrain: boolean): object {
  if (mayTrain) return {};
  switch (host) {
    case "ai-gateway.vercel.sh":
      return { providerOptions: { gateway: { disallowPromptTraining: true } } };
    case "openrouter.ai":
      return { provider: { data_collection: "deny" } };
    default:
      return {};
  }
}

async function join(
  parts: AsyncIterable<OpenAI.ChatCompletionChunk>,
): Promise<string> {
  let answer = "";
  let reason: string | null = null;
  for await (const { choices } of parts) {
    const choice = choices[0];
    if (choice?.delta?.refusal) throw answerRefused();
    answer += choice?.delta?.content ?? "";
    reason = choice?.finish_reason ?? reason;
  }
  if (reason === "length") throw answerTooLong();
  if (reason === "content_filter") throw answerRefused();
  if (reason === null) throw new Error("The answer broke off.");
  return answer;
}
