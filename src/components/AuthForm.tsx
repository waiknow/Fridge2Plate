"use client";

import SocialLogin from "@/components/SocialLogin";

interface AuthFormProps {
  onGuestMode?: () => void;
  guestLimitReached?: boolean;
}

export default function AuthForm({
  onGuestMode,
  guestLimitReached,
}: AuthFormProps) {
  return (
    <div className="animate-fade-in flex-1 flex flex-col items-center justify-center px-6 py-20">
      <div className="w-full max-w-sm space-y-10">
        <div className="text-center">
          <h1 className="text-3xl font-black tracking-tight text-foreground">
            {"냉장고를 털어라"}
          </h1>
          <p className="text-muted-foreground text-sm mt-2">
            {"있는 재료로 찾는 한 끼 레시피"}
          </p>
        </div>

        {guestLimitReached && (
          <div className="animate-fade-in text-center bg-muted rounded-2xl px-5 py-4">
            <p className="text-foreground text-sm font-semibold">
              {"오늘 체험판 2회를 모두 사용했어요"}
            </p>
            <p className="text-muted-foreground text-xs mt-1">
              {"로그인하면 하루 10회까지 이용할 수 있어요"}
            </p>
          </div>
        )}

        <SocialLogin />

        {!guestLimitReached && onGuestMode && (
          <p className="text-center">
            <button
              onClick={onGuestMode}
              className="text-xs text-muted-foreground hover:text-foreground transition"
            >
              {"로그인 없이 체험판으로 둘러보기 (하루 2회)"}
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
