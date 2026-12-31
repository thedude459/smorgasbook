# 8. One question for every AI model

Date: 2026-12-31

## Situation

The host chooses the AI model that reads scans, including free and local ones (HOST-4), and nothing may tie a site to one company. Models differ in what they cost, what happens with the photos, and how well they read handwriting.

## Decision

**Two adapters.** Most services speak the language of OpenAI's chat completions, so `openai-compatible` covers Vercel AI Gateway, OpenRouter, Gemini, OpenAI and Ollama. `anthropic` is for Anthropic's own service, whose fixed form for answers is not part of that language.

**Adapters only carry the question.** The instructions, the form of the answer and every check are in `core/recipes/read-recipes.ts`, so a recipe is copied by the same rules whichever model does it. A new service needs one file that sends pictures and gives back text.

**The makers' own libraries,** `@anthropic-ai/sdk` and `openai`, each in one file and loaded only if chosen. They handle retries, and answers that arrive in pieces. Both are under the Apache 2.0 license. `@vercel/oidc`, by Vercel and with the same license, gives the project's identity, so that a site on Vercel needs no key for the gateway.

We did not take Vercel's **AI SDK**, which wraps all of these: it needs a package for each service, and hides what is sent, which we want to see for private photos.

## Consequences

- The app relies on no feature that only some models have. A service may ignore the form we ask for, so an answer that does not fit can be corrected once.
- The libraries take settings of their own from the computer, such as another address. We set these ourselves, so that photos go only where the host said. Redirects are refused for the same reason.
- The identity that Vercel gives a project opens more than AI models. It is sent to Vercel's gateway and to no other address.
- Vercel AI Gateway and OpenRouter are asked to leave out makers that train on what they are sent, unless the host allows it. Other services cannot be asked, so the website tells hosts to read the terms.
- Tests use stand-ins, which cannot show how well a model reads. `npm run read-card` is for trying real cards, which stay out of the repository.
