import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { cleanIngredients } from "@/lib/match";
import { getImageFlags } from "@/lib/image-flags";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const recipeId = Number(id);

  const { data: row, error } = await supabase
    .from("recipes")
    .select(
      `
      *,
      ingredients (*),
      recipe_steps (*),
      nutrition (*)
    `,
    )
    .eq("id", recipeId)
    .single();

  if (error || !row) {
    return NextResponse.json({ error: "Recipe not found" }, { status: 404 });
  }

  // nutrition은 레시피당 1개(1:1)라 객체로 오지만, 배열로 오는 경우도 대비
  const nutrition = Array.isArray(row.nutrition) ? row.nutrition[0] : row.nutrition;

  const flag = (await getImageFlags()).get(recipeId);

  const recipe = {
    id: row.id,
    name: row.name,
    cooking_method: row.cooking_method,
    category: row.category,
    weight: row.weight,
    calories: row.calories,
    // 숨김 목록(recipe_image_flags)에 오른 잘못된 사진은 보내지 않음
    image_large: flag?.hideMain ? "" : row.image_large,
    image_small: flag?.hideMain ? "" : row.image_small,
    ingredients_raw: row.ingredients_raw,
    ingredients: cleanIngredients(
      (row.ingredients || []).map(
        (i: { name: string; amount: string; type: "main" | "sauce" }) => ({
          name: i.name,
          amount: i.amount,
          type: i.type,
        }),
      ),
      row.name,
    ),
    steps: (row.recipe_steps || [])
      .sort(
        (a: { step_order: number }, b: { step_order: number }) =>
          a.step_order - b.step_order,
      )
      .map(
        (s: { step_order: number; description: string; image?: string }) => ({
          order: s.step_order,
          // 원문 앞의 "1." 번호는 화면의 단계 번호와 겹치므로 제거
          description: s.description.replace(/^\s*\d+\.\s*/, ""),
          image: flag?.hideSteps.includes(s.step_order) ? undefined : s.image,
        }),
      ),
    nutrition: nutrition
      ? {
          calories: nutrition.calories,
          carbs: nutrition.carbs,
          protein: nutrition.protein,
          fat: nutrition.fat,
          sodium: nutrition.sodium,
        }
      : { calories: "", carbs: "", protein: "", fat: "", sodium: "" },
  };

  return NextResponse.json({ recipe });
}
