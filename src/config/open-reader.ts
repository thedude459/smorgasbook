import type { RecipeReader } from "../core/ports/recipe-reader";
import type { ReaderSettings } from "./settings.ts";

/** Opens the AI model the host chose. Only the adapter it needs is loaded. */
export async function openReader(
  reader: ReaderSettings,
): Promise<RecipeReader> {
  switch (reader.kind) {
    case "anthropic": {
      const { openAnthropic } =
        await import("../adapters/reader/anthropic/open-anthropic.ts");
      return openAnthropic(reader);
    }
    case "openai-compatible": {
      const { openOpenAiCompatible } =
        await import("../adapters/reader/openai-compatible/open-openai-compatible.ts");
      return openOpenAiCompatible(reader);
    }
  }
}
