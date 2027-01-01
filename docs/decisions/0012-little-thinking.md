# 12. Models think only a little before they read a card

Date: 2027-01-01

## Situation

Whoever runs a site pays for each card that is read. Most models now think before they answer. We counted what reading costs, with four old recipe cards from Wikimedia Commons, two typed and two written by hand.

| Model | | Words read | Words written | of which thinking | US cents a card |
|---|---|---|---|---|---|
| Claude Haiku 5.5 | as it comes | 2,800 | 1,850 | 1,480 | 0.12 |
| | little thinking | 2,800 | 860 | 390 | 0.07 |
| Claude Sonnet 5.6 | as it comes | 3,040 | 900 | 590 | 1.50 |
| | little thinking | 3,060 | 770 | 450 | 1.38 |
| Gemini 3.8 Flash | as it comes | 2,410 | 2,730 | 2,400 | 2.41 |
| | little thinking | 2,410 | 230 | 0 | 0.53 |

"Words" are tokens, the pieces of words that services count. Written ones cost about five times as much as read ones. Each row is the average of 4 to 12 tries.

## Decision

**We ask for little thinking** (`effort: "low"`, or `reasoning_effort` in OpenAI's language). It read no amount worse, and was faster: half the time with Haiku, and 3 seconds instead of 20 with Gemini.

**A model that cannot be told is asked again without.** Older and smaller models refuse the whole question for a setting they do not know. Services normally do not charge for a refused question. A setting for the host would be one more thing to get wrong.

**Photos stay as large as they are.** At 72% of their width, they saved a tenth of the cost with Haiku, and it then got amounts wrong without saying that it was unsure. A wrong amount that nobody is told about is the worst that can happen.

**We do not ask services to remember our instructions** between cards. That costs extra at first with some of them, and pays off only if the next card follows within minutes. The instructions come first in every question, so services that remember by themselves can.

## Consequences

- The cards were small pictures. With one as large as the app sends from a phone, Claude's models read about twice as many words, and Gemini's the same number. Whether that helps them read needs real photos.
- New models may behave differently. Count again before changing any of this.
- The numbers come from few cards in clear handwriting. They show what thinking costs better than they show how well a model reads.
