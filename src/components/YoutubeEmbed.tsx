"use client";

import { useState } from "react";

interface YoutubeEmbedProps {
  videoId: string;
  title: string;
  vertical?: boolean;
}

const YOUTUBE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

export default function YoutubeEmbed({ videoId, title, vertical }: YoutubeEmbedProps) {
  if (!YOUTUBE_VIDEO_ID_RE.test(videoId)) return null;

  const [isVertical, setIsVertical] = useState(vertical ?? false);

  return (
    <div>
      <div
        className="w-full rounded-xl overflow-hidden bg-black"
        style={{ aspectRatio: isVertical ? "9/16" : "16/9" }}
      >
        <iframe
          src={`https://www.youtube.com/embed/${videoId}`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          className="w-full h-full"
        />
      </div>
      <div className="flex items-center justify-between mt-2">
        <a
          href={`https://www.youtube.com/watch?v=${videoId}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-muted-foreground underline"
        >
          YouTube에서 보기
        </a>
        <button
          type="button"
          onClick={() => setIsVertical((v) => !v)}
          className="text-[10px] px-2 py-1 rounded-full bg-muted text-muted-foreground hover:text-foreground transition"
        >
          {isVertical ? "가로 전환" : "세로 전환"}
        </button>
      </div>
    </div>
  );
}
