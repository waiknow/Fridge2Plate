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
import { getApprovalStatus } from "@/lib/approval";
import {
  searchYoutubeWithTranscripts,
  VideoWithTranscript,
} from "@/lib/youtube-transcript";

const anthropic = new Anthropic();

const MAX_INGREDIENTS = 20;
const MAX_INGREDIENT_LENGTH = 30;

function buildSchema(withVideoId: boolean) {
  const properties: Record<string, unknown> = {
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
  };
  const required = [
    "name",
    "description",
    "difficulty",
    "cooking_time",
    "servings",
    "ingredients",
    "steps",
    "tip",
  ];

  if (withVideoId) {
    properties.source_video_id = { type: "string" };
    required.splice(1, 0, "source_video_id");
  }

  return {
    type: "object",
    properties: {
      recipes: {
        type: "array",
        items: {
          type: "object",
          properties,
          required,
          additionalProperties: false,
        },
      },
    },
    required: ["recipes"],
    additionalProperties: false,
  };
}

function buildGroundedPrompt(
  videos: VideoWithTranscript[],
  ingredients: string[],
) {
  const videoRefs = videos
    .map(
      (v, i) =>
        `[영상 ${i + 1}] videoId: "${v.videoId}" — "${v.title}"\n설명: ${v.transcript}`,
    )
    .join("\n\n");

  return `당신은 집에서 식사를 준비하는 사람을 돕는 요리 전문가입니다. 사용자는 "오늘 뭐 먹지?"를 고민하거나, 냉장고에 있는 여러 재료를 처리하려는 사람입니다. 아래 유튜브 요리 영상 설명을 근거로, 사용자가 입력한 재료를 레시피의 중심(주재료)으로 쓰는 레시피 3개를 추천하세요. 음식 종류는 한식·중식·일식·양식 등 가리지 않습니다.

## 참고 유튜브 영상
${videoRefs}

작성 절차:
1. 각 영상 설명에서 재료 목록, 분량, 조리 순서, 불 세기, 시간을 파악하세요.
2. 조리법 분류(볶음, 조림·찜, 국·찌개·수프, 전·부침·튀김, 구이·스테이크, 무침·샐러드, 면·파스타, 밥·덮밥·리조또 중 택1)를 레시피 3개에 서로 다르게 정하세요. 같은 분류나 같은 메뉴를 두 번 쓰지 마세요. 영상 근거가 허락하면 음식 종류(한식·중식·일식·양식 등)도 섞어 주세요.
3. 아래 규칙에 따라 각 레시피를 작성한 뒤, 3개가 조리법·메뉴 종류에서 겹치지 않는지 확인하세요.

규칙:
1. 레시피의 재료와 분량은 영상 설명에 있는 것을 그대로 반영하세요. 임의로 줄이거나 빼지 말고, 영상 설명에 없는 재료·분량·조리 단계를 새로 만들지 마세요. 인분이 다르면 2인분으로 환산하세요.
2. source_video_id에는 근거로 삼은 영상의 videoId를 정확히 넣으세요. 레시피 3개 중 최소 2개는 반드시 videoId를 넣으세요. 영상 설명에 재료와 조리법이 전혀 없어 근거로 쓸 수 없는 경우에만 빈 문자열을 넣으세요.
3. 입력 재료를 주재료로 충실히 쓰고, 추가로 구매해야 하는 재료는 최소화하세요. owned는 사용자가 입력한 재료에만 true로 표기하고, 나머지는 false로 하세요.
4. 조리 순서는 초보자도 따라 할 수 있도록 단계마다 불 세기(약불·중불·센불), 시간(분·초), 뒤집기나 익힘의 기준을 구체적으로 쓰세요. '적당히', '노릇하게'만 쓰지 말고 확인 기준을 함께 쓰세요.
5. 분량은 '적당량', '약간'처럼 모호하게 두지 말고, 영상 설명의 수치를 그대로 쓰거나 2인분 기준 g·개·큰술 등으로 명확히 적으세요.
6. 나라를 가리지 않되, 가정집 부엌의 일반 도구(프라이팬·냄비·전자레인지·오븐 정도)로 실제로 만들 수 있고, 한국 마트에서 구하기 쉬운 재료여야 하며, 맛 조합·분량·시간이 현실적이어야 합니다.

응답은 아래 JSON 형식으로만 출력하세요. 필드는 name, source_video_id, description, difficulty, cooking_time, servings, ingredients[name, amount, owned], steps, tip입니다. ingredients의 owned는 입력 재료이면 true, 아니면 false입니다.`;
}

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

  let subject;
  try {
    subject = await resolveSubject(request);
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("auth_error:")) {
      logAiRequest({ startedAt, outcome: "auth_error", ingredientCount: ingredients.length });
      return NextResponse.json(
        { error: "로그인이 만료되었어요. 다시 로그인해주세요.", authExpired: true },
        { status: 401 },
      );
    }
    throw e;
  }

  // 로그인 사용자는 관리자 승인을 받아야 쓸 수 있다 (로그인하지 않은 체험판은 기기·IP 횟수 제한만 적용)
  if (subject.user && (await getApprovalStatus(subject.user)) !== "approved") {
    return NextResponse.json(
      { error: "관리자 승인 후 이용할 수 있어요.", approvalRequired: true },
      { status: 403 },
    );
  }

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
    // 유튜브 자막 기반 레시피 생성: 재료로 유튜브 검색 → 자막 추출 → AI가 자막 참고하여 생성
    const youtubeApiKey = process.env.YOUTUBE_API_KEY;
    let videos: VideoWithTranscript[] = [];
    if (youtubeApiKey && youtubeApiKey !== "your_youtube_api_key_here") {
      try {
        videos = await Promise.race([
          searchYoutubeWithTranscripts(
            ingredients.join(" "),
            youtubeApiKey,
            5,
          ),
          new Promise<VideoWithTranscript[]>((resolve) =>
            setTimeout(() => resolve([]), 8000),
          ),
        ]);
      } catch {
        // 유튜브 실패 시 순수 AI 생성으로 폴백
      }
    }

    if (videos.length === 0) {
      await refundQuota(subject).catch(() => {});
      logAiRequest({ ...logBase, outcome: "no_youtube" });
      return reply(
        { error: "관련 유튜브 영상을 찾지 못해 레시피를 만들 수 없었어요. 다른 재료로 시도해보세요." },
        { status: 500 },
      );
    }

    const systemPrompt = buildGroundedPrompt(videos, ingredients);
    const schema = buildSchema(true);

    const userMessage = `냉장고에 있는 재료: ${ingredients.join(", ")}`;

    const response = await anthropic.beta.messages.create({
      model: "claude-haiku-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: systemPrompt,
      messages: [{ role: "user", content: userMessage }],
      output_config: {
        effort: "low",
        format: { type: "json_schema", schema },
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
    const videoIdSet = new Set(videos.map((v) => v.videoId));
    const recipes = parsed.recipes
      .map((r: Record<string, unknown>, idx: number) => {
        const sourceVideoId =
          typeof r.source_video_id === "string" &&
          r.source_video_id !== "" &&
          videoIdSet.has(r.source_video_id)
            ? r.source_video_id
            : undefined;
        if (!sourceVideoId) return null;
        return {
          ...r,
          id: `ai-${Date.now()}-${idx}`,
          source_video_id: sourceVideoId,
        };
      })
      .filter(Boolean);

    if (recipes.length === 0) {
      await refundQuota(subject).catch(() => {});
      logAiRequest({ ...usageLog, outcome: "no_verified" });
      return reply(
        { error: "유튜브 검증된 레시피를 만들지 못했어요. 다시 시도해보세요." },
        { status: 500 },
      );
    }

    logAiRequest({ ...usageLog, outcome: "success" });
    return reply({ recipes, remaining: quota.remaining });
  } catch (e) {
    await refundQuota(subject).catch(() => {});
    console.error("ai-recipes error:", e instanceof Error ? e.message : e);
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
