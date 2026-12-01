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
 * | 기상청 방재기상관측(AWS) 매분자료 | 관제 홈 상단의 기온 · 풍향/풍속(lib/weather-now, scripts/toss-server.cjs /weather/now · worker/index.js /api/weather/now) | KMA_AUTH_KEY | 2026-12-01 활용신청 후 연결. 장생포 지점(898, 남구 매암동 — 산단에서 가장 가까운 AWS 지점, 약 3.3 km. 2026-12-01 지점정보 API stn_inf.php?inf=AWS 로 확인해 울산 152 에서 바꿈), 서버 · 워커가 10분 동안 같은 답을 쓴다(너무 자주 부르지 않게). 일출 · 일몰은 API 없이 계산(lib/sun-times) |
 * | 유스비 계좌실명조회 | 정산 계좌 예금주 확인(scripts/toss-server.cjs) | .env.local | 서버에서 호출 |
 */
export const EXTERNAL = {
  /** 카카오(다음) 우편번호 서비스 스크립트 — 안내: https://postcode.map.kakao.com/guide */
  kakaoPostcodeScript: 'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js',
  /** 토스페이먼츠 결제창 SDK */
  tossPaymentsScript: 'https://js.tosspayments.com/v2/standard',
} as const;
