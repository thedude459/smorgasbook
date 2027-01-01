---
title: Read old cards with AI
description: Choose an AI model that copies recipes from photos and PDFs, what it costs, and what happens with the photos.
---

An AI model can copy a recipe from a photo of an old card, so that nobody has to type it. A person always checks the result beside the card. You choose the model, or none: without one, people add the photo and write the recipe themselves.

## What happens with the photos

The site sends them to the service you choose, and to nobody else. Old cards can carry names, addresses and stories, so read the service's terms first:

- **Does it learn from what it is sent?** Free offers often do, and people may look at the photos. Do not use such a service for real family cards.
- **How long does it keep them?**

Only a model on your own computer keeps everything at home. Before people send a photo, the page tells them which service gets it.

## Choose a service

| Service | Good to know |
|---|---|
| **Vercel AI Gateway** | One place for the models of many makers. The easiest if your site is on Vercel, because it needs no key |
| **OpenRouter** | The same idea, for a site anywhere. You can give a key a spending limit |
| **Anthropic, OpenAI, Google Gemini** | Directly from the maker. Google's free offer learns from what it is sent |
| **Ollama** | Runs on your own computer, at no cost. Needs a capable one, and small models misread more handwriting |

Set a spending limit at the service if it has one. Each person can have photos read 20 times a day, which `IMPORTS_PER_DAY` changes. The site also needs [a place for scans](/smorgasbook/host/scans/).

### Vercel AI Gateway

```bash
READER=openai-compatible
READER_BASE_URL=https://ai-gateway.vercel.sh/v1
READER_MODEL=anthropic/claude-haiku-5.5
```

The model is an example. Choose [one that we tried](#what-it-costs-and-which-models-we-tried), or another that can read pictures, from [Vercel's list](https://vercel.com/ai-gateway/models), and copy its name from there. On Vercel you need no key. Anywhere else, create one in Vercel and set `READER_API_KEY`.

### OpenRouter

```bash
READER=openai-compatible
READER_BASE_URL=https://openrouter.ai/api/v1
READER_MODEL=…
READER_API_KEY=…
```

### Google Gemini

```bash
READER=openai-compatible
READER_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
READER_MODEL=…
READER_API_KEY=…
```

### OpenAI

```bash
READER=openai-compatible
READER_BASE_URL=https://api.openai.com/v1
READER_MODEL=…
READER_API_KEY=…
```

### Anthropic

```bash
READER=anthropic
READER_MODEL=claude-haiku-5-5
READER_API_KEY=…
```

### Ollama on your own computer

```bash
READER=openai-compatible
READER_BASE_URL=http://localhost:11434/v1
READER_MODEL=qwen3-vl
```

If the site runs in Docker, `localhost` is the container itself. Use `http://host.docker.internal:11434/v1` for the computer it runs on, or the name of Ollama's own container, such as `http://ollama:11434/v1`. For a computer elsewhere on your network the address must start with `https://`, so that nobody can look at the photos on their way.

A site on Vercel cannot use a model at your home.

## What it costs, and which models we tried

In January 2027 we let five models read five old cards, 25 times each. Three cards were typed, and two were in clear handwriting. One leaves out how much flour it needs, and a good model says that it is unsure there.

| Model | 20 recipes | How well it read |
|---|---|---|
| **Gemini 3.8 Flash** | about 10 cents | Every amount right. Sometimes guessed the missing flour, and always marked it to check |
| **Claude Sonnet 5.6** | about 35 cents | The same |
| **Claude Haiku 5.5** | about 2 cents | Some amounts wrong. It marked most of them, but not all |
| **Gemini 3.5 Flash-Lite** | about 3 cents | A few amounts wrong, and it did not mark most of them |
| **GPT-6 Luna** | about 1 cent | Several amounts wrong, and it often did not mark them |

**We recommend Gemini 3.8 Flash or Claude Sonnet 5.6.** The others cost less, but then every line needs a closer look.

The costs are estimates in US dollars, through OpenRouter, for one phone photo per recipe. The back of a card, or a second page, adds to them. Prices change, so look them up before a big evening with the recipe box, and set a spending limit.

We found **no free model** to recommend for family cards. Most were too busy to answer, their makers may learn from the photos, and the one that answered got an amount wrong without marking it.

Five cards are few, and models change. Try your own before you decide.

## Models whose makers learn from what they are sent

Vercel AI Gateway and OpenRouter pass your photos on to the maker of a model. Smorgasbook asks them to use only makers that do not learn from the photos. If there is none for your model, reading fails. That is common with free models.

`READER_MAY_TRAIN=yes` turns this off. Use it only for a site with made-up cards. With other services Smorgasbook cannot ask, so their terms decide.

## Try a model with your own cards

No list can tell you how well a model reads your grandmother's hand. Try a few of your hardest cards before you decide:

1. [Prepare your computer](/smorgasbook/host/scans/#once-prepare-your-computer), up to the second step.
2. In that folder, make a file named `.env.reader` with the settings from above. Your computer always needs a key, also for Vercel AI Gateway.
3. Give it the photos of one recipe, such as the front and back of a card:

   ```bash
   npm run read-card -- front.jpg back.jpg
   ```

It prints the recipe, and what the model was not sure about. Check every amount against the card. It saves nothing, but it does send the photos to the service.

The photos must be JPEG files of at most 4 MB each. Git leaves `.env.reader` out. Never send it to anyone.
