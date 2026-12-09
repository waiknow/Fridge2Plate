"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { HistoryItem, clearHistory, fetchHistory } from "@/lib/history";
import { APP_VERSION, CONTACT_EMAIL } from "@/lib/site";

type Status = "loading" | "guest" | "ready";

const PROVIDER_LABEL: Record<string, { label: string; className: string }> = {
  google: { label: "구글", className: "bg-white text-foreground border border-border" },
  kakao: { label: "카카오", className: "bg-[#FEE500] text-[#3C1E1E]" },
};

const APPROVAL_LABEL: Record<string, string> = {
  approved: "승인됨",
  pending: "승인 대기",
  rejected: "승인 거절",
};

function displayName(user: User) {
  const m = user.user_metadata || {};
  return (m.full_name || m.name || m.nickname || m.preferred_username || user.email?.split("@")[0] || "사용자") as string;
}

function formatDate(iso?: string) {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });
}

function Chevron() {
  return (
    <svg className="w-4 h-4 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
    </svg>
  );
}

function MenuRow({ href, label, external }: { href: string; label: string; external?: boolean }) {
  const cls = "flex items-center justify-between px-4 py-3.5 text-sm hover:bg-muted/60 transition";
  if (external) {
    return (
      <a href={href} className={cls}>
        <span>{label}</span>
        <Chevron />
      </a>
    );
  }
  return (
    <Link href={href} className={cls}>
      <span>{label}</span>
      <Chevron />
    </Link>
  );
}

export default function MyPage() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [recent, setRecent] = useState<HistoryItem[]>([]);
  const [historyCount, setHistoryCount] = useState<number | null>(null);
  const [aiRemaining, setAiRemaining] = useState<{ remaining: number; limit: number } | null>(null);
  const [approval, setApproval] = useState<{ status: string; isAdmin: boolean } | null>(null);
  const [showMyData, setShowMyData] = useState(false);
  const [showWithdraw, setShowWithdraw] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) {
        setStatus("guest");
        return;
      }
      setUser(session.user);
      setStatus("ready");

      fetchHistory(3).then(setRecent).catch(() => {});

      supabase
        .from("recipe_history")
        .select("id", { count: "exact", head: true })
        .then(({ count }) => setHistoryCount(count ?? 0));

      fetch("/api/approval", { headers: { Authorization: `Bearer ${session.access_token}` } })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d) setApproval({ status: d.status, isAdmin: !!d.isAdmin });
        })
        .catch(() => {});

      fetch("/api/account", { headers: { Authorization: `Bearer ${session.access_token}` } })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d) setAiRemaining({ remaining: d.aiRemaining, limit: d.aiLimit });
        })
        .catch(() => {});
    });
  }, []);

  async function handleClearHistory() {
    if (!confirm("본 레시피 기록을 모두 지울까요? 지운 기록은 되돌릴 수 없어요.")) return;
    const prev = recent;
    setRecent([]);
    try {
      await clearHistory();
      setHistoryCount(0);
    } catch {
      setRecent(prev);
      alert("기록을 지우지 못했어요. 잠시 후 다시 시도해 주세요.");
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.replace("/");
  }

  if (status === "loading") {
    return (
      <main className="flex-1 max-w-lg mx-auto w-full px-5 pt-14 space-y-3" aria-hidden>
        <div className="h-24 rounded-2xl skeleton" />
        <div className="h-16 rounded-2xl skeleton" />
        <div className="h-40 rounded-2xl skeleton" />
      </main>
    );
  }

  if (status === "guest") {
    return (
      <main className="animate-fade-in flex-1 max-w-lg mx-auto w-full px-5 pt-14">
        <h1 className="text-xl font-black tracking-tight mb-6">마이</h1>
        <div className="text-center py-12 px-4 bg-muted rounded-2xl">
          <p className="font-semibold">로그인하면 본 레시피가 기록돼요</p>
          <p className="text-sm text-muted-foreground mt-1">
            기록 다시 보기, 하루 AI 레시피 10회를 이용할 수 있어요
          </p>
          <Link
            href="/?login=1"
            className="inline-block mt-5 px-6 py-2.5 bg-primary text-primary-foreground rounded-full text-sm font-bold hover:bg-primary/90 transition"
          >
            로그인하기
          </Link>
        </div>

        <h2 className="section-header">약관 및 정책</h2>
        <div className="bg-white rounded-2xl border border-border divide-y divide-border overflow-hidden">
          <MenuRow href="/privacy" label="개인정보처리방침" />
          <MenuRow href="/terms" label="이용약관" />
        </div>
        <p className="text-center text-xs text-muted-foreground mt-8">버전 {APP_VERSION}</p>
      </main>
    );
  }

  const u = user!;
  const provider = (u.app_metadata?.provider as string) || "";
  const providerInfo = PROVIDER_LABEL[provider];
  const name = displayName(u);

  return (
    <main className="animate-fade-in flex-1 max-w-lg mx-auto w-full px-5 pt-14">
      <h1 className="text-xl font-black tracking-tight mb-6">마이</h1>

      {/* ① 프로필 */}
      <section className="flex items-center gap-4 bg-white rounded-2xl border border-border p-4">
        <div className="w-14 h-14 rounded-full bg-accent text-primary flex items-center justify-center text-xl font-black shrink-0">
          {name.slice(0, 1)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="font-bold truncate">{name}</p>
            {providerInfo && (
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${providerInfo.className}`}>
                {providerInfo.label}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground truncate mt-0.5">{u.email || "이메일 정보 없음"}</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">{formatDate(u.created_at)} 가입</p>
        </div>
      </section>

      {/* ② 이용 현황 */}
      <section className="grid grid-cols-2 gap-3 mt-3">
        <div className="bg-muted rounded-2xl px-4 py-3">
          <p className="text-[11px] text-muted-foreground">오늘 남은 AI 레시피</p>
          <p className="text-lg font-black mt-0.5">
            {aiRemaining ? (
              <>
                {aiRemaining.remaining}
                <span className="text-xs font-medium text-muted-foreground"> / {aiRemaining.limit}회</span>
              </>
            ) : (
              "-"
            )}
          </p>
        </div>
        <div className="bg-muted rounded-2xl px-4 py-3">
          <p className="text-[11px] text-muted-foreground">지금까지 본 레시피</p>
          <p className="text-lg font-black mt-0.5">
            {historyCount ?? "-"}
            {historyCount !== null && <span className="text-xs font-medium text-muted-foreground">개</span>}
          </p>
        </div>
      </section>

      {/* ③ 내 기록 */}
      <h2 className="section-header flex items-center justify-between">
        <span>최근 본 레시피</span>
        <Link href="/history" className="text-[11px] font-semibold text-primary normal-case tracking-normal">
          전체 보기
        </Link>
      </h2>
      <div className="bg-white rounded-2xl border border-border overflow-hidden">
        {recent.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">아직 본 레시피가 없어요</p>
        ) : (
          <ul className="divide-y divide-border">
            {recent.map((item) => (
              <li key={item.id}>
                <Link href="/history" className="flex items-center justify-between px-4 py-3 hover:bg-muted/60 transition">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{item.name}</p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {item.source === "ai" ? "AI 레시피" : "식약처 레시피"} · {item.ingredients.slice(0, 4).join(", ")}
                    </p>
                  </div>
                  <Chevron />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {(historyCount ?? 0) > 0 && (
          <button
            onClick={handleClearHistory}
            className="w-full text-xs text-muted-foreground hover:text-match-low border-t border-border py-3 transition"
          >
            본 레시피 기록 전체 삭제
          </button>
        )}
      </div>

      {/* ④ 개인정보·약관 */}
      <h2 className="section-header">개인정보 및 약관</h2>
      <div className="bg-white rounded-2xl border border-border divide-y divide-border overflow-hidden">
        <button
          onClick={() => setShowMyData((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-3.5 text-sm hover:bg-muted/60 transition"
          aria-expanded={showMyData}
        >
          <span>내가 제공한 정보 보기</span>
          <span className={`transition-transform ${showMyData ? "rotate-90" : ""}`}>
            <Chevron />
          </span>
        </button>
        {showMyData && (
          <dl className="px-4 py-3 text-xs space-y-2 bg-muted/40">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground shrink-0">로그인 방식</dt>
              <dd>{providerInfo?.label || provider || "-"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground shrink-0">이메일</dt>
              <dd className="truncate">{u.email || "-"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground shrink-0">이름(닉네임)</dt>
              <dd className="truncate">{name}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground shrink-0">가입일</dt>
              <dd>{formatDate(u.created_at)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground shrink-0">가입 승인</dt>
              <dd>{APPROVAL_LABEL[approval?.status ?? ""] ?? "-"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground shrink-0">본 레시피 기록</dt>
              <dd>{historyCount ?? "-"}개 (레시피 이름, 입력한 재료, 본 시각)</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground shrink-0">AI 사용 횟수</dt>
              <dd>날짜별 사용 횟수만 저장</dd>
            </div>
            <p className="text-[11px] text-muted-foreground pt-1">
              보관 기간과 이용 목적은 개인정보처리방침에서 확인할 수 있어요. 탈퇴하면 위 정보는 모두 삭제돼요.
            </p>
          </dl>
        )}
        <MenuRow href="/privacy" label="개인정보처리방침" />
        <MenuRow href="/terms" label="이용약관" />
      </div>

      {approval?.isAdmin && (
        <>
          <h2 className="section-header">관리자</h2>
          <div className="bg-white rounded-2xl border border-border overflow-hidden">
            <MenuRow href="/admin" label="가입 승인 관리" />
          </div>
        </>
      )}

      {/* ⑤ 앱 정보 */}
      <h2 className="section-header">앱 정보</h2>
      <div className="bg-white rounded-2xl border border-border divide-y divide-border overflow-hidden">
        {CONTACT_EMAIL && <MenuRow href={`mailto:${CONTACT_EMAIL}`} label="문의하기" external />}
        <div className="flex items-center justify-between px-4 py-3.5 text-sm">
          <span>버전</span>
          <span className="text-muted-foreground text-xs">{APP_VERSION}</span>
        </div>
      </div>

      {/* ⑥ 계정 */}
      <button
        onClick={handleSignOut}
        className="w-full mt-6 py-3.5 bg-white border border-border rounded-2xl text-sm font-semibold hover:bg-muted/60 transition"
      >
        로그아웃
      </button>
      <p className="text-center mt-5 mb-4">
        <button
          onClick={() => setShowWithdraw(true)}
          className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground transition"
        >
          회원 탈퇴
        </button>
      </p>

      {showWithdraw && <WithdrawDialog onClose={() => setShowWithdraw(false)} />}
    </main>
  );
}

function WithdrawDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function withdraw() {
    setBusy(true);
    setError("");
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) throw new Error("no_session");

      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) throw new Error("delete_failed");

      // 계정이 이미 지워졌으므로 이 기기의 로그인 정보만 정리
      await supabase.auth.signOut({ scope: "local" });
      try {
        localStorage.removeItem("guestUsed");
        localStorage.removeItem("guestSearchCount");
        localStorage.removeItem("guestSearchDate");
      } catch {}
      alert("탈퇴가 완료됐어요. 그동안 이용해 주셔서 감사합니다.");
      router.replace("/");
    } catch {
      setError("탈퇴를 처리하지 못했어요. 잠시 후 다시 시도해 주세요.");
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="withdraw-title"
      onClick={busy ? undefined : onClose}
    >
      <div
        className="animate-fade-in w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-6 pb-8"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="withdraw-title" className="text-lg font-black">
          정말 탈퇴하시겠어요?
        </h2>
        <p className="text-sm text-muted-foreground mt-2">탈퇴하면 아래 정보가 바로 삭제되고, 되돌릴 수 없어요.</p>
        <ul className="mt-4 text-sm space-y-1.5 bg-muted rounded-2xl px-4 py-3">
          <li>· 계정 정보 (이메일, 이름, 로그인 연결)</li>
          <li>· 본 레시피 기록 전체</li>
          <li>· AI 레시피 사용 횟수 기록</li>
        </ul>
        <p className="text-[11px] text-muted-foreground mt-3">
          같은 구글·카카오 계정으로 다시 가입할 수 있지만, 이전 기록은 복구되지 않아요.
        </p>

        <label className="flex items-center gap-2 mt-5 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="w-4 h-4 accent-[var(--primary)]"
          />
          안내 내용을 확인했고, 탈퇴에 동의해요
        </label>

        {error && <p className="text-xs text-match-low mt-3">{error}</p>}

        <div className="grid grid-cols-2 gap-2 mt-5">
          <button
            onClick={onClose}
            disabled={busy}
            className="py-3 rounded-full bg-muted text-sm font-semibold disabled:opacity-50"
          >
            취소
          </button>
          <button
            onClick={withdraw}
            disabled={!agreed || busy}
            className="py-3 rounded-full bg-foreground text-background text-sm font-semibold disabled:opacity-30 transition"
          >
            {busy ? "처리 중..." : "탈퇴하기"}
          </button>
        </div>
      </div>
    </div>
  );
}
