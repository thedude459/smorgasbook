import { Fragment, type ReactNode } from "react";
import type { RecipeContent } from "../../core/recipes/recipe";
import { groupRows } from "../../core/recipes/rows";
import { Plate } from "../../ui/plate";

/** A recipe to read and cook from, for its family and for guests. */
export function RecipeArticle({
  content,
  picture,
  actions,
  children,
}: {
  content: RecipeContent;
  picture?: ReactNode;
  /** What to do with it, under its title. */
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const facts = [
    ["Servings", content.servings],
    ["Preparation", content.prepTime],
    ["Cooking", content.cookTime],
  ].filter(([, value]) => value);
  const written = { lang: content.language || undefined };
  return (
    <article className="recipe wide">
      <h1 {...written}>{content.title}</h1>
      {content.fromPerson && (
        <p className="from">
          <Plate name={content.fromPerson} />
          <span>From {content.fromPerson}</span>
        </p>
      )}
      {actions}
      {picture}
      {content.description && (
        <p className="written" {...written}>
          {content.description}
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
      {children}
    </article>
  );
}

/** What someone follows while cooking. Ticks are not kept. */
function Cooking({
  content: { ingredients, steps, language },
}: {
  content: RecipeContent;
}) {
  const written = { lang: language || undefined };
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
                      <span>{line}</span>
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
                  <li key={index}>{line}</li>
                ))}
              </ol>
            </Fragment>
          ))}
        </section>
      )}
    </div>
  );
}
