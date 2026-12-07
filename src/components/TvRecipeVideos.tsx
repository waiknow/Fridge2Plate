"use client";

import { useEffect, useState } from "react";
import YoutubeEmbed from "@/components/YoutubeEmbed";
import type { TvVideo } from "@/lib/types";

function formatViews(n: number) {
  if (n >= 10000) return `${Math.round(n / 10000).toLocaleString()}만회`;
  return `${n.toLocaleString()}회`;
}

export default function TvRecipeVideos({ ingredients }: { ingredients: string[] }) {
  const [videos, setVideos] = useState<TvVideo[] | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const param = ingredients.join(",");

  useEffect(() => {
    if (!param) return;
    const ac = new AbortController();
    fetch(`/api/tv-recipes?ingredients=${encodeURIComponent(param)}`, { signal: ac.signal })
      .then((res) => (res.ok ? res.json() : { videos: [] }))
      .then((data) => { if (!ac.signal.aborted) setVideos(data.videos || []); })
      .catch(() => { if (!ac.signal.aborted) setVideos([]); });
    return () => ac.abort();
  }, [param]);

  return (
    <section aria-label="방송 셰프 레시피 영상" className="mt-10">
      <div className="mb-4">
        <h2 className="text-lg font-bold flex items-center gap-2">
          📺 방송 셰프 레시피 영상
          {videos && videos.length > 0 && (
            <span className="text-xs px-2 py-0.5 bg-tag-bg text-tag-text rounded-full">
              {videos.length}
            </span>
          )}
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          흑백요리사·냉장고를 부탁해 공식 유튜브 채널 영상 중 재료가 들어간 영상 · 조회수 높은 순
        </p>
      </div>

      {videos === null ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-hidden>
          {[0, 1].map((i) => (
            <div key={i} className="aspect-video rounded-2xl skeleton" />
          ))}
        </div>
      ) : videos.length === 0 ? (
        <div className="text-center py-6 px-4 bg-muted rounded-2xl">
          <p className="text-sm text-muted-foreground">
            이 재료로 나온 방송 영상을 찾지 못했어요
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {videos.map((v) => (
            <div
              key={v.videoId}
              className="bg-card rounded-2xl border border-border overflow-hidden"
            >
              {playing === v.videoId ? (
                <YoutubeEmbed videoId={v.videoId} title={v.title} />
              ) : (
                <button
                  onClick={() => setPlaying(v.videoId)}
                  className="relative block w-full aspect-video bg-black group"
                  aria-label={`${v.title} 재생`}
                >
                  <img
                    src={`https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`}
                    alt=""
                    className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition"
                  />
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="w-14 h-14 rounded-full bg-black/60 text-white text-2xl flex items-center justify-center group-hover:bg-primary transition">
                      ▶
                    </span>
                  </span>
                  <span className="absolute top-2 left-2 text-[11px] px-2 py-0.5 rounded-full bg-black/70 text-white font-medium">
                    {v.program}
                  </span>
                </button>
              )}
              <div className="p-3">
                <p className="text-sm font-medium line-clamp-2">{v.title}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {v.channel} · 조회수 {formatViews(v.views)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
