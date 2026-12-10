// 방송 셰프·요리 방송의 공식 유튜브 채널 (구독자 수·채널 주소로 공식 채널인지 확인함, 2026-12-10)
// 음식 종류를 가리지 않도록 한식·중식·일식·양식 셰프를 고루 넣는다.
// 영상 목록은 하루 한 번 /api/cron/sync-chef-videos 가 chef_videos 표에 모아 둔다.
export type ChefChannel = {
  id: string;
  channel: string; // 화면에 보여 줄 채널 이름
  program: string; // 썸네일 위 배지
  cuisine: "한식" | "중식" | "일식" | "양식";
};

export const CHEF_CHANNELS: ChefChannel[] = [
  { id: "UCyn-K7rZLXjGl7VXGweIlcA", channel: "백종원 PAIK JONG WON", program: "백종원", cuisine: "한식" },
  { id: "UCf3956PKvZ5H0Ul6vABDo4A", channel: "MBN 알토란", program: "알토란", cuisine: "한식" },
  { id: "UC2dDb6up1sIc-5geTvNtgHA", channel: "EBS 최고의 요리비결", program: "최고의 요리비결", cuisine: "한식" },
  { id: "UCW6dahBN55HTDrzELng_vtg", channel: "KBS 편스토랑X", program: "편스토랑", cuisine: "한식" },
  { id: "UCaAka9CN4naD3FzHX6AvpqA", channel: "이연복의 복주머니", program: "이연복 셰프", cuisine: "중식" },
  { id: "UC4FsMmpGvsmXsxKNDVrJW4w", channel: "여가네 (여경래·박은영)", program: "여경래 셰프", cuisine: "중식" },
  { id: "UCWyjY6ykM58LO5ipzRgIzGA", channel: "정호영의 오늘도 요리", program: "정호영 셰프", cuisine: "일식" },
  { id: "UCboy0sUKJHqVpjp15-yR7Ew", channel: "레이먼킴의 인생고기", program: "레이먼킴 셰프", cuisine: "양식" },
];

// 채널의 "업로드한 영상" 목록 주소 (UC… → UU…)
export function uploadsPlaylistId(channelId: string) {
  return `UU${channelId.slice(2)}`;
}
