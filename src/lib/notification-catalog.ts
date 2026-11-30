/**
 * 알림 항목표 — "어떤 사건을 누구에게 알리는가". 알림 설정(관리 › 알림 설정)과 종 알림 목업이 같은 표를 쓴다.
 *
 * 이름은 두 가지 — name 은 화면에 보이는 짧은 이름("RTU 전원 꺼짐"), label 은 위치 그대로(메뉴 › 구역 › 항목).
 * 화면은 name 을 보여 주고 label · 발생 조건은 툴팁으로, 설계서 · 개발 문서는 label 을 쓴다(2026-11-11 사용자).
 * 근거: 개발팀 "울산에너지 알림 기획 확인·수정 요청"(2026-11-06)과 답변(2026-11-09, 000. 개발팀 소통 폴더)
 *  - DT 팝업을 빼고 알림은 플랫폼 종 하나로 모은다. DT 는 플랫폼 배경이다.
 *  - 알림은 종(웹 알림)과 이메일 두 가지뿐. 팝업 · 토스트 같은 다른 표시는 없다(2026-11-09 사용자).
 *  - 알림 설정은 계정마다(관리자 · 발전사업자 · 전기사용자 모두 설정 › 시스템 › 알림 설정). 관리자만 받는 항목(adminOnly)은 기업 계정에, 기업만 받는 항목(companyOnly)은 관리자 계정에 안 보인다.
 *  - 클릭 이동: 이상감지 목록 항목은 이상감지 관리, 전기안전지수는 안전. DT 는 플랫폼 배경(energy-v4)이라 위치로 쓰지 않는다
 *  - 해소 알림: 표의 '해소' 칸대로. 문구는 '복구 완료'가 아니라 '해소', 태풍만 기상청 용어대로 '해제'
 *  - 같은 대상 · 같은 알림은 해소 전까지 한 번만, 등급이 오를 때(주의 → 경고 → 위험)만 새로
 *  - 발전소 기준 = 관리자, 소유 기업의 발전사업자, 계약 기업의 전기사용자(활성 계정만)
 *  - 받는 사람의 '관리자' = 메뉴 권한 기준(2026-11-16 사용자 결정): 관리자 소속 활성 회원 중 그 알림의 이동 화면(go)에 메뉴 권한이 있는 회원.
 *    관리자 한 사람이 아니라 그 화면을 맡은 직원도 받는다. 메뉴 권한이 없으면 눌러도 갈 화면이 없으므로 받지 않는다(역할 · 권한에서 정한다)
 *  - 전력거래(RE100) 알림은 RE100 설계서에서 따로 확정한다 — 아래 RE100 항목은 지금 화면 흐름에서 뽑은 초안(자가소비 · PPA 따로, 단계마다 하나)
 *  - 데이터 근거 없는 알림은 만들지 않는다(2026-11-09 사용자). 근거: 아이티공간 「울산에자자_예지보전_데이터_연계_정리_v1.1」(전류 · 전압 · 누설 · 고조파 · 온도 · 역률 · 아크 · 통신 품질, 등급 위험/경고/주의/관찰/정상),
 *    LASEE 통신 상태(NORMAL / COMM_ERROR), 기상청 기상특보, 전력거래 · 데이터 마켓 · 회원 스토어의 실제 상태값
 *  - 실제로 들어오는 데이터가 있는 알림만 둔다 — 화재 · 연기 센서가 없어 '화재 징후'는 뺐다(2026-11-23 사용자: 진짜 있는 걸 해야지). 아크 지수도 제공 전(null)이라 알림 · 문구에 쓰지 않는다. 지진은 사업계획서에 없음(0건).
 *  - 기상특보는 두 가지 — 태풍 · 호우(2026-11-23 사용자 최종: 강풍 · 대설 뺌. 호우는 DT 시뮬레이션 침수와 이어진다. 2026-11-11 에는 네 가지였다). 코드: 태풍 warnVar 7, 강풍 1, 호우 2, 대설 8. 경보(warnStress 1) 이상, cancel 0 인 행만.
 *    사양 확인(2026-11-23, 공공데이터포털 기상청_기상특보 조회서비스 WthrWrnInfoService 특보코드조회 getPwnCd, https://www.data.go.kr/data/15000415/openapi.do):
 *    warnVar 1 강풍 · 2 호우 · 7 태풍 · 8 대설, warnStress 0 주의보 · 1 경보, command 1 발표 · 2 해제 · 3 연장 · 6 정정 · 7 변경발표 · 8 변경해제, cancel 0 정상 · 1 취소.
 *    울산 특보구역 = 울산동부(북구 · 중구 · 남구 · 동구) / 울산서부(울주군) — 기상청 특보구역 안내. 구역코드는 wrn_reg.php 로 확인: 울산동부 L1082800 · 울산서부 L1082900.
 *    지금 발효 중인 특보를 구역별로 바로 주는 것은 기상청 API허브 wrn_now_data.php. 인증키가 쿼리에 들어가 정적 웹에서 직접 부르면 키가 드러난다 — 워커(서버)를 거쳐야 한다.
 *    연동함(2026-11-23) — src/lib/weather-warning.ts 가 로컬 서버(/weather/warnings) · 배포 워커(/api/weather/warnings)로 받아 울산동부(L1082800) · 울산서부(L1082900)의 경보만 알림으로 만든다.
 *    실제 응답 값: WRN 강풍 · 호우 · 태풍 · 대설, LVL 예비 · 주의 · 경보. 키(KMA_AUTH_KEY)가 없거나 서버가 꺼져 있으면 0건 — 특보 샘플은 만들지 않는다(fixtures NOT_LIVE_KEYS).
 *    침수 · 홍수는 특보 종류가 아니다 — 침수는 호우경보의 결과, 홍수는 환경부 홍수통제소 별도 경보. 한파 · 건조 · 폭풍해일 · 풍랑 · 황사 · 폭염은 공단 지붕 설비에 직접 영향이 적어 뺀다.
 *  - 알림 없는 것: 출력 저하(자연히 생길 수 있음), 일사량 대비 발전량 편차(일사량 데이터 · 기준 없음), RTU 통신 지연(어느 스펙에도 없음), 문서 관리 자료 등록(올리기 동작 없음), 자동결제 실패(결과 데이터 없음),
 *    API 허브 이용 취소(거래 현황 이용 취소와 같은 일), 보고서(들어가면 보인다), 컨설팅, 카드 등록 · API 토큰 재발급(본인이 한 일), 카본 마켓(문서만)
 */

export type NotifDomain = '통합관제' | 'RE100' | 'E-데이터마켓' | '관리';

export interface NotifEvent {
  key: string;
  /** 화면에 보이는 이름 — 짧게(2026-11-11 사용자: "RTU 전원 꺼짐 이렇게만, 설명은 툴팁으로") */
  name: string;
  /** 위치 그대로 — 메뉴 › 구역 › 항목. 화면에서는 툴팁 · 설계서 · 개발 문서에 쓴다 */
  label: string;
  domain: NotifDomain;
  /** 발생 조건 */
  condition: string;
  /** 받는 사람 */
  receivers: string;
  /** 클릭 시 이동 */
  go: string;
  /** 해소 알림 — 보냄 / 해당 없음. 통합관제는 재난 경보만 빼고 보낸다(재난 경보는 발효를 알려 주는 것까지 — 해제 알림 없음) — 웹 알림만(이메일 없음), 설정 줄은 따로 없고 발생 알림을 켜 두면 같이 온다(2026-11-23 사용자) */
  resolve: string;
  /** 이메일 기본 켬 */
  emailDefault?: boolean;
  /** 관리자만 받는 알림 — 기업 계정의 알림 설정에는 안 보인다 */
  adminOnly?: boolean;
  /** 기업만 받는 알림 — 관리자는 보내는 쪽이라 받지 않아 관리자 알림 설정에 안 보인다(2026-11-20 사용자) */
  companyOnly?: boolean;
  /** 웹 알림만 — 이메일을 보내지 않는다. 알림 설정에 이메일 스위치가 없다(재난 경보: 알려 주는 것까지, 2026-11-23 사용자) */
  webOnly?: boolean;
}

// 자가소비 · PPA 모두 지붕에 설비가 있는 기업이 그 전기를 쓴다 — 발전사업자 / 전기사용자로 나누지 않고 '그 발전소 기업' 하나(2026-11-23 사용자)
const PLANT = '관리자(메뉴 권한 있는 회원), 그 발전소 기업';

export const NOTIFICATION_CATALOG: NotifEvent[] = [
  // ── 통합관제 — 이상감지 관리 › 이상 감지 목록에 들어오는 종류 그대로(출력 저하는 자연히 생길 수 있어 알림 아님, 2026-11-09 사용자).
  //    RTU 전원 꺼짐 · 태풍경보(DT EV01 · EV04)도 DT 가 플랫폼 배경이 된 뒤로는 이 목록으로 들어온다 ──
  { key: 'RTU_POWER_OFF', name: 'RTU 전원 꺼짐', label: '이상감지 관리 › 이상 감지 목록 › RTU 전원 꺼짐', domain: '통합관제', condition: 'S-Energy API-001 rtuPowerState 1(Off) — 시간 기준 없이 꺼짐 값으로 옴(2026-11-23 사용자)', receivers: PLANT, go: '이상감지 관리', resolve: '보냄', emailDefault: true },
  { key: 'ANOMALY_RTU_COMM', name: 'RTU 통신 끊김', label: '이상감지 관리 › 이상 감지 목록 › RTU 통신 끊김', domain: '통합관제', condition: 'S-Energy API-001 rtuConnectionState 1(통신오류) — 끊김 값으로 옴, 20분 같은 시간 기준 없음(2026-11-23 사용자)', receivers: PLANT, go: '이상감지 관리', resolve: '보냄' },
  { key: 'ANOMALY_INVERTER_COMM', name: '인버터 통신 끊김', label: '이상감지 관리 › 이상 감지 목록 › 인버터 통신 끊김', domain: '통합관제', condition: 'S-Energy API-001 inverters[].connectionState 1(통신오류) — 끊김 값으로 옴, 시간 기준 없음', receivers: PLANT, go: '이상감지 관리', resolve: '보냄' },
  { key: 'TYPHOON_WARNING', name: '태풍경보', label: '통합관제 › 재난 경보 › 태풍경보', domain: '통합관제', condition: '울산동부, 울산서부에 태풍경보 이상 발효', receivers: '발전소를 볼 수 있는 활성 회원 전체', go: '관제 홈(지도), 기업 계정은 발전소 상세', resolve: '해당 없음', webOnly: true },
  // 호우경보 — 침수. DT 시뮬레이션의 재난 시나리오(화재 · 지진 · 침수) 가운데 침수와 이어지는 알림(2026-11-23 사용자). 강풍경보는 뺐다 — 태풍 · 호우 둘만
  { key: 'HEAVY_RAIN_WARNING', name: '호우경보', label: '통합관제 › 재난 경보 › 호우경보', domain: '통합관제', condition: '울산동부, 울산서부에 호우경보 발효 — 침수 · 누전', receivers: '발전소를 볼 수 있는 활성 회원 전체', go: '관제 홈(지도), 기업 계정은 발전소 상세', resolve: '해당 없음', webOnly: true },
  // 강풍경보 · 대설경보는 알림 없음(2026-11-23 사용자) — 강풍경보 수준 바람에 모듈이 날아갈지 의문, 울산은 대설경보가 드물다. 기상청 응답에는 계속 들어온다
  { key: 'SAFETY_DANGER', name: '전기안전지수 위험', label: '안전 › 발전소별 안전 현황 › 전기안전지수 › 위험', domain: '통합관제', condition: 'ITS 전기안전지수 등급이 위험이거나 위험으로 상향', receivers: PLANT, go: '이상감지 관리', resolve: '보냄', emailDefault: true },
  { key: 'SAFETY_WARNING', name: '전기안전지수 경고', label: '안전 › 발전소별 안전 현황 › 전기안전지수 › 경고', domain: '통합관제', condition: 'ITS 전기안전지수 등급이 경고', receivers: PLANT, go: '이상감지 관리', resolve: '보냄' },
  // 주의는 알림 없음 — 위험 · 경고만(2026-11-23 사용자). 등급은 ITS 가 주는 riskLevel 그대로
  // 예지보전 — DX 센서 값이 들어오다가 끊기면 전기안전지수 등급도 멈춰 안전 알림이 조용히 죽는다. 화면의 '수신 끊김' 판정(연계 대상 센서인데 값 없음, 연계 문서 8-4) 그대로(2026-11-23 사용자)
  { key: 'PREDICTIVE_SENSOR_STOP', name: '센서 수신 끊김', label: '예지보전 › 발전소별 예지보전 현황 › 수신 끊김', domain: '통합관제', condition: '연계 대상 DX 센서의 receivedAt 이 5분 이상 멈춤, 또는 응답에서 빠짐(연계 문서 8-4)', receivers: PLANT, go: '이상감지 관리', resolve: '보냄' },
  // ── RE100(전력거래) — 자가소비 · PPA 따로, 거래 4단계(신청 접수 → 미팅 조건 확정 → 전자서명 → 승인)마다 하나, 변경 · 해지도 단계마다 하나.
  //    승인은 끝났다는 알림이라 양측에 간다. RE100 설계서에서 확정 전 초안 ──
  { key: 'TRADING_SELF_RECEIVED', name: '자가소비 신청', label: '거래 신청 › 자가소비 › 신청', domain: 'RE100', condition: '기업이 자가소비 거래를 신청함', receivers: '관리자(메뉴 권한 있는 회원)', go: '거래 이력', resolve: '해당 없음', emailDefault: true, adminOnly: true },
  { key: 'TRADING_SELF_TERMS', name: '자가소비 조건 확정', label: '거래 신청 › 자가소비 › 미팅 › 조건 확정', domain: 'RE100', condition: '관리자가 미팅 조건을 확정함, 신청한 쪽이 조건 동의할 차례', receivers: '신청한 기업', go: '거래 이력', resolve: '해당 없음', emailDefault: true },
  { key: 'TRADING_SELF_UNCONFIRMED', name: '자가소비 조건 변경', label: '거래 신청 › 자가소비 › 미팅 › 조건 변경', domain: 'RE100', condition: '관리자나 신청한 쪽이 조건 변경을 눌러 조건을 고쳐 다시 확정함 — 상대가 바뀐 칸(기존 → 새 값)을 보고 동의 / 조건 변경 / 반려', receivers: '조건을 바꾼 쪽의 상대(기업 또는 관리자(메뉴 권한 있는 회원))', go: '거래 이력', resolve: '해당 없음', emailDefault: true },
  { key: 'TRADING_SELF_SIGN', name: '자가소비 서명 요청', label: '거래 신청 › 자가소비 › 전자서명 › 서명 요청', domain: 'RE100', condition: '조건 동의 뒤 서명할 차례가 됨', receivers: '서명할 쪽', go: '거래 승인', resolve: '해당 없음', emailDefault: true },
  { key: 'TRADING_SELF_APPROVED', name: '자가소비 승인', label: '거래 신청 › 자가소비 › 승인', domain: 'RE100', condition: '양측 전자서명 뒤 관리자가 승인함', receivers: '양측(관리자, 기업)', go: '거래 승인', resolve: '해당 없음', emailDefault: true },
  { key: 'TRADING_SELF_REJECTED', name: '자가소비 반려', label: '거래 신청 › 자가소비 › 반려', domain: 'RE100', condition: '관리자가 신청을 반려하거나, 신청한 쪽이 확정된 조건을 반려함', receivers: '반려한 쪽의 상대(기업 또는 관리자(메뉴 권한 있는 회원))', go: '거래 이력', resolve: '해당 없음', emailDefault: true },
  { key: 'TRADING_PPA_RECEIVED', name: 'PPA 신청', label: '거래 신청 › PPA › 신청', domain: 'RE100', condition: '기업이 PPA 거래를 신청함', receivers: '관리자(메뉴 권한 있는 회원)', go: '거래 이력', resolve: '해당 없음', emailDefault: true, adminOnly: true },
  { key: 'TRADING_PPA_TERMS', name: 'PPA 조건 확정', label: '거래 신청 › PPA › 미팅 › 조건 확정', domain: 'RE100', condition: '관리자가 미팅 조건(PPA 단가 포함)을 확정함, 신청한 쪽이 조건 동의할 차례', receivers: '신청한 기업', go: '거래 이력', resolve: '해당 없음', emailDefault: true },
  { key: 'TRADING_PPA_UNCONFIRMED', name: 'PPA 조건 변경', label: '거래 신청 › PPA › 미팅 › 조건 변경', domain: 'RE100', condition: '관리자나 신청한 쪽이 조건 변경을 눌러 조건을 고쳐 다시 확정함 — 상대가 바뀐 칸(기존 → 새 값)을 보고 동의 / 조건 변경 / 반려', receivers: '조건을 바꾼 쪽의 상대(기업 또는 관리자(메뉴 권한 있는 회원))', go: '거래 이력', resolve: '해당 없음', emailDefault: true },
  { key: 'TRADING_PPA_SIGN', name: 'PPA 서명 요청', label: '거래 신청 › PPA › 전자서명 › 서명 요청', domain: 'RE100', condition: '조건 동의 뒤 서명할 차례가 됨', receivers: '서명할 쪽', go: '거래 승인', resolve: '해당 없음', emailDefault: true },
  { key: 'TRADING_PPA_APPROVED', name: 'PPA 승인', label: '거래 신청 › PPA › 승인', domain: 'RE100', condition: '양측 전자서명 뒤 관리자가 승인함', receivers: '양측(관리자, 기업)', go: '거래 승인', resolve: '해당 없음', emailDefault: true },
  { key: 'TRADING_PPA_REJECTED', name: 'PPA 반려', label: '거래 신청 › PPA › 반려', domain: 'RE100', condition: '관리자가 신청을 반려하거나, 신청한 쪽이 확정된 조건을 반려함', receivers: '반려한 쪽의 상대(기업 또는 관리자(메뉴 권한 있는 회원))', go: '거래 이력', resolve: '해당 없음', emailDefault: true },
  { key: 'SELF_CONTRACT_CHANGE_REQUEST', name: '변경 신청 (자가소비)', label: '변경 · 해지 › 자가소비 › 변경 › 신청', domain: 'RE100', condition: '계약 변경을 신청함, 받는 쪽이 변경 동의할 차례', receivers: '상대 기업, 관리자(메뉴 권한 있는 회원)', go: '변경 · 해지', resolve: '해당 없음' },
  { key: 'SELF_CONTRACT_CHANGE_TERMS', name: '조건 변경 (자가소비)', label: '변경 · 해지 › 자가소비 › 변경 › 조건 변경', domain: 'RE100', condition: '상대가 보낸 변경 값을 조건 변경으로 고쳐 다시 보냄, 받은 쪽이 동의 / 조건 변경 / 반려', receivers: '값을 보낸 쪽의 상대(기업 또는 관리자(메뉴 권한 있는 회원))', go: '변경 · 해지', resolve: '해당 없음' },
  { key: 'SELF_CONTRACT_CHANGE_SIGN', name: '변경 서명 요청 (자가소비)', label: '변경 · 해지 › 자가소비 › 변경 › 전자서명 › 서명 요청', domain: 'RE100', condition: '변경 동의 뒤 서명할 차례가 됨', receivers: '서명할 쪽', go: '변경 · 해지', resolve: '해당 없음' },
  { key: 'SELF_CONTRACT_CHANGE_APPROVED', name: '변경 승인 (자가소비)', label: '변경 · 해지 › 자가소비 › 변경 › 승인', domain: 'RE100', condition: '양측 전자서명 뒤 승인함', receivers: '양측(관리자, 기업)', go: '변경 · 해지', resolve: '해당 없음' },
  { key: 'SELF_CONTRACT_CHANGE_REJECTED', name: '변경 반려 (자가소비)', label: '변경 · 해지 › 자가소비 › 변경 › 반려', domain: 'RE100', condition: '계약 변경이 반려됨', receivers: '반려한 쪽의 상대(기업 또는 관리자(메뉴 권한 있는 회원))', go: '변경 · 해지', resolve: '해당 없음' },
  { key: 'PPA_CONTRACT_CHANGE_REQUEST', name: '변경 신청 (PPA)', label: '변경 · 해지 › PPA › 변경 › 신청', domain: 'RE100', condition: '계약 변경을 신청함, 받는 쪽이 변경 동의할 차례', receivers: '상대 기업, 관리자(메뉴 권한 있는 회원)', go: '변경 · 해지', resolve: '해당 없음' },
  { key: 'PPA_CONTRACT_CHANGE_TERMS', name: '조건 변경 (PPA)', label: '변경 · 해지 › PPA › 변경 › 조건 변경', domain: 'RE100', condition: '상대가 보낸 변경 값을 조건 변경으로 고쳐 다시 보냄, 받은 쪽이 동의 / 조건 변경 / 반려', receivers: '값을 보낸 쪽의 상대(기업 또는 관리자(메뉴 권한 있는 회원))', go: '변경 · 해지', resolve: '해당 없음' },
  { key: 'PPA_CONTRACT_CHANGE_SIGN', name: '변경 서명 요청 (PPA)', label: '변경 · 해지 › PPA › 변경 › 전자서명 › 서명 요청', domain: 'RE100', condition: '변경 동의 뒤 서명할 차례가 됨', receivers: '서명할 쪽', go: '변경 · 해지', resolve: '해당 없음' },
  { key: 'PPA_CONTRACT_CHANGE_APPROVED', name: '변경 승인 (PPA)', label: '변경 · 해지 › PPA › 변경 › 승인', domain: 'RE100', condition: '양측 전자서명 뒤 승인함', receivers: '양측(관리자, 기업)', go: '변경 · 해지', resolve: '해당 없음' },
  { key: 'PPA_CONTRACT_CHANGE_REJECTED', name: '변경 반려 (PPA)', label: '변경 · 해지 › PPA › 변경 › 반려', domain: 'RE100', condition: '계약 변경이 반려됨', receivers: '반려한 쪽의 상대(기업 또는 관리자(메뉴 권한 있는 회원))', go: '변경 · 해지', resolve: '해당 없음' },
  { key: 'SELF_CONTRACT_TERMINATION_REQUEST', name: '해지 신청 (자가소비)', label: '변경 · 해지 › 자가소비 › 해지 › 신청', domain: 'RE100', condition: '계약 해지를 신청함, 받는 쪽이 해지 동의할 차례', receivers: '상대 기업, 관리자(메뉴 권한 있는 회원)', go: '변경 · 해지', resolve: '해당 없음' },
  { key: 'SELF_CONTRACT_TERMINATION_SIGN', name: '해지 서명 요청 (자가소비)', label: '변경 · 해지 › 자가소비 › 해지 › 전자서명 › 서명 요청', domain: 'RE100', condition: '해지 동의 뒤 서명할 차례가 됨', receivers: '서명할 쪽', go: '변경 · 해지', resolve: '해당 없음' },
  { key: 'SELF_CONTRACT_TERMINATION_APPROVED', name: '해지 승인 (자가소비)', label: '변경 · 해지 › 자가소비 › 해지 › 해지 승인', domain: 'RE100', condition: '양측 전자서명 뒤 해지 승인함, 상태 해지', receivers: '양측(관리자, 기업)', go: '변경 · 해지', resolve: '해당 없음' },
  { key: 'SELF_CONTRACT_TERMINATION_REJECTED', name: '해지 반려 (자가소비)', label: '변경 · 해지 › 자가소비 › 해지 › 반려', domain: 'RE100', condition: '계약 해지가 반려됨', receivers: '반려한 쪽의 상대(기업 또는 관리자(메뉴 권한 있는 회원))', go: '변경 · 해지', resolve: '해당 없음' },
  { key: 'PPA_CONTRACT_TERMINATION_REQUEST', name: '해지 신청 (PPA)', label: '변경 · 해지 › PPA › 해지 › 신청', domain: 'RE100', condition: '계약 해지를 신청함, 받는 쪽이 해지 동의할 차례', receivers: '상대 기업, 관리자(메뉴 권한 있는 회원)', go: '변경 · 해지', resolve: '해당 없음' },
  { key: 'PPA_CONTRACT_TERMINATION_SIGN', name: '해지 서명 요청 (PPA)', label: '변경 · 해지 › PPA › 해지 › 전자서명 › 서명 요청', domain: 'RE100', condition: '해지 동의 뒤 서명할 차례가 됨', receivers: '서명할 쪽', go: '변경 · 해지', resolve: '해당 없음' },
  { key: 'PPA_CONTRACT_TERMINATION_APPROVED', name: '해지 승인 (PPA)', label: '변경 · 해지 › PPA › 해지 › 해지 승인', domain: 'RE100', condition: '양측 전자서명 뒤 해지 승인함, 상태 해지', receivers: '양측(관리자, 기업)', go: '변경 · 해지', resolve: '해당 없음' },
  { key: 'PPA_CONTRACT_TERMINATION_REJECTED', name: '해지 반려 (PPA)', label: '변경 · 해지 › PPA › 해지 › 반려', domain: 'RE100', condition: '계약 해지가 반려됨', receivers: '반려한 쪽의 상대(기업 또는 관리자(메뉴 권한 있는 회원))', go: '변경 · 해지', resolve: '해당 없음' },
  // 청구서 — 관리자가 작성해서 [발행]. 청구일 5일 전부터 관리자에게 발행 예정(D-day), 발행하면 그 계약 기업에만(2026-11-20 사용자)
  { key: 'INVOICE_DUE', name: '청구서 발행 예정', label: '수익 · 정산 › 청구서 › 발행할 청구서', domain: 'RE100', condition: '청구일 5일 전인데 아직 발행하지 않은 청구서', receivers: '관리자(메뉴 권한 있는 회원)', go: '수익 · 정산 › 청구서', resolve: '해당 없음', adminOnly: true },
  { key: 'INVOICE', name: '청구서 발행', label: '수익 · 정산 › 청구서 › 발행', domain: 'RE100', condition: '관리자가 청구서를 발행함', receivers: '그 계약 기업', go: '수익 · 정산 › 청구서', resolve: '해당 없음', companyOnly: true },
  // 세금계산서 — 홈택스에서 발행된 것을 관리자가 PDF 로 업로드. 받는 기업(한일튜브)은 발행한 쪽이 아니라 보는 쪽 → '등록'(PDF 칸 등록 / 미등록과 같은 말), 받는 쪽이 확인(2026-11-20 사용자)
  { key: 'TAX_INVOICE', name: '세금계산서 등록', label: '수익 · 정산 › 세금계산서 › 등록', domain: 'RE100', condition: '관리자가 홈택스에서 발행된 세금계산서 PDF를 업로드함', receivers: '그 계약 기업', go: '수익 · 정산 › 세금계산서', resolve: '해당 없음', companyOnly: true },
  // ── E-데이터마켓 — 순서: 판매 동의 · 판매 종료(파는 쪽이 한 일) → 이용 신청 · 이용 취소(사는 쪽이 한 일) → 대금 지급.
  //    판매 종료는 이용 기업과 관리자가 받는다 — 판매 동의 하나로 묶으면 중지했을 때도 '판매 동의'로 온다(2026-11-16 사용자) ──
  { key: 'EDATA_CONSENT', name: '판매 동의', label: '데이터 등록/신청 › 판매 동의', domain: 'E-데이터마켓', condition: '기업이 판매 동의(데이터 등록)를 누름', receivers: '관리자(메뉴 권한 있는 회원)', go: '데이터 등록/신청', resolve: '해당 없음', adminOnly: true },
  { key: 'EDATA_SALE_END', name: '판매 종료', label: '데이터 등록/신청 › 판매 종료', domain: 'E-데이터마켓', condition: '기업이 판매 중지를 예약함, 이용 중인 기업은 금월 말일까지 이용', receivers: '이용 기업 활성 회원, 관리자(메뉴 권한 있는 회원)', go: '데이터 등록/신청', resolve: '해당 없음' },
  { key: 'EDATA_REQUEST', name: '이용 신청', label: '거래 현황 › 이용 신청', domain: 'E-데이터마켓', condition: '내 데이터에 이용 신청이 들어옴', receivers: '제공 기업 활성 회원, 관리자(메뉴 권한 있는 회원)', go: '거래 현황', resolve: '해당 없음' },
  { key: 'EDATA_CANCEL', name: '이용 취소', label: '거래 현황 › 이용 취소', domain: 'E-데이터마켓', condition: '이용 기업이 이용을 취소함, 금월 말일까지 이용', receivers: '제공 기업 활성 회원, 관리자(메뉴 권한 있는 회원)', go: '거래 현황', resolve: '해당 없음' },
  { key: 'EDATA_PAYOUT', name: '대금 지급', label: '정산 › 대금 지급', domain: 'E-데이터마켓', condition: '매달 15일 정산 계좌로 지급됨', receivers: '제공 기업 활성 회원', go: '정산', resolve: '해당 없음', companyOnly: true },
  // ── 관리 ──
  { key: 'SIGNUP_COMPANY', name: '기업 가입 신청', label: '기업 관리 › 기업 목록 › 가입 신청', domain: '관리', condition: '새 기업이 기업 관리자 계정으로 가입을 신청함, 상태 대기', receivers: '관리자(메뉴 권한 있는 회원)', go: '기업 관리', resolve: '해당 없음', emailDefault: true, adminOnly: true },
  { key: 'SIGNUP_MEMBER', name: '회원 가입 신청', label: '회원 관리 › 회원 목록 › 가입 신청', domain: '관리', condition: '기존 기업에 회원이 가입을 신청함, 상태 대기', receivers: '관리자(메뉴 권한 있는 회원)', go: '회원 관리', resolve: '해당 없음', emailDefault: true, adminOnly: true },
  { key: 'COMPANY_CHANGE', name: '기업 정보 변경 요청', label: '기업 관리 › 기업 목록 › 기업 정보 변경 요청', domain: '관리', condition: '기업 관리자가 새 등록증과 함께 변경을 요청함', receivers: '관리자(메뉴 권한 있는 회원)', go: '기업 관리', resolve: '해당 없음', adminOnly: true },
];

export const NOTIFICATION_DOMAINS: NotifDomain[] = ['통합관제', 'RE100', 'E-데이터마켓', '관리'];

/** 알림을 받는 계정 종류 — 메뉴가 계정마다 달라 이동 주소도 다르다 */
export type NotifAccount = 'admin' | 'generator' | 'consumer';

/** 전력거래 메뉴 — 관리자 /platform, 기업 계정은 /generator(자가소비만 있는 기업도 같은 메뉴다 — 전에는 전기사용자 계정에 메뉴가 없다고 보고 거래 알림을 하나도 보내지 않았다, 2026-11-30) */
const tradeMenu = (a: NotifAccount) =>
  a === 'admin'
    ? { request: '/platform/trading', history: '/platform/trading/history', approvals: '/platform/trading/approvals', contracts: '/platform/ppa/contracts', changes: '/platform/trading/changes', invoices: '/platform/ppa/billing/invoices', tax: '/platform/ppa/billing/tax-invoice' }
    : a === 'generator' || a === 'consumer'
      ? { request: '/generator/trading', history: '/generator/trading/history', approvals: '/generator/trading/approvals', contracts: '/generator/ppa/contracts', changes: '/generator/trading/changes', invoices: '/generator/ppa/direct/revenue/invoices', tax: '/generator/ppa/direct/revenue/tax-invoice' }
      : null;

/**
 * 알림을 누르면 가는 화면 주소 — 항목표의 '클릭 시 이동'(go)을 계정별 메뉴 주소로 옮긴 것. 그 계정에 화면이 없으면 null(종에도 안 보인다).
 *  - 신청 · 조건 확정은 신청이 보이는 거래 이력, 서명 요청은 서명하는 거래 승인으로 간다
 *  - 정산 확정은 수익 · 정산의 첫 화면(세금계산서)
 */
export function notifPathOf(key: string, account: NotifAccount): string | null {
  const e = NOTIFICATION_CATALOG.find((x) => x.key === key);
  if (!e) return null;
  if (e.adminOnly && account !== 'admin') return null;
  // 재난 경보는 지역 기상특보라 이상감지에 넣지 않고 알림만 — 누르면 읽음만, 이동 없음(2026-11-23 사용자)
  // 재난 경보는 기온 · 풍향/풍속이 보이는 화면으로 — 관리자는 관제 홈(지도), 기업 계정은 관제 홈 메뉴가 없어 발전소 상세(거기에도 기온 · 풍속이 있다, 2026-11-23 사용자)
  if (/^(TYPHOON|HEAVY_RAIN)_WARNING$/.test(key)) return account === 'admin' ? '/monitoring' : '/monitoring/plant';
  // 통합관제 알림은 모두 이상감지 관리로 — 알림마다 다른 화면으로 가지 않는다. 거기서 그 줄을 누르면 상세(안전 · 예지보전 · 발전소 상세)로(2026-11-23 사용자)
  if (e.domain === '통합관제') return '/monitoring/anomalies';
  if (e.domain === 'E-데이터마켓') {
    // 판매 동의 · 판매 종료는 같은 데이터 카드의 일 — 종료 예정일이 보이는 데이터 등록/신청으로(2026-11-16 사용자)
    if (key === 'EDATA_CONSENT' || key === 'EDATA_SALE_END') return '/e-data/catalog';
    if (key === 'EDATA_PAYOUT') return '/e-data/trading/settlement';
    return '/e-data/trading';
  }
  if (e.domain === '관리') return key === 'SIGNUP_MEMBER' ? '/platform/users' : '/platform/companies';
  const t = tradeMenu(account);
  if (!t) return null;
  if (key === 'TRADING_SELF_REJECTED' || key === 'TRADING_PPA_REJECTED') return t.history;
  if (key === 'TRADING_SELF_UNCONFIRMED' || key === 'TRADING_PPA_UNCONFIRMED') return t.history;
  if (key.endsWith('_RECEIVED')) return t.history; // 들어온 신청은 거래 이력의 신청 표에 보인다(거래 신청은 신청을 넣는 화면)
  if (key.endsWith('_CONTRACT_CHANGE_TERMS')) return t.changes; // 변경의 조건 변경은 변경·해지의 그 건
  if (key.endsWith('_TERMS')) return t.history;
  // 서명 요청 — 전자서명 단계까지는 거래 이력의 그 건에서 한다(거래 승인은 승인된 거래만). 계약 전 기업도 거래 이력은 열려 있다
  if (key === 'TRADING_SELF_SIGN' || key === 'TRADING_PPA_SIGN') return t.history;
  // 승인 — 거래는 승인된 거래가 모인 거래 승인, 변경 · 해지는 변경·해지의 그 건(2026-11-18 사용자: 내 계약이 아니라 거래 승인으로)
  if (key === 'TRADING_SELF_APPROVED' || key === 'TRADING_PPA_APPROVED') return t.approvals;
  if (key.endsWith('_APPROVED')) return t.changes;
  if (key.startsWith('PPA_CONTRACT_') || key.startsWith('SELF_CONTRACT_')) return t.changes;
  if (key === 'INVOICE' || key === 'INVOICE_DUE') return t.invoices;
  return t.tax; // TAX_INVOICE
}

/**
 * 알림 설정의 묶음 — 거래 · 변경 · 해지는 한 줄로 이어지는 일이라 상태마다 따로 켜고 끄지 않고 대상 하나로 묶는다(2026-11-17 사용자).
 * 웹 알림의 제목은 상태 그대로(자가소비 조건 확정 등). 묶음이 없는 알림은 null. 통합관제도 같은 방식으로 네 줄
 */
export function notifGroupOf(key: string): string | null {
  // 설정 줄은 자가소비 · PPA · 변경 · 해지 넷(2026-11-19 사용자: 하나로 하기로 했잖아) — 변경 · 해지는 계약 유형과 상관없이 한 줄,
  // 자가소비 / PPA 구분은 웹 알림 제목에서('변경 신청 (자가소비)')
  // 통합관제 — 통신 · 전원 / 재난 경보 / 안전 / 예지보전 네 줄(2026-11-23 사용자). 웹 알림 제목은 그대로 구체적으로(RTU 전원 꺼짐, 태풍경보 …)
  if (key.startsWith('SAFETY_')) return '안전';
  if (key.startsWith('PREDICTIVE_')) return '예지보전';
  if (key === 'RTU_POWER_OFF' || key.startsWith('ANOMALY_')) return '통신 · 전원';
  if (/^(TYPHOON|HEAVY_RAIN)_WARNING$/.test(key)) return '재난 경보';
  if (key.startsWith('TRADING_SELF_')) return '자가소비';
  if (key.startsWith('TRADING_PPA_')) return 'PPA';
  if (/^(SELF|PPA)_CONTRACT_CHANGE_/.test(key)) return '변경';
  if (/^(SELF|PPA)_CONTRACT_TERMINATION_/.test(key)) return '해지';
  return null;
}

/** 해소 알림 제목 — 발생 알림 이름 + 해소(재난 경보는 해제). 해소 알림이 없는 항목은 null */
export function notifResolveNameOf(key: string): string | null {
  const e = NOTIFICATION_CATALOG.find((x) => x.key === key);
  if (!e || e.resolve === '해당 없음') return null;
  return `${e.name} ${e.resolve.startsWith('해제') ? '해제' : '해소'}`;
}

export const notifLabelOf = (type: string) => NOTIFICATION_CATALOG.find((e) => e.key === type)?.label ?? type;
export const notifNameOf = (type: string) => NOTIFICATION_CATALOG.find((e) => e.key === type)?.name ?? type;
