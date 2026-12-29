# 4. Design

How Smorgasbook looks and behaves, so that a new page fits in without asking.

## What it should feel like

A family's own kitchen, not a food magazine. People of every age use it, often on a phone with floury hands. So the words are plain, the text is large, and each page has one clear thing to do.

The look comes from Swedish enamelware: clean white, a coloured rim, and one strong colour, **lingonberry**.

## Logo and name

An open book on an enamel plate, in lingonberry and white, in light and dark mode alike. The name is always written *Smorgasbook*. The line that goes with it is "A little of everything, from everyone at the table."

## Plates

Everyone a recipe comes from has a plate, with a colour and the first letter of their name. The same name has the same plate everywhere. Two people can share a colour, so the name always stands beside the plate. A recipe without a name gets an empty one.

A recipe never looks unfinished because it has no photo (BOOK-11). The plate stays where it is with or without one. In a cookbook the photo stands small at the end of the line, and on a recipe between the buttons and the story. Nothing on a page says that a photo is missing. It stays off the paper when someone prints.

## Colours

The colours are named at the top of `src/app/globals.css`, each with a light and a dark value. Pages use the names, never a colour of their own.

| Name | Used for |
|---|---|
| `--berry` | Links, main buttons, the line under the menu, focus |
| `--on-berry` | Text on a main button |
| `--ink`, `--quiet` | Text, and text that matters less |
| `--page`, `--card`, `--tint` | The page, boxes to type in, and error messages |
| `--line` | Lines between things. Too faint to be the only sign of something |

Colour is never the only sign of anything. Text has a contrast of at least 4.5 to 1, which axe checks on the pages in our browser stories, in light and dark.

## Type

*Familjen Grotesk*, which means "the family" in Swedish. It is free under the Open Font License and comes from our own server, so no other company sees who visits. Body text is 18 px and nothing is smaller than 16 px.

## Page layout

- The menu is one line on a phone: the logo, Families and Account. The rest is on those pages.
- The way back is at the top.
- What someone can do with a page stands in one row under its title, never below a long list. What they need less often is in the "⋯" menu at its end.
- One filled button for what most people came to do. Other buttons have only an outline.
- Anything that deletes is folded away or has a page of its own, which says what will happen.
- A form asks for the main things first and folds the rest under "More details".
- A list is written in rows, one box each, never in columns, which are too narrow on a phone. Each row has one "⋯" button for moving and removing. Before scripts have loaded, the list is one large box with a line for each.
- Suggestions stand in a row under the box as buttons, never in the way of what is being typed.
- Text and forms stay narrow on a wide screen. A cookbook gets two columns, and a recipe has its ingredients beside the steps.
- Everything that can be tapped is at least 44 px high, and works with a keyboard and before scripts have loaded.

## Words

Write as you would speak to a relative: "Write a recipe", not "Create new entry". Say what happened and what to do next. A button says what it does, and a page says when something cannot be undone.
