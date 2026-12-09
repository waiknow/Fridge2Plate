"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Status = "pending" | "approved" | "rejected";

interface Row {
  user_id: string;
  email: string | null;
  display_name: string | null;
  provider: string | null;
  status: Status;
  requested_at: string;
  decided_at: string | null;
}

const TABS: { key: Status; label: string }[] = [
  { key: "pending", label: "승인 대기" },
  { key: "approved", label: "승인됨" },
  { key: "rejected", label: "거절됨" },
];

const PROVIDER: Record<string, string> = { google: "구글", kakao: "카카오" };

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("ko-KR", {
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

async function authHeader(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session ? { Authorization: `Bearer ${session.access_token}` } : {};
}

async function fetchUsers(): Promise<{ state: "forbidden" | "error" | "ready"; users?: Row[] }> {
  try {
    const res = await fetch("/api/admin/users", { headers: await authHeader() });
    if (res.status === 403) return { state: "forbidden" };
    if (!res.ok) return { state: "error" };
    const data = await res.json();
    return { state: "ready", users: data.users || [] };
  } catch {
    return { state: "error" };
  }
}

export default function AdminPage() {
  const [state, setState] = useState<"loading" | "forbidden" | "error" | "ready">("loading");
  const [rows, setRows] = useState<Row[]>([]);
  const [tab, setTab] = useState<Status>("pending");
  const [busyId, setBusyId] = useState<string | null>(null);

  const apply = useCallback((r: { state: "forbidden" | "error" | "ready"; users?: Row[] }) => {
    if (r.users) setRows(r.users);
    setState(r.state);
  }, []);

  const load = useCallback(() => fetchUsers().then(apply), [apply]);

  useEffect(() => {
    let ignore = false;
    fetchUsers().then((r) => {
      if (!ignore) apply(r);
    });
    return () => {
      ignore = true;
    };
  }, [apply]);

  async function decide(userId: string, status: Status) {
    setBusyId(userId);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeader()) },
        body: JSON.stringify({ userId, status }),
      });
      if (!res.ok) throw new Error();
      const { user } = await res.json();
      setRows((list) =>
        list.map((r) => (r.user_id === userId ? { ...r, status: user.status, decided_at: user.decided_at } : r)),
      );
    } catch {
      alert("처리하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusyId(null);
    }
  }

  const counts = TABS.reduce(
    (acc, t) => ({ ...acc, [t.key]: rows.filter((r) => r.status === t.key).length }),
    {} as Record<Status, number>,
  );
  const visible = rows.filter((r) => r.status === tab);

  return (
    <main className="flex-1 max-w-2xl mx-auto w-full px-5 pt-8 pb-12">
      <div className="flex items-center gap-3 mb-6">
        <Link href="/my" className="p-2 -ml-2 rounded-xl hover:bg-muted transition" aria-label="마이로 돌아가기">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </Link>
        <div>
          <h1 className="text-lg font-black tracking-tight">가입 승인 관리</h1>
          <p className="text-xs text-muted-foreground">승인한 사용자만 AI 레시피 등 전체 기능을 쓸 수 있어요</p>
        </div>
      </div>

      {state === "loading" && (
        <div className="space-y-3" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-16 rounded-2xl skeleton" />
          ))}
        </div>
      )}

      {state === "forbidden" && (
        <p className="text-center text-sm text-muted-foreground bg-muted rounded-2xl py-12">관리자만 볼 수 있는 화면이에요.</p>
      )}

      {state === "error" && (
        <p className="text-center text-sm text-muted-foreground bg-muted rounded-2xl py-12">
          목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.
        </p>
      )}

      {state === "ready" && (
        <>
          <div className="flex gap-2 mb-4" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={`px-4 py-2 rounded-full text-sm font-semibold transition ${
                  tab === t.key ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
                }`}
              >
                {t.label} {counts[t.key]}
              </button>
            ))}
            <button
              onClick={() => load()}
              className="ml-auto text-xs text-muted-foreground hover:text-foreground transition"
            >
              새로고침
            </button>
          </div>

          {visible.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground bg-muted rounded-2xl py-12">해당하는 사용자가 없어요.</p>
          ) : (
            <ul className="bg-white rounded-2xl border border-border divide-y divide-border overflow-hidden">
              {visible.map((r) => (
                <li key={r.user_id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">
                      {r.display_name || r.email?.split("@")[0] || "이름 없음"}
                      {r.provider && (
                        <span className="ml-2 text-[10px] font-medium text-muted-foreground">
                          {PROVIDER[r.provider] ?? r.provider}
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">{r.email || "이메일 없음"}</p>
                    <p className="text-[11px] text-muted-foreground">
                      신청 {formatDateTime(r.requested_at)}
                      {r.decided_at && ` · 처리 ${formatDateTime(r.decided_at)}`}
                    </p>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    {r.status !== "approved" && (
                      <button
                        onClick={() => decide(r.user_id, "approved")}
                        disabled={busyId === r.user_id}
                        className="px-3 py-1.5 rounded-full bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-40"
                      >
                        승인
                      </button>
                    )}
                    {r.status !== "rejected" && (
                      <button
                        onClick={() => decide(r.user_id, "rejected")}
                        disabled={busyId === r.user_id}
                        className="px-3 py-1.5 rounded-full bg-muted text-xs font-semibold disabled:opacity-40"
                      >
                        {r.status === "approved" ? "승인 취소" : "거절"}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </main>
  );
}
