import { createHash } from "crypto";

// Claude Haiku 5.5 단가 (달러 / 100만 토큰, 입력 10만 토큰 이하 기준 · 2026-12 확인)
const INPUT_PRICE = 0.1;
const OUTPUT_PRICE = 0.5;

export type AiOutcome =
  | "success"
  | "invalid_input"
  | "limit_user"
  | "limit_ip"
  | "limit_global"
  | "quota_error"
  | "auth_error"
  | "refusal"
  | "empty_response"
  | "no_youtube"
  | "no_verified"
  | "error";

type AiLogFields = {
  outcome: AiOutcome;
  startedAt: number;
  subjectKey?: string;
  isGuest?: boolean;
  ingredientCount?: number;
  remaining?: number;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  errorName?: string;
};

// Cloud Run은 stdout의 JSON 한 줄을 구조화 로그(jsonPayload)로 저장한다.
// 재료 이름·IP·사용자 ID 원문은 남기지 않는다.
export function logAiRequest(f: AiLogFields) {
  const cost =
    f.inputTokens !== undefined && f.outputTokens !== undefined
      ? (f.inputTokens * INPUT_PRICE + f.outputTokens * OUTPUT_PRICE) / 1e6
      : undefined;

  console.log(
    JSON.stringify({
      severity: f.outcome === "error" || f.outcome === "quota_error" ? "ERROR" : "INFO",
      message: `ai_recipe ${f.outcome}`,
      event: "ai_recipe",
      outcome: f.outcome,
      user_type: f.isGuest === undefined ? undefined : f.isGuest ? "guest" : "user",
      user_hash: f.subjectKey
        ? createHash("sha256").update(f.subjectKey).digest("hex").slice(0, 10)
        : undefined,
      ingredient_count: f.ingredientCount,
      remaining: f.remaining,
      model: f.model,
      input_tokens: f.inputTokens,
      output_tokens: f.outputTokens,
      cost_usd: cost !== undefined ? Number(cost.toFixed(5)) : undefined,
      duration_ms: Date.now() - f.startedAt,
      error_name: f.errorName,
    }),
  );
}
