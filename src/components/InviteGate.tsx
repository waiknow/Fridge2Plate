"use client";

import { useState } from "react";

interface InviteGateProps {
  onVerified: () => void;
}

export default function InviteGate({ onVerified }: InviteGateProps) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;

    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
      });
      const data = await res.json();

      if (data.valid) {
        try {
          localStorage.setItem("invite_verified", "true");
        } catch {}
        onVerified();
      } else {
        setError("초대코드가 맞지 않아요");
        setCode("");
      }
    } catch {
      setError("확인 중 오류가 발생했어요. 다시 시도해주세요.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-background flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-sm space-y-10 text-center">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-foreground">
            {"냉장고를 털어라"}
          </h1>
          <p className="text-muted-foreground text-sm mt-2">
            {"있는 재료로 찾는 한 끼 레시피"}
          </p>
        </div>

        <div className="bg-muted rounded-2xl px-6 py-8">
          <p className="text-muted-foreground text-sm mb-6">
            {"초대코드를 입력해주세요"}
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              type="text"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError("");
              }}
              placeholder={"초대코드 입력"}
              autoFocus
              className="w-full px-4 py-3.5 bg-background border border-border rounded-full text-foreground text-center text-lg tracking-widest placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition"
            />

            {error && (
              <p className="text-match-low text-sm animate-fade-in">{error}</p>
            )}

            <button
              type="submit"
              disabled={!code.trim() || loading}
              className="w-full py-3.5 bg-primary text-primary-foreground rounded-full font-bold hover:bg-primary/90 disabled:opacity-30 disabled:cursor-not-allowed transition active:scale-[0.98]"
            >
              {loading ? "확인 중..." : "입장하기"}
            </button>
          </form>
        </div>

        <p className="text-muted-foreground/50 text-xs">
          {"초대코드가 없으시면 운영자에게 문의해주세요"}
        </p>
      </div>
    </div>
  );
}
