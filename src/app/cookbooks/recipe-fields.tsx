import {
  recipeLanguages,
  type RecipeForm,
} from "../../core/recipes/recipe-form";
import type { Suggestions } from "../../core/recipes/suggestions";
import { ChoicesField } from "../../ui/choices-field";
import { Field, Select, TextArea } from "../../ui/field";
import { RowsField } from "./rows-field";

const SERVINGS = ["2", "4", "6", "8", "12"];
const TIMES = ["15 minutes", "30 minutes", "45 minutes", "1 hour", "2 hours"];

const languageNames = new Intl.DisplayNames("en", { type: "language" });

/** What someone fills in to write or edit a recipe. */
export function RecipeFields({
  recipe,
  suggestions,
  isTradition = false,
}: {
  recipe?: RecipeForm;
  suggestions: Suggestions;
  /** For a recipe that is new to the family. */
  isTradition?: boolean;
}) {
  const text = (name: keyof RecipeForm) => ({
    name,
    defaultValue: recipe?.[name],
  });
  return (
    <div className="asking">
      <Field label="What is it called?" {...text("title")} maxLength={200} />
      <ChoicesField
        label="Whose recipe is it?"
        {...text("fromPerson")}
        choices={suggestions.people}
        arePeople
        required={false}
        maxLength={200}
        hint="For example, Grandma Rose"
      />
      <TextArea
        label="What is the story?"
        {...text("description")}
        maxLength={20_000}
        hint={
          isTradition
            ? "When did you first make it? What makes it worth making again?"
            : "When do you have it? Who always asks for more?"
        }
      />
      <RowsField
        label="What goes in?"
        one="Ingredient"
        {...text("ingredients")}
        hint="One on each line, just as the family writes it"
        words={suggestions.ingredients}
      />
      <RowsField
        label="How do you make it?"
        one="Step"
        {...text("steps")}
        hint="One on each line"
        isNumbered
      />
      <details open={hasMore(recipe)}>
        <summary>More details: servings, times, notes and language</summary>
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
    </div>
  );
}

/** Tells whether anything is filled in that the short form leaves out. */
function hasMore(recipe: RecipeForm | undefined): boolean {
  if (!recipe) return false;
  const { servings, prepTime, cookTime, notes, language } = recipe;
  return (
    language !== "en" || [servings, prepTime, cookTime, notes].some(Boolean)
  );
}
