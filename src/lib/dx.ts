/**
 * DX 스마트센서 — 예지보전 · 전기안전지수 (아이티공간 「울산에자자_예지보전_데이터_연계_정리_v1.1」).
 * · API-003 /external/dx/predictive/latest : 장비마다 최신 측정 1건 + 직전 1시간 Health Index
 * · API-006 /external/dx/safety/latest     : 장비마다 최신 전기안전지수(5분)
 * · API-007 /external/dx/safety/history    : 전기안전지수 이력(추이)
 * · 발전량 예측: 외부 제공 방식(MQTT/API) 결정 전 — 응답 형식은 문서 6.3 기준
 * 값이 없으면 0이 아니라 '미산출'(문서 6.2·7).
 */

export { DX_SENSORS, type DxSensor } from '@/data/sensors';
import { DX_SENSORS, type DxSensor } from '@/data/sensors';
import { useTradingPocStore } from '@/stores/useTradingPocStore';
/** 새 계약 발전소의 센서 MAC 앞머리 — 시뮬레이션 값이 나오는 센서(mocks/poc/dxFixtures) */
export const SIM_MAC_PREFIX = 'SIM:';
/**
 * 지금 있는 센서 전부 — 센서 표(data/sensors) + 화면에서 새로 승인된 계약의 발전소마다 센서 1대(= 인버터 1대).
 * 새 발전소는 실제 센서가 없어 예지보전 · 안전이 비었는데, 샘플 특성 셋을 돌려 써서 값이 나오게 한다(2026-12-01 사용자).
 * 표에 센서가 있는 발전소(시드)는 그대로 — 계약에서 만들지 않는다
 */
export function allDxSensors(): DxSensor[] {
  const seeded = new Set(DX_SENSORS.map((s) => s.plantId));
  const seen = new Set<number>();
  const made: DxSensor[] = [];
  for (const c of useTradingPocStore.getState().contracts) {
    if (c.status !== 'ACTIVE' || c.plantId == null || seeded.has(c.plantId) || seen.has(c.plantId)) continue;
    seen.add(c.plantId);
    made.push({ plantId: c.plantId, plantCode: c.plantId, deviceName: c.plantName || c.consumerCompanyName, clientId: `USG_N${c.plantId}`, mac: `${SIM_MAC_PREFIX}${c.plantId}:01` });
  }
  return made.length ? [...DX_SENSORS, ...made] : DX_SENSORS;
}
/** 그 발전소(회사)의 DX 발전소 코드들 */
export const dxCodesOf = (plantId: number) => [...new Set(allDxSensors().filter((s) => s.plantId === plantId).map((s) => s.plantCode))];
export const dxSensorsOf = (plantId: number) => allDxSensors().filter((s) => s.plantId === plantId);
/** 화면 · 알림에 쓰는 센서 이름 — 센서 = 인버터 1:1 이라 '인버터 #1'(그 발전소 안에서 장비 이름 번호 순, 2026-11-23 사용자). 장비 이름(한일튜브1)은 연계용 */
export const dxSensorLabel = (mac: string) => {
  const all = allDxSensors();
  const s = all.find((x) => x.mac === mac);
  if (!s) return '';
  const order = all.filter((x) => x.plantId === s.plantId).sort((a, b) => a.deviceName.localeCompare(b.deviceName, 'ko', { numeric: true }));
  return `인버터 #${order.findIndex((x) => x.mac === mac) + 1}`;
};
export const hasDx = (plantId: number) => allDxSensors().some((s) => s.plantId === plantId);

/* ── 응답 형식 ── */
export interface DxMeasurement {
  metricCode: string;
  metricName?: string;
  value: number | number[] | null;
  unit?: string;
}
export interface DxHealth {
  healthIndex: number | null;
  peak?: number | null;
  mean?: number | null;
  minVolt?: number | null;
  maxPf?: number | null;
  maxGround?: number | null;
  maxThdi?: number | null;
  maxTemp?: number | null;
  windowStartedAt: string | null;
  windowEndedAt: string | null;
}
export interface DxLatest {
  sourceType: 'DX_PREDICTIVE';
  plantCode: number | null;
  clientId: string;
  macAddress: string;
  deviceName: string | null;
  observedAt: string;
  receivedAt: string;
  measurements: DxMeasurement[];
  health: DxHealth | null;
}
/** API-005 예지보전 5분 특징값 — 구간 하나(문서 5.3). deviceName 은 없어 macAddress 로 구분 */
export interface DxFeature {
  sourceType: 'DX_PREDICTIVE_FEATURE';
  plantCode: number | null;
  macAddress: string;
  /** 5분 구간 시작 */
  observedAt: string;
  windowEndedAt: string;
  /** 구간에 들어간 1초 측정 건수 — 정상이면 약 300 */
  sampleCount: number;
  measurements: DxMeasurement[];
}
/** 수집이 끊긴 구간 — sampleCount 가 300보다 크게 작으면 추세에서 뺀다(문서 5.3). 80% 미만을 끊긴 것으로 본다 */
export const isThinWindow = (f: DxFeature) => f.sampleCount < 240;
export type DxRiskLevel = 'danger' | 'warning' | 'caution' | 'watch' | 'normal';
export type DxRiskKey = 'current' | 'voltage' | 'leakage' | 'harmonic' | 'temperature' | 'powerQuality' | 'arc' | 'communication';
export interface DxSafety {
  sourceType: 'DX_SAFETY';
  plantCode: number | null;
  plantName: string | null;
  clientId: string;
  macAddress: string;
  windowStartedAt: string;
  windowEndedAt: string;
  diagnosedAt: string;
  modelName: string;
  modelVersion: string;
  safetyIndex: number | null;
  riskLevel: DxRiskLevel;
  anomalyScore?: number | null;
  risks: Partial<Record<DxRiskKey, number | null>>;
}
/** 발전량 예측 1시간 구간(문서 6.3) */
export interface DxForecast {
  start: string;
  p50: number;
  p10: number;
  p90: number;
  issuedAt: string;
  modelVersion: string;
}

/* ── 표시 규칙 ── */
export const DX_LEVEL: Record<DxRiskLevel, { label: string; tone: 'normal' | 'danger' | 'warning' | 'muted'; order: number }> = {
  danger: { label: '위험', tone: 'danger', order: 0 },
  warning: { label: '경고', tone: 'danger', order: 1 },
  caution: { label: '주의', tone: 'warning', order: 2 },
  watch: { label: '관찰', tone: 'muted', order: 3 },
  normal: { label: '정상', tone: 'normal', order: 4 },
};
/** 화면에 보여 줄 위험 항목 — communication 은 참고용이라 뺀다 */
export const DX_RISK_ITEMS: { key: DxRiskKey; label: string }[] = [
  { key: 'current', label: '전류' },
  { key: 'voltage', label: '전압' },
  { key: 'leakage', label: '누설' },
  { key: 'harmonic', label: '고조파' },
  { key: 'temperature', label: '온도' },
  { key: 'powerQuality', label: '전력품질' },
  { key: 'arc', label: '아크' },
];
/** 화면에 쓰는 산출 모델은 종합 지수 하나(문서 5.4) */
export const DX_SAFETY_MODEL = 'umei_integrated_safety';

export function dxMetric(d: DxLatest | undefined, code: string): number | number[] | null {
  return d?.measurements.find((m) => m.metricCode === code)?.value ?? null;
}
/** 숫자 하나로 — temperature 는 [온도, 습도] 라 첫 값 */
export const firstNum = (v: number | number[] | null): number | null =>
  v == null ? null : Array.isArray(v) ? (v[0] ?? null) : v;

/** 'YYYY-MM-DD HH:MM:SS'(KST) → 경과 분 */
export function minutesSince(kst: string | null | undefined, now = Date.now()): number | null {
  if (!kst) return null;
  const t = Date.parse(kst.replace(' ', 'T') + '+09:00');
  return Number.isNaN(t) ? null : (now - t) / 60000;
}
/** 수신 끊김 — 최신 receivedAt 이 5분 넘게 멈춤(문서 8-4). 화면 · 알림 글자는 '수신 끊김'(2026-11-23 사용자: '수집 중단'은 우리가 멈춘 것처럼 읽힌다, 통신 끊김과 같은 말씨로) */
export const isStale = (d: DxLatest | undefined) => {
  const m = minutesSince(d?.receivedAt);
  return m == null || m > 5;
};
/** 연계 대상 센서 — 문서 3장 9대. 아직 목록에 없는 장비(PENDING:)는 대상 아님 */
export const isDxTarget = (mac: string) => !mac.startsWith('PENDING:');
/** 값이 안 들어온 센서 — 대상이면 수신 끊김(정상 응답에 없어도, 문서 8-4), 대상 아니면 미수신.
 *  응답 자체가 없으면(불러오는 중 · 오류) 판단할 수 없어 미산출 */
export const stopLabel = (mac: string, responded = true) => (!responded ? '미산출' : isDxTarget(mac) ? '수신 끊김' : '미수신');
/** 갱신 지연 — diagnosedAt 이 15분 넘게 지남(문서 6.2) */
export const isSafetyLate = (s: DxSafety | undefined) => {
  const m = minutesSince(s?.diagnosedAt);
  return m == null || m > 15;
};
/** 가장 높은 위험 항목 — 값 없는 항목(미산출)은 제외 */
export function topRisk(s: DxSafety | undefined): { label: string; score: number } | null {
  if (!s) return null;
  let best: { label: string; score: number } | null = null;
  for (const it of DX_RISK_ITEMS) {
    const v = s.risks[it.key];
    if (typeof v === 'number' && (!best || v > best.score)) best = { label: it.label, score: v };
  }
  return best;
}
/** 센서 중 가장 나쁜 안전 결과 — 등급, 같으면 지수가 낮은 것 */
export function worstSafety(xs: DxSafety[]): DxSafety | undefined {
  return [...xs]
    .filter((x) => !isSafetyLate(x))
    .sort((a, b) => DX_LEVEL[a.riskLevel].order - DX_LEVEL[b.riskLevel].order || (a.safetyIndex ?? 101) - (b.safetyIndex ?? 101))[0];
}
/** KST 문자열 'YYYY-MM-DD HH:MM:SS' */
export function kst(ms: number): string {
  const d = new Date(ms + 9 * 3600_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
}
export const hhmm = (s: string | null | undefined) => (s ? s.slice(11, 16) : '');
