import type { RecipeContent } from "./recipe";
import { groupRows } from "./rows";

/** What a form offers while someone writes a recipe (BOOK-13). */
export interface Suggestions {
  /** Names of whose recipes there are, the most common first. */
  people: string[];
  /** Ingredients, the most common in this cookbook first. */
  ingredients: string[];
}

/** So that a large cookbook does not make a page slow to load. */
const MOST = { people: 50, ingredients: 400 };

const commonIngredients =
  "allspice,almonds,apples,bacon,baking powder,baking soda,basil,bay leaf,beans,beef broth,blueberries,bread,breadcrumbs,brown sugar,butter,buttermilk,cabbage,cardamom,carrots,celery,cheddar cheese,chicken,chicken broth,chocolate chips,cinnamon,cloves,cocoa powder,corn,cornstarch,cranberries,cream,cream cheese,cucumber,cumin,dill,eggs,flour,garlic,ginger,ground beef,ground pork,ham,honey,icing sugar,leeks,lemon juice,lemon zest,lingonberries,maple syrup,mayonnaise,milk,molasses,mushrooms,mustard,nutmeg,oats,olive oil,onion,orange juice,oregano,paprika,parsley,peas,pecans,pepper,potatoes,pumpkin,raisins,rhubarb,rice,rosemary,rye flour,sage,salmon,salt,shortening,sour cream,soy sauce,strawberries,sugar,thyme,tomato paste,tomatoes,turnip,vanilla,vegetable oil,vinegar,walnuts,water,whipping cream,white wine,whole wheat flour,yeast,yogurt,zucchini".split(
    ",",
  );

// An amount, a unit and "of", such as "1 1/2 cups of". What is not known here
// stays in the suggestion, which is harmless.
const AMOUNT =
  /^(?:about\s+)?[\d\s./–-]*[\p{No}]?\s*(?:an?\s+)?(?:(?:cups?|tablespoons?|tbsp|teaspoons?|tsp|pounds?|lbs?|ounces?|oz|grams?|g|kg|ml|dl|cl|l|litres?|liters?|pints?|quarts?|cans?|packets?|packages?|sticks?|cloves?|slices?|pinch(?:es)?|handfuls?|dash(?:es)?|msk|tsk)\b\.?\s+)?(?:of\s+)?/iu;

/**
 * Finds what to offer in the recipes of one cookbook, which the caller has
 * checked the person may open. One family's words never reach another.
 */
export function suggestFrom(contents: RecipeContent[]): Suggestions {
  const ingredients = contents.flatMap(({ ingredients: lines }) =>
    groupRows(lines).flatMap((section) => section.lines.map(nameIngredient)),
  );
  return {
    people: listPeople(contents).slice(0, MOST.people),
    ingredients: [
      ...new Set([...byUse(ingredients.filter(isWord)), ...commonIngredients]),
    ].slice(0, MOST.ingredients),
  };
}

/** Finds "rye flour" in "1 ½ cups rye flour, sifted". */
function nameIngredient(line: string): string {
  const name = line
    .replace(AMOUNT, "")
    .split(/[,;:(]/)[0]!
    .trim();
  // Anything longer is a sentence.
  return name.split(/\s+/).length <= 3 ? name : "";
}

/** Lists everyone the recipes come from, those with the most recipes first. */
export function listPeople(
  recipes: Pick<RecipeContent, "fromPerson">[],
): string[] {
  const names = recipes.map(({ fromPerson }) => fromPerson.trim());
  return byUse(names.filter(Boolean));
}

/** Leaves out what is too short to be worth a tap. */
function isWord(text: string): boolean {
  return text.length >= 3;
}

/** Without doubles that differ only in capitals, the most used first. */
function byUse(values: string[]): string[] {
  const uses = new Map<string, { value: string; count: number }>();
  for (const value of values) {
    const found = uses.get(value.toLowerCase());
    if (found) found.count++;
    else uses.set(value.toLowerCase(), { value, count: 1 });
  }
  return [...uses.values()]
    .sort((a, b) => b.count - a.count)
    .map(({ value }) => value);
}
