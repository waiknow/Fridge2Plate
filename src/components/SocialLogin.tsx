"use client";

import { useEffect, useState } from "react";
import type { Provider } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type SocialProvider = {
  id: Provider;
  label: string;
  mark: string;
  className: string;
};

const PROVIDERS: SocialProvider[] = [
  {
    id: "google",
    label: "Google",
    mark: "G",
    className: "bg-white text-[#1f1f1f]",
  },
  {
    id: "kakao",
    label: "카카오",
    mark: "K",
    className: "bg-[#FEE500] text-[#3C1E1E]",
  },
];

export default function SocialLogin() {
  const [enabled, setEnabled] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! },
    })
      .then((res) => res.json())
      .then((settings) => setEnabled(settings.external || {}))
      .catch(() => {});
  }, []);

  // Supabase에서 켜지 않은 공급자는 OAuth 오류 화면 대신 안내 문구만 표시
  function isEnabled(p: SocialProvider) {
    return enabled[p.id] === true;
  }

  async function signIn(p: SocialProvider) {
    setMessage("");
    if (!isEnabled(p)) {
      setMessage(`${p.label} 로그인은 준비 중이에요. 다른 방법으로 로그인해주세요.`);
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: p.id,
      options: { redirectTo: window.location.origin },
    });
    if (error) setMessage(`${p.label} 로그인 중 문제가 생겼어요. 다시 시도해주세요.`);
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 text-xs text-white/60">
        <span className="h-px flex-1 bg-white/25" />
        간편 로그인
        <span className="h-px flex-1 bg-white/25" />
      </div>

      <div className="grid grid-cols-2 gap-2">
        {PROVIDERS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => signIn(p)}
            aria-label={`${p.label}로 로그인`}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold shadow-md shadow-black/15 hover:brightness-95 transition ${p.className}`}
          >
            <span className="w-5 text-center font-black">{p.mark}</span>
            {p.label}
          </button>
        ))}
      </div>

      {message && (
        <p
          role="status"
          className="text-xs text-center text-white bg-black/30 rounded-lg px-3 py-2"
        >
          {message}
        </p>
      )}
    </div>
  );
}
