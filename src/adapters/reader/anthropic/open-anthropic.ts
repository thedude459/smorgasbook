import Anthropic from "@anthropic-ai/sdk";
import type { RecipeReader } from "../../../core/ports/recipe-reader";
import { withLittleThinking } from "../little-thinking.ts";
import {
  answerRefused,
  answerTooLong,
  translateError,
} from "../translate-error.ts";

/** Asks one of Anthropic's own models. */
export function openAnthropic(options: {
  model: string;
  apiKey: string;
}): RecipeReader {
  const { model, apiKey } = options;
  const client = new Anthropic({
    apiKey,
    // Said here so that the library does not look for other settings, and
    // never writes a family's photos to the log.
    authToken: null,
    baseURL: "https://api.anthropic.com",
    logLevel: "off",
    fetchOptions: { redirect: "error" },
  });

  return {
    async read({ instructions, pages, schema, correction, signal }) {
      const content = pages.flatMap(
        (page, index): Anthropic.ContentBlockParam[] => [
          { type: "text", text: `Page ${index + 1}:` },
          {
            type: "image",
            source: {
              type: "base64",
              media_type: "image/jpeg",
              data: Buffer.from(page).toString("base64"),
            },
          },
        ],
      );
      const messages: Anthropic.MessageParam[] = [{ role: "user", content }];
      if (correction) {
        messages.push(
          { role: "assistant", content: correction.reply },
          { role: "user", content: correction.problem },
        );
      }
      try {
        // In pieces, so that a long answer does not look like a lost connection
        const answer = await withLittleThinking(
          { effort: "low" } as const,
          (effort) =>
            client.messages
              .stream(
                {
                  model,
                  max_tokens: 32_000,
                  system: instructions,
                  messages,
                  output_config: {
                    ...effort,
                    format: { type: "json_schema", schema },
                  },
                },
                { signal },
              )
              .finalMessage(),
        );
        if (answer.stop_reason === "refusal") throw answerRefused();
        if (answer.stop_reason === "max_tokens") throw answerTooLong();
        return answer.content
          .map((block) => (block.type === "text" ? block.text : ""))
          .join("");
      } catch (error) {
        throw translateError(error, signal);
      }
    },
  };
}
