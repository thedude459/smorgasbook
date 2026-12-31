# 9. Imports are kept apart from recipes

Date: 2026-12-31

## Situation

An AI model reads photos of old cards, and a person must check the result before it goes in the cookbook (IMP-7). Reading takes seconds to minutes, so what was read has to wait somewhere, also after the person has closed the page. The first design was a recipe with the status "draft".

## Decision

**An import has records of its own**, with its photos, how far it is, and what was found. Only when a person saves a recipe does it become one, in the same transaction that marks it as saved in the import.

**Only the person who added the photos can open it**, not the rest of the family and not its owner. If they leave the family, their unfinished imports for it are removed.

**Doubtful readings name the words, not the line number.** A mark stays with its line when lines move, and ends by itself when someone changes the words. Marks are stored with the recipe, because someone may save before every one is checked (IMP-6).

**The answer comes first, the reading afterwards**, with `after()` from Next.js. It needs no queue, and works the same on Vercel and in Docker. The import notes when its time is up. If the server stopped meanwhile, the page then offers to try again.

## Consequences

- No list, count, download or share link has to remember to leave out drafts, because there are none among the recipes. Forgetting it once would have shown guests something nobody had checked.
- A mark cannot follow words that change in the same moment as they are confirmed. Then it ends, which is right: a person has looked at them.
- Reading cannot take longer than the server allows, which is 5 minutes on Vercel.
- What was read is JSON in one column. It is checked against a schema when it is read back.
