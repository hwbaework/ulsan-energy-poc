# src/data — 데모 데이터

화면에 보이는 데모 데이터(시드)를 한 폴더에 모은다. **값을 고칠 때는 여기서 고친다.**
화면 · 스토어 · 목업은 이 폴더에서 값을 가져다 쓰기만 한다.

## 파일

| 파일 | 무엇 | 가져다 쓰는 화면 |
|---|---|---|
| `companies.ts` | 기업 6곳 — 기업명 · 주소 · 좌표 · 발전소 번호 · 계약 유형 · 설비 용량 | 거의 모든 화면(기준표) |
| `members.ts` | 기업 관리 · 회원 관리 목록 — 사업자등록번호 · 대표자 · 연락처 · 회원 | 관리 › 기업 관리 · 회원 관리, 청구서 공급자 |
| `sensors.ts` | DX 센서 목록(센서 1개 = 인버터 1대) | 통합관제 발전소 상세, 예지보전, 안전 |
| `energy-settings.ts` | 에너지 설정 기본값 — 배출계수 · 요금 · PPA 운전 규칙 · 단가 | 관리 › 에너지 설정, 대시보드, 무료진단, 온실가스 |
| `data-market.ts` | E-데이터마켓 — 판매 단위 · 판매 동의 · 거래 | E-데이터마켓 |
| `cards.ts` | 결제 카드 | 관리 › 기업 정보 › 결제 수단 |
| `accounts.ts` | 정산 계좌 | 관리 › 기업 정보 › 정산 계좌 |
| `test-accounts.ts` | 테스트 계정 일곱 개 — 무엇을 보는 계정인지 · 기업 · 계정 유형 · 이메일 | 로그인(Alt + 1) |
| `documents.ts` | 문서 목록 — 화면이 보여 주는 예시 문서(실제 문서 / 제작 샘플)의 한글 이름 · 위치 · 출처 · 쓰는 화면, 코드가 만드는 문서 | 카본 마켓, 문서 관리, 교육, 기업 정보 |

## 규칙

- **같은 값을 두 번 적지 않는다.** 기업명 · 주소 · 용량은 `companies.ts` 에만 있고, 다른 파일은 `demoCompany(5).name` · `KW.YONGIN` 처럼 가져다 쓴다.
- **계산해서 나오는 값은 적지 않는다.** 발전량은 `src/lib/generation.ts`(통합관제 발전량) 한 식에서 나온다 — 청구서 사용량, 데이터 마켓 발전 정보, 온실가스 감축량이 모두 그 값이다.
- 형식은 TypeScript 표(배열 · 객체). 값 옆에 한 줄 메모를 달 수 있고, 없는 기업 번호나 틀린 칸 이름은 타입 검사(`tsc`)에서 걸린다.
- 브라우저에 저장되는 스토어의 시드를 고치면 그 스토어의 `SEED_VERSION` 을 올린다(예전 값이 남아 있는 브라우저가 다시 시작하게).

## 아직 여기로 옮기지 않은 것

| 무엇 | 지금 있는 곳 |
|---|---|
| 전력거래 계약 · 신청 · 변경 · 해지 시드 | `src/stores/useTradingPocStore.ts` |
| 로그인 테스트 계정 | `src/stores/useAuthStore.ts` |
| 이상 감지 · 알림 샘플 | `src/mocks/poc/fixtures.ts` |
| 전기안전지수 · 센서 값 | `src/mocks/poc/dxFixtures.ts` |
| 공휴일 | `src/lib/op-calendar.ts` |
| 한전 요금표 · 무료진단 기본값 | `src/lib/solar-sim.ts` |
| 배출계수 | `src/lib/constants/emission-factor.ts`, `src/lib/ghg-factors.ts` |
| KRX 시세 | `src/lib/krx-quotes.ts` |
| 컨설팅 · 교육 | `src/mocks/poc/consultingFixtures.ts`, `src/lib/mock-education.ts` |
