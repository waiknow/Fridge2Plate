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
    <div className="fixed inset-0 z-50 bg-gradient-to-b from-stone-900 to-stone-800 flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-8 text-center">
        <div>
          <p className="text-white/60 text-sm tracking-wide mb-2">
            있는 재료로 차리는 한 끼
          </p>
          <h1 className="text-3xl font-bold text-white">냉장고를 털어라</h1>
          <p className="text-white/40 text-xs mt-1">ClearFridge</p>
        </div>

        <div className="bg-white/10 backdrop-blur-sm rounded-2xl px-6 py-8 border border-white/10">
          <p className="text-white/80 text-sm mb-6">
            초대코드를 입력해주세요
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              type="text"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError("");
              }}
              placeholder="초대코드 입력"
              autoFocus
              className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white text-center text-lg tracking-widest placeholder:text-white/30 focus:outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/40 transition"
            />

            {error && (
              <p className="text-red-400 text-sm animate-fade-in">{error}</p>
            )}

            <button
              type="submit"
              disabled={!code.trim() || loading}
              className="w-full py-3 bg-primary text-primary-foreground rounded-xl font-bold hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              {loading ? "확인 중..." : "입장하기"}
            </button>
          </form>
        </div>

        <p className="text-white/30 text-xs">
          초대코드가 없으시면 운영자에게 문의해주세요
        </p>
      </div>
    </div>
  );
}
