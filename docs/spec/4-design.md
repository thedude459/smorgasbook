# 4. Design

How Smorgasbook looks and behaves, so that a new page fits in without asking.

## What it should feel like

A family's own table, not a food magazine: warm, and with a place for everyone. It is for recipes that are generations old, and for new ones that may become a tradition. People of every age use it, often on a phone with floury hands. So the words are plain, the text is large, and each page has one clear thing to do.

The look comes from a set table: enamel plates with a coloured rim, a label as on a jar of jam, and a checked cloth in butter yellow. One strong colour, **lingonberry**, is for what can be pressed.

## The table

A checked cloth lies across the page where people arrive: a cookbook, a recipe, signing in and an invitation. Nowhere else, so that it stays special and forms stay calm. What lies on it is always on a label, a card or a plate, or in bold letters that read well on every check.

- A **cookbook** has its name on the label, and the plates of the six people with the most recipes. A plate opens their recipes. An empty cookbook has three empty plates, and asks what goes in first.
- A **recipe** has a card with how its story starts, and whose it is. The story comes before anything else, because it is why the recipe was kept. Only a first line of at most 200 characters is shown large; the rest follows as text under the buttons.
- An **invitation** has an empty plate for the person who opens it.

## Logo and name

An open book on an enamel plate, in lingonberry and white, in light and dark mode alike. The name is always written *Smorgasbook*. The line that goes with it is "A little of everything, from everyone at the table."

## Plates

Everyone a recipe comes from has a plate, with a colour and the first letter of their name. The same name has the same plate everywhere. Two people can share a colour, so the name always stands beside the plate. A recipe without a name gets an empty one.

A recipe never looks unfinished because it has no photo (BOOK-11). The plate stays where it is with or without one. In a cookbook each recipe shows how its story starts, and the photo stands small at the end of the line, and on a recipe under the buttons. Nothing on a page says that a photo is missing. It stays off the paper when someone prints.

## Colours

The colours are named at the top of `src/app/globals.css`, each with a light and a dark value. Pages use the names, never a colour of their own.

| Name | Used for |
|---|---|
| `--berry` | Links, main buttons, the edge of a label, focus |
| `--on-berry` | Text on a main button |
| `--ink`, `--quiet` | Text, and text that matters less |
| `--page`, `--card`, `--tint` | The page, boxes to type in, and error messages |
| `--butter` | Quiet buttons, the chosen tab, and helpful hints |
| `--cloth`, `--check` | The tablecloth and its checks |
| `--line` | Lines between things. Too faint to be the only sign of something |

Colour is never the only sign of anything. Text has a contrast of at least 4.5 to 1, which axe checks on the pages in our browser stories, in light and dark. It cannot see through a pattern, so check text on the cloth by hand after changing those colours.

## Type

*Caprasimo* is for titles, plates and numbers: round and heavy, as on community cookbooks of the 1970s. Everything to read is in *Familjen Grotesk*, which means "the family" in Swedish. A title in letters Caprasimo does not have, such as Greek, is bold in another font. Both are free under the Open Font License and come from our own server, so no other company sees who visits. Body text is 18 px and nothing is smaller than 16 px.

## Page layout

- The menu is one line on a phone: the logo, Families and Account. The rest is on those pages.
- The way back is at the top.
- What someone can do with a page stands in one row under its title or cloth, never below a long list or text. What they need less often is in the "⋯" menu at its end.
- One filled button for what most people came to do. Other buttons have only an outline. On a recipe, which people come to read, all of them are quiet.
- Anything that deletes is folded away or has a page of its own, which says what will happen.
- A form asks as a relative would, such as "What is the story?". It asks for the main things first and folds the rest under "More details".
- A list is written in rows, one box each, never in columns, which are too narrow on a phone. Each row has one "⋯" button for moving and removing. Before scripts have loaded, the list is one large box with a line for each.
- Suggestions stand in a row under the box as buttons, never in the way of what is being typed.
- Text and forms stay narrow on a wide screen. A cookbook gets two columns, and a recipe has its ingredients beside the steps.
- Everything that can be tapped is at least 44 px high, and works with a keyboard and before scripts have loaded.

## Words

Write as you would speak to a relative: "Add a recipe", not "Create new entry". Say what happened and what to do next. A button says what it does, and a page says when something cannot be undone.

## A downloaded cookbook

The page in a download has the look of the app: the cloth with the label, a plate for each person, and the same colours. It has to work for decades without the app and the internet. So its style is short and its own, in `page-look.ts` beside the download route, and the font for titles is written into it. Everything to read is in the font of the device. A test compares its colours with those of the app. On paper, each recipe starts a new page.

After changing it, write `website/public/sample-cookbook.html` again, which shows visitors what a download looks like.

## The website

The [website](../../website/) has the same colours and fonts, in `website/src/styles/theme.css`, and its front page has the tablecloth and the label. When a page of the app changes, take its picture in `website/src/assets/` again, with the recipes from `website/public/sample-cookbook.html` and nobody's own. `website/public/link.png` shows when someone sends a link to the website. The maintainer uploads the same picture for the repository, under Settings, General, Social preview.
