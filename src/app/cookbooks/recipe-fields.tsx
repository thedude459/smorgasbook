import {
  recipeLanguages,
  type RecipeForm,
} from "../../core/recipes/recipe-form";
import { Field, TextArea } from "../../ui/field";

const languageNames = new Intl.DisplayNames("en", { type: "language" });

/** What someone fills in to write or edit a recipe. */
export function RecipeFields({ recipe }: { recipe?: RecipeForm }) {
  const text = (name: keyof RecipeForm) => ({
    name,
    defaultValue: recipe?.[name],
  });
  return (
    <>
      <Field label="Title" {...text("title")} maxLength={200} />
      <Field
        label="Whose recipe is it?"
        {...text("fromPerson")}
        required={false}
        maxLength={200}
        hint="For example, Grandma Rose"
      />
      <TextArea
        label="Ingredients"
        {...text("ingredients")}
        maxLength={20_000}
        hint="One on each line, just as the family writes it"
      />
      <TextArea
        label="Steps"
        {...text("steps")}
        maxLength={20_000}
        hint="One on each line"
      />
      <details open={hasMore(recipe)}>
        <summary>
          More details: story, servings, times, notes and language
        </summary>
        <TextArea
          label="The story behind it"
          {...text("description")}
          maxLength={20_000}
        />
        <Field
          label="Servings"
          {...text("servings")}
          required={false}
          maxLength={200}
        />
        <Field
          label="Preparation time"
          {...text("prepTime")}
          required={false}
          maxLength={200}
        />
        <Field
          label="Cooking time"
          {...text("cookTime")}
          required={false}
          maxLength={200}
        />
        <TextArea label="Notes" {...text("notes")} maxLength={20_000} />
        <label className="field">
          <span>Language it is written in</span>
          <select name="language" defaultValue={recipe?.language ?? "en"}>
            {recipeLanguages.map((language) => (
              <option key={language} value={language}>
                {language ? languageNames.of(language) : "Another, or not sure"}
              </option>
            ))}
          </select>
        </label>
      </details>
    </>
  );
}

/** Tells whether anything is filled in that the short form leaves out. */
function hasMore(recipe: RecipeForm | undefined): boolean {
  if (!recipe) return false;
  const { description, servings, prepTime, cookTime, notes, language } = recipe;
  return (
    language !== "en" ||
    [description, servings, prepTime, cookTime, notes].some(Boolean)
  );
}
