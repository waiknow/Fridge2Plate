interface YoutubeEmbedProps {
  videoId: string;
  title: string;
}

const YOUTUBE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

export default function YoutubeEmbed({ videoId, title }: YoutubeEmbedProps) {
  if (!YOUTUBE_VIDEO_ID_RE.test(videoId)) return null;

  return (
    <div>
      <div className="w-full aspect-video rounded-xl overflow-hidden bg-black">
        <iframe
          src={`https://www.youtube.com/embed/${videoId}`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          className="w-full h-full"
        />
      </div>
      <a
        href={`https://www.youtube.com/watch?v=${videoId}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-block mt-2 text-xs text-muted-foreground underline"
      >
        영상이 재생되지 않으면 YouTube에서 보기
      </a>
    </div>
  );
}
