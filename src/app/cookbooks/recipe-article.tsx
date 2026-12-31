import { Fragment, type ReactNode } from "react";
import type { RecipeContent } from "../../core/recipes/recipe";
import { groupRows, readRow } from "../../core/recipes/rows";
import { splitStory } from "../../core/recipes/story";
import { Plate } from "../../ui/plate";
import { Table } from "../../ui/table";

/** A recipe to read and cook from, for its family and for guests. */
export function RecipeArticle({
  content,
  picture,
  actions,
  children,
}: {
  content: RecipeContent;
  picture?: ReactNode;
  /** What to do with it, under how its story starts. */
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const facts = [
    ["Servings", content.servings],
    ["Preparation", content.prepTime],
    ["Cooking", content.cookTime],
  ].filter(([, value]) => value);
  const written = { lang: content.language || undefined };
  const { opening, rest } = splitStory(content.description);
  return (
    <article className="recipe wide">
      <h1 {...written}>{content.title}</h1>
      {(opening || content.fromPerson) && (
        <Table>
          <div className="card">
            {opening && (
              <p className="opening" {...written}>
                {opening}
              </p>
            )}
            {content.fromPerson && (
              <p className="from">
                <Plate name={content.fromPerson} />
                <span>From {content.fromPerson}</span>
              </p>
            )}
          </div>
        </Table>
      )}
      {actions}
      {picture}
      {rest && (
        <p className="written" {...written}>
          {rest}
        </p>
      )}
      {facts.length > 0 && (
        <dl>
          {facts.map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd {...written}>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <Cooking content={content} />
      {content.notes && (
        <>
          <h2>Notes</h2>
          <p className="written" {...written}>
            {content.notes}
          </p>
        </>
      )}
      <StillInDoubt content={content} />
      {children}
    </article>
  );
}

/** Names the parts that nobody has checked, other than lines (IMP-6). */
function StillInDoubt({ content: { unsure } }: { content: RecipeContent }) {
  const parts = unsure.map(({ field }) => field).filter(isPart);
  if (parts.length === 0) return null;
  const names = [...new Set(parts)].map((part) => partNames[part]);
  return (
    <p className="mark">
      Hard to read on the original, and not checked yet: {names.join(", ")}.
    </p>
  );
}

const partNames = {
  title: "the name",
  fromPerson: "whose it is",
  description: "the story",
  servings: "the servings",
  prepTime: "the preparation time",
  cookTime: "the cooking time",
  notes: "the notes",
};

function isPart(field: string): field is keyof typeof partNames {
  return field in partNames;
}

/** What someone follows while cooking. Ticks are not kept. */
function Cooking({
  content: { ingredients, steps, language, unsure },
}: {
  content: RecipeContent;
}) {
  const written = { lang: language || undefined };
  const isUnsure = (list: "ingredients" | "steps", line: string) =>
    unsure.some(
      ({ field, text }) => field === list && readRow(text).text === line,
    );
  return (
    <div className="cooking">
      {ingredients.length > 0 && (
        <section>
          <h2>Ingredients</h2>
          {groupRows(ingredients).map(({ heading, lines, start }) => (
            <Fragment key={start + heading}>
              {heading && <h3 {...written}>{heading}</h3>}
              {/* Safari reads out a list without dots only if told to. */}
              <ul role="list" {...written}>
                {lines.map((line, index) => (
                  <li key={index}>
                    <label>
                      <input type="checkbox" />
                      <span>
                        {line}
                        {isUnsure("ingredients", line) && <Unsure />}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </Fragment>
          ))}
        </section>
      )}
      {steps.length > 0 && (
        <section>
          <h2>Steps</h2>
          {groupRows(steps).map(({ heading, lines, start }) => (
            <Fragment key={start + heading}>
              {heading && <h3 {...written}>{heading}</h3>}
              <ol role="list" start={start} {...written}>
                {lines.map((line, index) => (
                  <li key={index}>
                    <span>
                      {line}
                      {isUnsure("steps", line) && <Unsure />}
                    </span>
                  </li>
                ))}
              </ol>
            </Fragment>
          ))}
        </section>
      )}
    </div>
  );
}

function Unsure() {
  return (
    <small className="mark" lang="en">
      {" "}
      Hard to read on the original
    </small>
  );
}
