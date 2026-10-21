import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import {
  consumeQuota,
  refundQuota,
  resolveSubject,
  attachDeviceCookie,
  GUEST_DAILY_LIMIT,
  USER_DAILY_LIMIT,
} from "@/lib/ai-quota";
import { logAiRequest } from "@/lib/ai-log";

const anthropic = new Anthropic();

const MAX_INGREDIENTS = 20;
const MAX_INGREDIENT_LENGTH = 30;

const RECIPES_SCHEMA = {
  type: "object",
  properties: {
    recipes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          description: { type: "string" },
          difficulty: { type: "string", enum: ["쉬움", "보통", "어려움"] },
          cooking_time: { type: "string" },
          servings: { type: "string" },
          ingredients: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                amount: { type: "string" },
                owned: { type: "boolean" },
              },
              required: ["name", "amount", "owned"],
              additionalProperties: false,
            },
          },
          steps: { type: "array", items: { type: "string" } },
          tip: { type: "string" },
        },
        required: [
          "name",
          "description",
          "difficulty",
          "cooking_time",
          "servings",
          "ingredients",
          "steps",
          "tip",
        ],
        additionalProperties: false,
      },
    },
  },
  required: ["recipes"],
  additionalProperties: false,
};

const SYSTEM_PROMPT = `당신은 한국 가정식 요리 전문가입니다.
사용자가 냉장고에 있는 재료를 알려주면, 그 재료로 만들 수 있는 한국 가정식 레시피 3개를 추천해주세요.

규칙:
- 반드시 사용자가 가진 재료를 최대한 활용하세요
- 한국 가정에서 흔히 있는 기본 양념(소금, 설탕, 간장, 고추장, 된장, 참기름, 식용유, 후추, 마늘, 파 등)은 있다고 가정하세요
- 실제로 만들 수 있는 현실적인 레시피만 추천하세요
- 조리 과정은 구체적이고 따라하기 쉽게 작성하세요

반드시 아래 JSON 형식으로만 응답하세요. 다른 텍스트 없이 JSON만 출력하세요:
{
  "recipes": [
    {
      "name": "레시피 이름",
      "description": "한 줄 설명",
      "difficulty": "쉬움|보통|어려움",
      "cooking_time": "약 20분",
      "servings": "2인분",
      "ingredients": [
        { "name": "재료명", "amount": "분량", "owned": true/false }
      ],
      "steps": ["1단계 설명", "2단계 설명", ...],
      "tip": "요리 팁 한 줄"
    }
  ]
}

owned가 true인 재료는 사용자가 가지고 있는 재료, false는 기본 양념이나 추가로 필요한 재료입니다.`;

export async function POST(request: NextRequest) {
  const startedAt = Date.now();
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Claude API 키가 설정되지 않았습니다." },
      { status: 500 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    logAiRequest({ outcome: "invalid_input", startedAt });
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }

  const raw = (body as { ingredients?: unknown })?.ingredients;
  const ingredients = Array.isArray(raw)
    ? raw
        .filter((i): i is string => typeof i === "string")
        .map((i) => i.trim())
        .filter(Boolean)
    : [];

  if (ingredients.length === 0) {
    logAiRequest({ outcome: "invalid_input", startedAt, ingredientCount: 0 });
    return NextResponse.json({ error: "재료를 입력해주세요." }, { status: 400 });
  }
  if (
    ingredients.length > MAX_INGREDIENTS ||
    ingredients.some((i) => i.length > MAX_INGREDIENT_LENGTH)
  ) {
    logAiRequest({
      outcome: "invalid_input",
      startedAt,
      ingredientCount: ingredients.length,
    });
    return NextResponse.json(
      {
        error: `재료는 ${MAX_INGREDIENTS}개까지, 각 ${MAX_INGREDIENT_LENGTH}자 이내로 입력해주세요.`,
      },
      { status: 400 },
    );
  }

  const subject = await resolveSubject(request);
  // 처음 온 기기에는 체험판 횟수를 셀 기기 ID 쿠키를 함께 내려줌
  const reply = (body: object, init?: ResponseInit) =>
    attachDeviceCookie(NextResponse.json(body, init), subject);
  const logBase = {
    startedAt,
    subjectKey: subject.key,
    isGuest: subject.isGuest,
    ingredientCount: ingredients.length,
  };
  let quota;
  try {
    quota = await consumeQuota(subject);
  } catch {
    logAiRequest({ ...logBase, outcome: "quota_error" });
    return reply(
      { error: "사용량 확인 중 오류가 발생했습니다." },
      { status: 500 },
    );
  }

  if (!quota.allowed) {
    const loginHint = `로그인하면 하루 ${USER_DAILY_LIMIT}회까지 이용할 수 있어요.`;
    const error =
      quota.reason === "global"
        ? "오늘 서비스 전체 AI 사용량이 모두 소진되었어요. 내일 다시 이용해주세요."
        : quota.reason === "ip"
          ? `지금 접속한 네트워크에서 오늘 체험판 사용량이 모두 소진되었어요. ${loginHint}`
          : subject.isGuest
            ? `체험판은 하루 ${GUEST_DAILY_LIMIT}회까지예요. ${loginHint}`
            : `AI 레시피는 하루 ${USER_DAILY_LIMIT}회까지 이용할 수 있어요. 내일 다시 이용해주세요.`;
    logAiRequest({
      ...logBase,
      outcome:
        quota.reason === "global"
          ? "limit_global"
          : quota.reason === "ip"
            ? "limit_ip"
            : "limit_user",
    });
    return reply(
      { error, limitReached: true, isGuest: subject.isGuest },
      { status: 429 },
    );
  }

  try {
    const userMessage = `냉장고에 있는 재료: ${ingredients.join(", ")}`;

    const response = await anthropic.beta.messages.create({
      model: "claude-sonnet-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userMessage }],
      output_config: {
        effort: "low",
        format: { type: "json_schema", schema: RECIPES_SCHEMA },
      },
    });

    const usageLog = {
      ...logBase,
      remaining: quota.remaining,
      model: response.model,
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
    };

    if (response.stop_reason === "refusal") {
      await refundQuota(subject);
      logAiRequest({ ...usageLog, outcome: "refusal" });
      return reply(
        { error: "AI가 이 요청에 대한 레시피 생성을 거절했습니다." },
        { status: 500 },
      );
    }

    const content = response.content.find((b) => b.type === "text")?.text;
    if (!content) {
      await refundQuota(subject);
      logAiRequest({ ...usageLog, outcome: "empty_response" });
      return reply(
        { error: "AI 응답을 받지 못했습니다." },
        { status: 500 },
      );
    }

    const parsed = JSON.parse(content);
    const recipes = parsed.recipes.map(
      (r: Record<string, unknown>, idx: number) => ({
        ...r,
        id: `ai-${Date.now()}-${idx}`,
      }),
    );

    logAiRequest({ ...usageLog, outcome: "success" });
    return reply({ recipes, remaining: quota.remaining });
  } catch (e) {
    await refundQuota(subject).catch(() => {});
    logAiRequest({
      ...logBase,
      outcome: "error",
      errorName: e instanceof Error ? e.name : "Unknown",
    });
    const message = e instanceof SyntaxError
      ? "AI 응답 파싱에 실패했습니다."
      : "레시피 생성 중 오류가 발생했습니다.";
    return reply({ error: message }, { status: 500 });
  }
}
