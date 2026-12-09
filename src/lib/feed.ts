// 홈 탭 콘텐츠 피드 타입 (/api/feed)
export type FeedCategory = "recipe" | "news" | "product" | "health" | "youtube" | "blog";

export interface FeedItem {
  id: string;
  category: FeedCategory;
  title: string;
  url: string;
  source: string;
  publishedAt: string | null;
  thumbnail: string | null;
}
