/**
 * 발전량 — **통합관제 발전량이 데이터이고 나머지 화면은 모두 이 값을 가져다 쓴다**(2026-11-30 사용자).
 *
 * 통합관제 발전 이력(/monitoring/plants/{id}/history) · 대시보드 · 발전소 상세 · 보고서,
 * 전력거래 청구서 · 세금계산서, 데이터 마켓 발전 정보, 온실가스 감축량이 전부 여기 한 식에서 나온다.
 * 발전량을 다른 곳에서 다시 계산하지 않는다(설비 용량 × 발전시간 같은 식을 화면마다 따로 두지 않는다).
 *
 * 식 — 시간별 출력(kW) = 설비 용량 × 0.85 × 해 높이 × 그날 날씨 × 시간대 구름. 같은 날 · 같은 발전소면 늘 같은 값.
 */
import { DEMO_COMPANIES, demoCompanyByPlant } from '@/data/companies';
import { HOLIDAYS_SEED, OP_RULE_DEFAULT, dayStatus, offAt, type DayStatus } from '@/lib/op-calendar';
import type { PlantContractKind } from '@/types/monitoring';

/** 월별 일사 계수 — 울산 태양광: 봄·초가을이 좋고, 장마(6~7월)·한겨울이 낮다 */
const SEASON_FACTOR = [0.72, 0.8, 0.98, 1.08, 1.12, 0.92, 0.74, 0.88, 0.96, 0.92, 0.74, 0.66];
/** 해·월별 날씨 보정 — 2025년은 장마가 길고 4월이 맑았고, 2026년은 5월에 비가 잦고 8월이 맑았다 (연간 비교에서 차이가 보이게) */
const YEAR_MONTH_WEATHER: Record<string, number> = {
  '2025-04': 1.1, '2025-06': 0.85, '2025-07': 0.72, '2025-08': 0.95, '2025-11': 0.88,
  '2026-03': 0.9, '2026-05': 0.76, '2026-06': 1.02, '2026-07': 0.9, '2026-08': 1.08, '2026-09': 0.86,
  '2024-07': 0.7, '2024-09': 0.82, '2023-07': 0.66, '2023-08': 0.8, '2022-06': 0.78,
};
/** 비 오는 날 확률 — 장마철이 높다 */
const RAIN_PROB = [0.12, 0.12, 0.16, 0.16, 0.18, 0.28, 0.4, 0.28, 0.2, 0.12, 0.14, 0.12];
/** 결정적 난수 0~1 — 같은 날·같은 발전소면 늘 같은 값 */
const noise = (n: number, salt: number) => {
  const x = Math.sin(n * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
/** 날짜(YYYY-MM-DD)의 날 번호 — 1970-01-01 부터 */
export const dayIndexOf = (dateStr: string) => Math.floor(Date.parse(dateStr) / 86_400_000);

/**
 * 그날의 기상 계수(0.03~1.05). 맑음 0.85~1.05, 흐림 0.45~0.7, 비 0.03~0.25 — 비 오는 날은 발전이 거의 없다.
 * 계절·그 해 월별 날씨까지 곱해서 전년과 금년이 실제처럼 다르게 나온다.
 */
export function weatherFactor(dateStr: string, dayIdx: number, plantId: number): number {
  const m = Number(dateStr.slice(5, 7)) - 1;
  const season = SEASON_FACTOR[m] ?? 0.9;
  const yearMonth = YEAR_MONTH_WEATHER[dateStr.slice(0, 7)] ?? 1;
  const r = noise(dayIdx, 1); // 날씨는 지역 공통(발전소마다 같은 날 비)
  // 그 해 그 달이 궂었으면(계수<1) 비 오는 날도 더 잦다
  const rainProb = (RAIN_PROB[m] ?? 0.15) * (yearMonth < 1 ? 1 + (1 - yearMonth) * 0.8 : 1);
  let sky: number;
  if (r < rainProb) sky = 0.03 + noise(dayIdx, 2) * 0.22;
  else if (r < rainProb + 0.25) sky = 0.45 + noise(dayIdx, 3) * 0.25;
  else sky = 0.85 + noise(dayIdx, 4) * 0.2;
  const local = 0.96 + noise(dayIdx, plantId) * 0.08; // 발전소별 미세 차이
  return Math.min(1.05, season * yearMonth * sky * local);
}

/** 발전소 하나의 그 날 시간별 출력(kW, 0시 ~ 23시) — 통합관제 발전 이력이 그대로 이 값 */
export function plantHourlyKw(capacityKw: number, plantId: number, dateStr: string): number[] {
  const dayIdx = dayIndexOf(dateStr);
  // 일별 기상 계수 — 계절(월) × 그 해 날씨(장마 길이 등) × 그날 날씨(맑음·흐림·비). 해마다 달라야 발전량 비교가 의미 있다
  const dayFactor = weatherFactor(dateStr, dayIdx, plantId);
  const hours = Array.from({ length: 24 }, (_, h) => {
    const sun = Math.max(0, Math.sin(((h - 6) / 12) * Math.PI));
    // 시간대 구름 감쇠(0.7~1.0) + 오후 약간 저하
    const cloud = 0.85 + Math.sin((dayIdx * 7 + h) / 1.3) * 0.15;
    return Math.round(capacityKw * 0.85 * sun * dayFactor * cloud);
  });
  // 발전 시작 전은 값이 없다 — 화면에서 새로 승인된 계약의 발전소는 승인된 때부터(아래 plantStartOf)
  const since = plantStartOf(plantId);
  if (!since) return hours;
  const sinceDate = since.slice(0, 10);
  if (dateStr < sinceDate) return hours.map(() => 0);
  if (dateStr > sinceDate) return hours;
  const h0 = Number(since.slice(11, 13)) || 0;
  return hours.map((v, h) => (h < h0 ? 0 : v));
}

/**
 * 발전소의 발전 시작 시각 — 화면에서 새로 승인된 계약으로 생긴 발전소(90001~)는 승인(양측 서명)된 때부터 값이 있다.
 * 전에는 오늘 계약한 기업에도 전년 발전량 · 금년 누적 감축량 · 지난 24시간 추이가 나왔다(2026-12-01 사용자).
 * 시드 발전소는 정해 둔 시작 시각이 없어 전 기간 값이 있다.
 * 저장소(stores/useTradingPocStore)가 등록한다 — 저장소가 이 파일을 가져다 써서, 여기서 저장소를 부르면 서로 물린다.
 */
let plantStarts: () => Record<number, string> = () => ({});
export function registerPlantStarts(fn: () => Record<number, string>) {
  plantStarts = fn;
}
export const plantStartOf = (plantId: number): string | undefined => plantStarts()[plantId];

/* ── 계약 설비(자가소비 / PPA) 하나의 발전량 — 발전소 발전량을 계약 용량 비율로 나눈 값 ── */

/** 발전소 설비 용량(kW) — 기업 기준표의 계약 용량 합 */
export const plantCapacityKw = (plantId: number): number => {
  const c = demoCompanyByPlant(plantId);
  return c ? Math.round(c.units.reduce((s, u) => s + u.capacityKw, 0) * 100) / 100 : 0;
};
/** 기업 번호 + 계약 유형 → 발전소 · 그 설비 용량. 계약 유형을 안 주면 그 기업의 첫 설비 */
export function unitOf(companyId: number, kind?: PlantContractKind): { plantId: number; unitKw: number; kind: PlantContractKind } | undefined {
  const c = DEMO_COMPANIES.find((x) => x.id === companyId);
  const u = c?.units.find((x) => !kind || x.kind === kind) ?? c?.units[0];
  return c && u ? { plantId: c.plantId, unitKw: u.capacityKw, kind: u.kind } : undefined;
}

const HOLIDAYS = new Map(Object.values(HOLIDAYS_SEED).flat().map((h) => [h.date, h.name]));
/** PPA 운전 — 기본 규칙(주말 · 공휴일 OFF, 매일 10:00 ~ 17:00 운전) */
export const ppaDayStatus = (date: string): DayStatus => dayStatus(date, HOLIDAYS, OP_RULE_DEFAULT);

export interface UnitDay {
  date: string;
  /** 그 날 발전량(kWh) = 시간별 합 */
  kwh: number;
  /** 0시 ~ 23시 발전량(kWh, 소수 1자리) */
  hourly: number[];
  /** PPA 운전한 날인지 — PPA 설비만 */
  run?: boolean;
}
const r1 = (v: number) => Math.round(v * 10) / 10;
const dayCache = new Map<string, UnitDay>();
/**
 * 계약 설비 하나의 그 날 발전량 — 발전소 시간별 출력 × (설비 용량 ÷ 발전소 용량).
 * PPA 는 인버터가 꺼진 시간(쉬는 날 종일 · 운전 시간 밖)이 0.
 */
export function unitDay(plantId: number, unitKw: number, kind: PlantContractKind, date: string): UnitDay {
  const key = `${plantId}|${unitKw}|${kind}|${date}|${plantStartOf(plantId) ?? ''}`;
  const hit = dayCache.get(key);
  if (hit) return hit;
  const total = plantCapacityKw(plantId) || unitKw;
  const share = total > 0 ? unitKw / total : 1;
  const raw = plantHourlyKw(total, plantId, date).map((v) => r1(v * share));
  let out: UnitDay;
  if (kind === 'ONSITE') {
    const st = ppaDayStatus(date);
    const hourly = raw.map((v, h) => (offAt(st, `${String(h).padStart(2, '0')}:00`) ? 0 : v));
    out = { date, kwh: Math.round(hourly.reduce((a, x) => a + x, 0)), hourly, run: st.on };
  } else {
    out = { date, kwh: Math.round(raw.reduce((a, x) => a + x, 0)), hourly: raw };
  }
  dayCache.set(key, out);
  return out;
}

/** 그 달 날수 */
export const daysInMonth = (month: string) => {
  const [y = 2025, m = 1] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};
/** 계약 설비 하나의 그 달 날마다 발전량 */
export function unitMonthDays(plantId: number, unitKw: number, kind: PlantContractKind, month: string): UnitDay[] {
  return Array.from({ length: daysInMonth(month) }, (_, i) => unitDay(plantId, unitKw, kind, `${month}-${String(i + 1).padStart(2, '0')}`));
}
const monthCache = new Map<string, number>();
/** 계약 설비 하나의 그 달 발전량(kWh) = 날마다 합. 청구서 사용량 · 데이터 마켓 월별 · 온실가스 감축량이 모두 이 값 */
export function unitMonthKwh(plantId: number, unitKw: number, kind: PlantContractKind, month: string): number {
  const key = `${plantId}|${unitKw}|${kind}|${month}|${plantStartOf(plantId) ?? ''}`;
  const hit = monthCache.get(key);
  if (hit !== undefined) return hit;
  const kwh = unitMonthDays(plantId, unitKw, kind, month).reduce((a, d) => a + d.kwh, 0);
  monthCache.set(key, kwh);
  return kwh;
}
