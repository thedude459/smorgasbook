import {
  recipeLanguages,
  type RecipeForm,
} from "../../core/recipes/recipe-form";
<<<<<<< HEAD
import type { Suggestions } from "../../core/recipes/suggestions";
import { ChoicesField } from "../../ui/choices-field";
import { Field, Select, TextArea } from "../../ui/field";
import { RowsField } from "./rows-field";

const SERVINGS = ["2", "4", "6", "8", "12"];
const TIMES = ["15 minutes", "30 minutes", "45 minutes", "1 hour", "2 hours"];
=======
import { Field, Select, TextArea } from "../../ui/field";
>>>>>>> origin/main

const languageNames = new Intl.DisplayNames("en", { type: "language" });

/** What someone fills in to write or edit a recipe. */
export function RecipeFields({
  recipe,
  suggestions,
}: {
  recipe?: RecipeForm;
  suggestions: Suggestions;
}) {
  const text = (name: keyof RecipeForm) => ({
    name,
    defaultValue: recipe?.[name],
  });
  return (
    <>
      <Field label="Title" {...text("title")} maxLength={200} />
      <ChoicesField
        label="Whose recipe is it?"
        {...text("fromPerson")}
        choices={suggestions.people}
        required={false}
        maxLength={200}
        hint="For example, Grandma Rose"
      />
      <RowsField
        label="Ingredients"
        one="Ingredient"
        {...text("ingredients")}
        hint="One on each line, just as the family writes it"
        words={suggestions.ingredients}
      />
      <RowsField
        label="Steps"
        one="Step"
        {...text("steps")}
        hint="One on each line"
        isNumbered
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
        <ChoicesField
          label="Servings"
          {...text("servings")}
          choices={SERVINGS}
          required={false}
          maxLength={200}
        />
        <ChoicesField
          label="Preparation time"
          {...text("prepTime")}
          choices={TIMES}
          required={false}
          maxLength={200}
        />
        <ChoicesField
          label="Cooking time"
          {...text("cookTime")}
          choices={TIMES}
          required={false}
          maxLength={200}
        />
        <TextArea label="Notes" {...text("notes")} maxLength={20_000} />
        <Select
          label="Language it is written in"
          name="language"
          defaultValue={recipe?.language ?? "en"}
        >
          {recipeLanguages.map((language) => (
            <option key={language} value={language}>
              {language ? languageNames.of(language) : "Another, or not sure"}
            </option>
          ))}
        </Select>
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
