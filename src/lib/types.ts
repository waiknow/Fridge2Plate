export interface Recipe {
  id: number;
  name: string;
  cooking_method: string;
  category: string;
  weight: string;
  calories: string;
  image_large: string;
  image_small: string;
  ingredients_raw: string;
  ingredients: Ingredient[];
  steps: RecipeStep[];
  nutrition: Nutrition;
  youtube_video_id?: string;
}

export interface Ingredient {
  name: string;
  amount: string;
  type: "main" | "sauce";
}

export interface RecipeStep {
  order: number;
  description: string;
  image?: string;
}

export interface Nutrition {
  calories: string;
  carbs: string;
  protein: string;
  fat: string;
  sodium: string;
}

// 식약처 레시피 검색 결과용 요약 (조리 순서·영양 정보 제외)
export interface RecipeSummary {
  id: number;
  name: string;
  cooking_method: string;
  category: string;
  calories: string;
  image_large: string;
  ingredients: Ingredient[];
}

export interface MatchedRecipe
  extends Omit<RecipeSummary, "ingredients"> {
  match_rate: number;
  matched_ingredients: string[];
  missing_main: string[];
  missing_sauce: string[];
}

export interface AIRecipe {
  id: string;
  name: string;
  description: string;
  difficulty: "쉬움" | "보통" | "어려움";
  cooking_time: string;
  servings: string;
  ingredients: AIIngredient[];
  steps: string[];
  tip: string;
  source_video_id?: string;
}

export interface AIIngredient {
  name: string;
  amount: string;
  owned: boolean;
}

export interface TvVideo {
  videoId: string;
  title: string;
  channel: string;
  program: string;
  views: number;
}
