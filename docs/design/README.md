# 설계 문서 — 냉장고를 털어라 (ClearFridge)

> 2026-10-22 기준 · `deploy/cloud-run` 브랜치 · 다이어그램은 Mermaid (GitHub·노션에서 그림으로 표시)

| # | 문서 | 내용 |
| --- | --- | --- |
| 01 | [사용 맥락 분석](01-usage-context.md) | 문제 정의, 사용자(로그인·체험판), 시나리오 4개, 사용 환경, 불편 요소와 대응 기능, 운영 제약 |
| 02 | [기성 AI 도구 프로토타입](02-ai-tool-prototype.md) | v0·Lovable·Figma Make 비교, 화면별 프롬프트 6개, 결과 기록 양식 |
| 03 | [시퀀스 다이어그램](03-sequence-diagrams.md) | 레시피 검색, AI 레시피 생성(사용량 제한), 레시피 상세, Google 로그인 |
| 04 | [아키텍처 다이어그램](04-architecture.md) | 시스템 구성도, 계층별 구성, 배포 구조, 보안 경계 |
| 05 | [데이터 모델](05-data-model.md) | ERD(테이블 9개), 테이블 요약·접근 권한, 주요 규칙, 데이터 흐름, 마이그레이션 |

관련 문서: [PRD](../../PRD.md) (초기 기획) · [배포 기록](../deploy-cloud-run.md)
