/**
 * 외부 서비스 — 화면이 불러 쓰는 바깥 주소를 한 곳에 모은다. **주소가 바뀌거나 종료 안내가 오면 이 파일만 고친다.**
 * 화면 · 부품에 주소를 직접 적지 않는다.
 *
 * | 서비스 | 쓰는 곳 | 키 | 비고 |
 * |---|---|---|---|
 * | 카카오 우편번호 | 기업 주소 검색(components/ui/AddressInput) | 없음(무료) | 2026-11-30 t1.daumcdn.net 종료 → t1.kakaocdn.net |
 * | 토스페이먼츠 결제창 | 결제 카드 등록(lib/toss-billing) | .env.local | 서버 쪽 호출은 scripts/toss-server.cjs |
 * | Mapbox 지도 타일 | 통합관제 지도(components/ui/MapboxMapView) | NEXT_PUBLIC_MAPBOX_TOKEN | 토큰이 없으면 Leaflet 로 대신 |
 * | 기상청 특보 | 재난 경보(scripts/toss-server.cjs · worker/index.js) | KMA_AUTH_KEY | 서버 · 워커에서 호출(주소는 그 두 파일에) |
 * | 유스비 계좌실명조회 | 정산 계좌 예금주 확인(scripts/toss-server.cjs) | .env.local | 서버에서 호출 |
 */
export const EXTERNAL = {
  /** 카카오(다음) 우편번호 서비스 스크립트 — 안내: https://postcode.map.kakao.com/guide */
  kakaoPostcodeScript: 'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js',
  /** 토스페이먼츠 결제창 SDK */
  tossPaymentsScript: 'https://js.tosspayments.com/v2/standard',
} as const;
