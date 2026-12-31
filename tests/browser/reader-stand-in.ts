import { createServer, type Server } from "node:http";
import { languages } from "../contract/ai-service-stand-in.ts";

const buns = {
  title: "Test cardamom buns",
  fromPerson: "Rose",
  description: "",
  servings: "",
  prepTime: "",
  cookTime: "",
  ingredients: ["3 c. flour", "1 T. cardamom"],
  steps: ["Bake till golden."],
  notes: "",
  language: "en",
  pages: [1],
  doubts: [
    {
      field: "ingredients",
      row: 1,
      otherReadings: ["2 c. flour"],
      page: 1,
      top: 10,
      bottom: 20,
      left: 5,
      right: 35,
    },
    {
      field: "ingredients",
      row: 2,
      otherReadings: ["1 t. cardamom"],
      page: 1,
      top: 20,
      bottom: 30,
      left: 5,
      right: 50,
    },
  ],
};
const soup = { ...buns, title: "Test pea soup", pages: [2], doubts: [] };

/** What it finds, by the number of photos it is asked about. */
const testAnswers: Record<number, object> = {
  1: { recipes: [buns], unreadable: [] },
  2: { recipes: [buns, soup], unreadable: [] },
  3: { recipes: [], unreadable: [{ page: 1, problem: "too-dark" }] },
};

/** Runs a stand-in for an AI service, as slow as a very fast one. */
export function runReaderStandIn(port: number, answers = testAnswers): Server {
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (part: Buffer) => (body += part.toString()));
    request.on("end", () => {
      const photos = body.split("data:image/jpeg;base64,").length - 1;
      const pieces = [JSON.stringify(answers[photos])];
      const events = languages.openAi({ pieces });
      setTimeout(() => {
        response.setHeader("content-type", "text/event-stream");
        for (const event of events) {
          response.write(`data: ${JSON.stringify(event)}\n\n`);
        }
        response.end();
      }, 1_500);
    });
  });
  return server.listen(port, "127.0.0.1");
}
