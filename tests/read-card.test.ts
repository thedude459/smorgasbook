import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { languages } from "./contract/ai-service-stand-in";

const answer = {
  recipes: [
    {
      title: "Cardamom buns",
      fromPerson: "",
      description: "",
      servings: "",
      prepTime: "",
      cookTime: "",
      ingredients: ["1 c. warm milk", "3 1/2 c. flour"],
      steps: ["Bake till golden."],
      notes: "",
      language: "en",
      pages: [1],
      doubts: [
        {
          field: "ingredients",
          row: 2,
          otherReadings: ["2 1/2 c. flour"],
          page: 1,
          top: 40,
          bottom: 48,
          left: 5,
          right: 30,
        },
      ],
    },
  ],
  unreadable: [{ page: 2, problem: "too-dark" }],
};

// The smallest thing that counts as a JPEG here: a start, one line, an end
const jpeg = Buffer.from("ffd8ffda0002" + "01" + "ffd9", "hex");

let folder: string;
let service: Server;
let settings: Record<string, string>;

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), "smorgasbook-"));
  await writeFile(join(folder, "front.jpg"), jpeg);
  await writeFile(join(folder, "back.jpg"), jpeg);
  await writeFile(join(folder, "typed.pdf"), "%PDF-1.7");
  await writeFile(join(folder, "notes.txt"), "no picture");
  service = createServer((request, response) => {
    request.resume();
    response.setHeader("content-type", "text/event-stream");
    for (const event of languages.openAi({ pieces: [JSON.stringify(answer)] }))
      response.write(`data: ${JSON.stringify(event)}\n\n`);
    response.end("data: [DONE]\n\n");
  });
  await new Promise<void>((done) => {
    service.listen(0, "127.0.0.1", done);
  });
  const { port } = service.address() as AddressInfo;
  settings = {
    READER: "openai-compatible",
    READER_MODEL: "made-up",
    READER_BASE_URL: `http://127.0.0.1:${port}/v1`,
  };
});

afterAll(async () => {
  service.close();
  await rm(folder, { recursive: true });
});

/** Runs the command as a host does, with only these settings. */
function run(files: string[], env: Record<string, string>) {
  return new Promise<{ failed: boolean; output: string }>((done) => {
    execFile(
      process.execPath,
      ["scripts/read-card.ts", ...files.map((name) => join(folder, name))],
      { env: { NODE_ENV: "test", ...env } },
      (error, stdout, stderr) =>
        done({ failed: error !== null, output: stdout + stderr }),
    );
  });
}

describe("npm run read-card (HOST-4)", () => {
  it("prints the recipe, what to check, and what it could not read", async () => {
    const result = await run(["front.jpg", "back.jpg"], settings);
    expect(result).toMatchObject({ failed: false });
    expect(result.output).toContain("=== Cardamom buns");
    expect(result.output).toContain("  2. 3 1/2 c. flour");
    expect(result.output).toContain(
      'ingredients: "3 1/2 c. flour", or "2 1/2 c. flour"',
    );
    expect(result.output).toContain("Photo 2 could not be read: too-dark");
  });

  it("explains what is wrong", async () => {
    const cases = [
      [[], settings, /npm run read-card -- front\.jpg/],
      [["front.jpg"], {}, /^READER: is missing/],
      [["typed.pdf"], settings, /typed\.pdf is a PDF/],
      [["notes.txt"], settings, /Choose a photo or a PDF/],
    ] as const;
    await Promise.all(
      cases.map(async ([files, env, message]) => {
        const { failed, output } = await run([...files], env);
        expect(failed).toBe(true);
        expect(output).toMatch(message);
      }),
    );
  });
});
