import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: __dirname,
  // 응답에 "X-Powered-By: Next.js" 표시를 넣지 않음
  poweredByHeader: false,
  // 브라우저 보호 설정: 다른 사이트 안에 넣어 띄우기 금지, 파일 형식 추측 금지, 주소 전달 최소화
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "www.foodsafetykorea.go.kr",
      },
      {
        protocol: "http",
        hostname: "www.foodsafetykorea.go.kr",
      },
    ],
  },
};

export default nextConfig;
