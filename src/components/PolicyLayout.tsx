import Link from "next/link";

export default function PolicyLayout({
  title,
  effectiveDate,
  children,
}: {
  title: string;
  effectiveDate: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex-1 max-w-2xl mx-auto w-full px-5 pt-8 pb-12">
      <div className="flex items-center gap-3 mb-6">
        <Link href="/my" className="p-2 -ml-2 rounded-xl hover:bg-muted transition" aria-label="마이로 돌아가기">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </Link>
        <div>
          <h1 className="text-lg font-black tracking-tight">{title}</h1>
          <p className="text-xs text-muted-foreground">시행일 {effectiveDate}</p>
        </div>
      </div>
      <div className="text-sm leading-relaxed space-y-6 [&_h2]:font-bold [&_h2]:text-base [&_h2]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_table]:w-full [&_table]:text-xs [&_th]:text-left [&_th]:bg-muted [&_th]:p-2 [&_td]:p-2 [&_td]:align-top [&_tr]:border-b [&_tr]:border-border">
        {children}
      </div>
    </main>
  );
}
