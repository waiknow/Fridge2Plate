"use client";

import SocialLogin from "@/components/SocialLogin";

interface AuthFormProps {
  onGuestMode?: () => void;
  guestLimitReached?: boolean;
}

// 로그인은 구글·카카오 간편 로그인만 사용 (이메일 로그인·회원가입 제거)
export default function AuthForm({
  onGuestMode,
  guestLimitReached,
}: AuthFormProps) {
  return (
    <div className="animate-fade-in fixed inset-0 z-10 flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-10">
        <div className="text-center">
          <p className="text-white/85 text-sm md:text-base font-medium tracking-wide mb-2 drop-shadow-sm">
            있는 재료로 차리는 한 끼
          </p>
          <h1 className="text-3xl md:text-4xl font-bold text-white drop-shadow-lg">
            냉장고를 털어라
          </h1>
          <p className="text-white/70 text-sm mt-1 drop-shadow-sm">
            ClearFridge
          </p>
        </div>

        {guestLimitReached && (
          <div className="animate-fade-in text-center bg-white/15 backdrop-blur-sm rounded-xl px-4 py-3 border border-white/20">
            <p className="text-white text-sm font-medium">
              오늘 체험판 2회를 모두 사용했어요
            </p>
            <p className="text-white/70 text-xs mt-1">
              로그인하면 하루 10회까지 이용할 수 있어요
            </p>
          </div>
        )}

        <SocialLogin />

        {!guestLimitReached && onGuestMode && (
          <p className="text-center">
            <button
              onClick={onGuestMode}
              className="text-xs text-white/60 hover:text-white underline underline-offset-4 transition"
            >
              로그인 없이 체험판으로 둘러보기 (하루 2회)
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
