import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RecipeReader } from "../../src/core/ports/recipe-reader";
import {
  makeAiService,
  type languages,
  type StandInAnswer,
} from "./ai-service-stand-in";

const request = {
  instructions: "Copy the recipe.",
  pages: [new Uint8Array([1, 2, 3]), new Uint8Array([4, 5, 6])],
  schema: { type: "object", properties: {}, additionalProperties: false },
  correction: null,
};
const inTime = () => AbortSignal.timeout(20_000);

/** What every adapter for AI models must do (HOST-5). */
export function describeRecipeReader(
  name: string,
  open: () => RecipeReader,
  speak: (typeof languages)[keyof typeof languages],
): void {
  describe(`${name} as a recipe reader`, () => {
    const log = vi.fn();

    beforeEach(() => {
      vi.spyOn(console, "error").mockImplementation(log);
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
      log.mockClear();
    });

    function serve(answer: StandInAnswer) {
      const service = makeAiService(speak, answer);
      vi.stubGlobal("fetch", service.fetch);
      return service.sent;
    }

    it("gives back the whole answer", async () => {
      serve({ pieces: ['{"recipes"', ":[]}"] });
      const reply = await open().read({ ...request, signal: inTime() });
      expect(reply).toBe('{"recipes":[]}');
    });

    it("sends the instructions, the form, and the pages in order", async () => {
      const sent = serve({ pieces: ["{}"] });
      await open().read({ ...request, signal: inTime() });
      const body = JSON.stringify(sent[0]!.body);
      expect(body).toContain("Copy the recipe.");
      expect(body).toContain(JSON.stringify(request.schema));
      const order = ["Page 1:", "AQID", "Page 2:", "BAUG"];
      const places = order.map((part) => body.indexOf(part));
      expect(places).not.toContain(-1);
      expect(places).toEqual(places.toSorted((a, b) => a - b));
    });

    it("sends what was wrong with an earlier answer", async () => {
      const sent = serve({ pieces: ["{}"] });
      const correction = { reply: "Hello", problem: "It is not JSON." };
      await open().read({ ...request, correction, signal: inTime() });
      const { messages } = sent[0]!.body as { messages: object[] };
      expect(messages.slice(-2)).toEqual([
        { role: "assistant", content: "Hello" },
        { role: "user", content: "It is not JSON." },
      ]);
    });

    it("asks for little thinking, which costs the most", async () => {
      const sent = serve({ pieces: ["{}"] });
      await open().read({ ...request, signal: inTime() });
      expect(JSON.stringify(sent[0]!.body)).toMatch(/effort":"low"/);
    });

    it("asks again without that if the model cannot be told", async () => {
      const sent = serve({ pieces: ["{}"], unknownWord: "effort" });
      const reply = await open().read({ ...request, signal: inTime() });
      expect(reply).toBe("{}");
      expect(sent).toHaveLength(2);
      expect(log).not.toHaveBeenCalled();
    });

    it("sends the photos nowhere else if the service redirects", async () => {
      const sent = serve({ pieces: ["{}"] });
      await open().read({ ...request, signal: inTime() });
      expect(sent[0]!.redirect).toBe("error");
    });

    it.each([
      ["a wrong key", 401, "service-unavailable", /key.*tell your host/],
      ["no permission", 403, "service-unavailable", /key.*tell your host/],
      ["no credit", 402, "service-unavailable", /credit.*tell your host/],
      ["an unknown model", 404, "service-unavailable", /settings.*your host/],
      ["a limit", 429, "limit-reached", /try again later/],
      ["a service that is down", 500, "service-unavailable", /in a minute/],
    ])("explains %s (IMP-8)", async (_, status, kind, message) => {
      serve({ status });
      const reading = open().read({ ...request, signal: inTime() });
      const error = (await reading.catch((e: unknown) => e)) as Error;
      expect(error).toMatchObject({ name: "AppError", kind });
      expect(error.message).toMatch(message);
      const written = JSON.stringify([log.mock.calls, String(error.cause)]);
      expect(written).toContain(String(status));
      expect(written).not.toMatch(/sk-secret|Grandma/);
    });

    it.each([
      ["too-long", /fewer pages/],
      ["refused", /write the recipe yourself/],
      ["broke-off", /in a minute/],
    ] as const)("takes no answer that is %s", async (stopped, message) => {
      serve({ pieces: ['{"recipes":[]}'], stopped });
      await expect(
        open().read({ ...request, signal: inTime() }),
      ).rejects.toMatchObject({
        name: "AppError",
        message: expect.stringMatching(message) as string,
      });
    });

    it("stops when time is up (QUA-5)", async () => {
      serve({ pieces: ["{}"] });
      await expect(
        open().read({ ...request, signal: AbortSignal.abort() }),
      ).rejects.toMatchObject({
        name: "AppError",
        message: expect.stringMatching(/took too long/) as string,
      });
    });
  });
}
