/** What a stand-in for an AI service should do with a request. */
export interface StandInAnswer {
  /** The answer, in the pieces in which it is sent. */
  pieces?: string[];
  /** Why the model stopped. */
  stopped?: "done" | "too-long" | "refused" | "broke-off";
  /** An error to give instead, as an HTTP status. */
  status?: number;
  /** A word for which the service refuses a question that has it. */
  unknownWord?: string;
}

/** What the adapter sent. */
interface SentRequest {
  url: string;
  headers: Headers;
  redirect: RequestRedirect | undefined;
  body: Record<string, unknown>;
}

type Speak = (answer: StandInAnswer) => object[];

/** How each service writes its answers, taken from its documentation. */
export const languages: Record<"anthropic" | "openAi", Speak> = {
  anthropic({ pieces = [], stopped = "done" }) {
    const reasons = {
      done: "end_turn",
      "too-long": "max_tokens",
      refused: "refusal",
      "broke-off": null,
    };
    const message = {
      id: "msg_1",
      type: "message",
      role: "assistant",
      model: "made-up",
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 1, output_tokens: 1 },
    };
    return [
      { type: "message_start", message },
      {
        type: "content_block_start",
        index: 0,
        content_block: { type: "text", text: "" },
      },
      ...pieces.map((text) => ({
        type: "content_block_delta",
        index: 0,
        delta: { type: "text_delta", text },
      })),
      ...(stopped === "broke-off"
        ? []
        : [
            { type: "content_block_stop", index: 0 },
            {
              type: "message_delta",
              delta: { stop_reason: reasons[stopped], stop_sequence: null },
              usage: { output_tokens: 1 },
            },
            { type: "message_stop" },
          ]),
    ];
  },

  openAi({ pieces = [], stopped = "done" }) {
    const reasons = {
      done: "stop",
      "too-long": "length",
      refused: "content_filter",
      "broke-off": null,
    };
    const chunk = (delta: object, finish_reason: string | null) => ({
      id: "chat_1",
      object: "chat.completion.chunk",
      created: 1,
      model: "made-up",
      choices: [{ index: 0, delta, finish_reason }],
    });
    return [
      ...pieces.map((content) => chunk({ content }, null)),
      ...(stopped === "broke-off" ? [] : [chunk({}, reasons[stopped])]),
    ];
  },
};

/** Stands in for `fetch`, and remembers what was sent. */
export function makeAiService(speak: Speak, answer: StandInAnswer) {
  const sent: SentRequest[] = [];
  const fetch = async (url: string | URL | Request, init?: RequestInit) => {
    init?.signal?.throwIfAborted();
    sent.push({
      url: url instanceof Request ? url.url : String(url),
      headers: new Headers(init?.headers),
      redirect: init?.redirect,
      body: JSON.parse(init?.body as string) as Record<string, unknown>,
    });
    const isRefused =
      answer.unknownWord && String(init?.body).includes(answer.unknownWord);
    const status = answer.status ?? (isRefused ? 400 : null);
    if (status) {
      const error = {
        type: "made_up_error",
        code: "made_up_code",
        message: "key sk-secret, recipe Grandma's buns",
      };
      return Response.json(
        { type: "error", error },
        { status, headers: { "x-should-retry": "false" } },
      );
    }
    const events = speak(answer).map((event) => {
      const { type = "message" } = event as { type?: string };
      return `event: ${type}\ndata: ${JSON.stringify(event)}\n\n`;
    });
    return new Response(events.join(""), {
      headers: { "content-type": "text/event-stream" },
    });
  };
  return { fetch, sent };
}
