const MAX_DESCRIPTION_LENGTH = 3000;

export interface VideoWithTranscript {
  videoId: string;
  title: string;
  transcript: string;
}

export async function searchYoutubeWithTranscripts(
  query: string,
  apiKey: string,
  maxVideos = 5,
): Promise<VideoWithTranscript[]> {
  // 1단계: 검색
  const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
  searchUrl.searchParams.set("part", "snippet");
  searchUrl.searchParams.set("q", `${query} 레시피 만들기`);
  searchUrl.searchParams.set("type", "video");
  searchUrl.searchParams.set("videoEmbeddable", "true");
  searchUrl.searchParams.set("videoSyndicated", "true");
  searchUrl.searchParams.set("relevanceLanguage", "ko");
  searchUrl.searchParams.set("maxResults", String(maxVideos));
  searchUrl.searchParams.set("key", apiKey);

  const searchRes = await fetch(searchUrl.toString());
  if (!searchRes.ok) return [];

  const searchData = await searchRes.json();
  const videoIds = (searchData.items || [])
    .map((item: { id: { videoId?: string } }) => item.id?.videoId)
    .filter(Boolean) as string[];

  if (videoIds.length === 0) return [];

  // 2단계: 영상 상세 정보 (description 포함) — 1회 API 호출로 전부 가져옴
  const videosUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
  videosUrl.searchParams.set("part", "snippet");
  videosUrl.searchParams.set("id", videoIds.join(","));
  videosUrl.searchParams.set("key", apiKey);

  const videosRes = await fetch(videosUrl.toString());
  if (!videosRes.ok) return [];

  const videosData = await videosRes.json();

  return (videosData.items || [])
    .map(
      (item: {
        id: string;
        snippet: { title: string; description: string };
      }) => {
        const desc = item.snippet?.description || "";
        if (desc.length < 50) return null;
        return {
          videoId: item.id,
          title: item.snippet?.title || "",
          transcript: desc.slice(0, MAX_DESCRIPTION_LENGTH),
        };
      },
    )
    .filter((r: VideoWithTranscript | null): r is VideoWithTranscript => r !== null);
}
