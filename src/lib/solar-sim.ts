/**
 * 울산미포산단 태양광 사업성 시뮬레이터 v1.1 (RMS 분산에너지, 정건호) 계산 이식.
 * 무료진단 = 왼쪽 값 입력 → 오른쪽 사업 검토. 산식·단가·계수는 원본 HTML 그대로.
 *  - 자가소비용: 발전량 전부 자가소비 → 한전 요금 절감(설치비 · 국비는 다루지 않는다, 2026-10-12)
 *  - OnSite PPA: 사업자 투자 · 20년 2구간 단가(한전 연동 / 고정)
 */

import { ELEC_FACTOR } from '@/lib/constants/emission-factor';
import { ENERGY_SETTINGS_SEED, INSTALL_UNIT_PRICE } from '@/data/energy-settings';

/* ── 기상·요금 데이터 (원본 하드코딩) ── */
// 기상청 울산관측소 기후평년값(1991~2020) 월합계 일조시간 [h] — 월별 배분 비중
export const SUN = [192.8, 184.4, 200.9, 213.1, 221.4, 171.9, 155.7, 175.8, 159.0, 196.4, 183.6, 194.5];
const SUNTOT = SUN.reduce((a, b) => a + b, 0); // 2249.5
export const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const MNAME = ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'];
export const SEASON = [2, 2, 1, 1, 1, 0, 0, 0, 1, 1, 2, 2]; // 0 여름(6~8), 1 봄가을(3~5,9~10), 2 겨울(11~2)
export const SEASON_NAME = ['여름 (6~8월)', '봄·가을 (3~5, 9~10월)', '겨울 (11~2월)'];

export type Plan = '1' | '2';
export type TariffVer = 'old' | 'new';
// 한전 산업용(을) 고압A 전력량요금 [원/kWh] — [여름, 봄가을, 겨울]
export const TARIFF: Record<TariffVer, Record<Plan, { base: number; light: number[]; mid: number[]; peak: number[] }>> = {
  old: {
    '1': { base: 7220, light: [116.4, 116.4, 123.4], mid: [169.3, 138.9, 169.5], peak: [251.4, 169.6, 227.0] },
    '2': { base: 8320, light: [110.9, 110.9, 117.9], mid: [163.8, 133.4, 164.0], peak: [245.9, 164.1, 221.5] },
  },
  new: {
    '1': { base: 7220, light: [121.5, 121.5, 128.5], mid: [169.3, 138.9, 169.5], peak: [234.5, 156.4, 210.1] },
    '2': { base: 8320, light: [116.0, 116.0, 123.0], mid: [163.8, 133.4, 164.0], peak: [229.0, 150.9, 204.6] },
  },
};
// 태양광 발전량이 떨어지는 시간대 비중 — 원본은 경부하(밤) 0 으로 본다
const PVSHARE: Record<TariffVer, TariffShare[]> = {
  new: [{ light: 0, mid: 0.7, peak: 0.3 }, { light: 0, mid: 0.7, peak: 0.3 }, { light: 0, mid: 0.7, peak: 0.3 }],
  old: [{ light: 0, mid: 0.48, peak: 0.52 }, { light: 0, mid: 0.48, peak: 0.52 }, { light: 0, mid: 0.55, peak: 0.45 }],
};
export const CLIMATE_CHG = 9.0; // 원/kWh — 관리 › 에너지 설정 값이 없을 때 기본
export const FUEL_ADJ = 5.0; // 원/kWh — 연료비조정요금(분기마다 바뀜). 관리 › 에너지 설정 값이 없을 때 기본
/** 요금 가산 — 기후환경요금 · 연료비조정요금. 검토 시점 값을 입력값에 남겨 저장된 검토서는 그 값으로 다시 계산 */
export interface TariffAdj {
  climate: number;
  fuel: number;
}
const DEFAULT_ADJ: TariffAdj = { climate: CLIMATE_CHG, fuel: FUEL_ADJ };
export const adjOf = (i: { climateChg?: number; fuelAdj?: number }): TariffAdj => ({ climate: i.climateChg ?? CLIMATE_CHG, fuel: i.fuelAdj ?? FUEL_ADJ });
/** 전력산업기반기금 부담금 — 전기요금의 1천분의 27(2.7%). 전기사업법 시행령 제36조(2024-06-04 개정, 2026-12-01 국가법령정보센터 현행 조문으로 확인).
 *  3.7%(~2024-06) → 3.2%(2024-07 ~ 2025-06) → 2.7%(2025-07 ~). 전에는 옛 값 3.7% 가 그대로 있었다. 요율이 바뀌면 이 값을 고친다 */
const FUND = 0.027;
/** 화면 · 검토서에 적는 요율 글자 — '2.7%'. 숫자를 글자로 따로 적지 않게 여기서 만든다 */
export const FUND_LABEL = `${Math.round(FUND * 1000) / 10}%`;
// 자가소비 사업비 기본값 — 원본 시뮬레이터 기본값(입력에서 바꿀 수 있음)
/** 설치단가 기본값 — 전력거래 계약 샘플과 같은 값(data/energy-settings INSTALL_UNIT_PRICE). 실제 단가는 설치 업체 견적으로 정해진다 */
export const SELF_CAPEX_UNIT = INSTALL_UNIT_PRICE;
/** PPA 단가 기본값 — 에너지 설정의 PPA 계약 단가와 같은 값. 무료진단 화면은 에너지 설정에서 고친 값이 있으면 그 값으로 채운다 */
export const PPA_PRICE_DEFAULT = Number(ENERGY_SETTINGS_SEED.PPA_UNIT_PRICE);
/** 추가 시공비 — 현장에서 따로 본다(2026-10-12). 무료진단엔 넣지 않아 0 */
export const SELF_EXTRA_COST = 0;
export const SELF_OM = 1.0; // %/년, 총사업비 대비
export const CAGR = 0.0932; // 산업용 판매단가 실적 CAGR ('19~'25, 9.32%) — 관리자 표를 못 읽었을 때만 쓰는 기본값

/** 산업용 평균판매단가 실적 — 관리 › 에너지 설정에서 연도별로 관리 */
export interface TariffYear {
  year: number;
  price: number; // 원/kWh
}
// 2019~2024: 한국전력공사 「2024년 한국전력통계」(2025-05) 산업용 판매단가 · 2025: 기후에너지환경부·한전 2026-08-26 발표 산업용 평균단가
export const TARIFF_YEAR_SEED: TariffYear[] = [
  { year: 2019, price: 106.56 },
  { year: 2020, price: 107.35 },
  { year: 2021, price: 105.48 },
  { year: 2022, price: 118.66 },
  { year: 2023, price: 153.71 },
  { year: 2024, price: 168.17 },
  { year: 2025, price: 181.9 },
];
export const TARIFF_YEAR_LIM = { year: [2000, 2100], price: [1, 1000] } as const;
/** 실적 CAGR — 표의 첫해 → 마지막 해. 2개 미만이거나 값이 이상하면 null */
export function cagrOf(rows: TariffYear[] | undefined): { rate: number; from: TariffYear; to: TariffYear } | null {
  const xs = (rows ?? []).filter((r) => Number.isFinite(r.year) && r.price > 0).sort((a, b) => a.year - b.year);
  if (xs.length < 2) return null;
  const from = xs[0]!;
  const to = xs[xs.length - 1]!;
  if (to.year <= from.year) return null;
  return { rate: Math.pow(to.price / from.price, 1 / (to.year - from.year)) - 1, from, to };
}
export const PLAN_LABEL: Record<Plan, string> = { '1': '고압A 선택Ⅰ', '2': '고압A 선택Ⅱ' };
export const VER_LABEL: Record<TariffVer, string> = { old: '2025-04 확정단가 (고시)', new: '2026-04 개편 (참고·계산값)' };

/** 한전 요금표 — 관리 › 시스템 › 에너지 설정에서 하나만 관리. 산업용(을) 고압A 선택Ⅰ·Ⅱ 기본요금 + 경부하·중간부하·최대부하 × 계절,
 *  태양광 발전 시간대 비중(경부하 · 중간 · 최대). 시드 = 원본 2025-04 확정단가 */
export type TariffRow = { base: number; light: number[]; mid: number[]; peak: number[] };
export type TariffShare = { light: number; mid: number; peak: number };
export type TariffTable = { label: string; share: TariffShare[] } & Record<Plan, TariffRow>;
const legacyRow = (r: TariffRow): TariffRow => ({ base: r.base, light: [...r.light], mid: [...r.mid], peak: [...r.peak] });
/** 예전 기록(요금표를 남기지 않은 검토서)은 그 기록의 요금 기준 원본 값으로 — 숫자가 바뀌지 않게 */
const legacyTable = (ver: TariffVer): TariffTable => ({
  label: VER_LABEL[ver],
  share: PVSHARE[ver].map((x) => ({ ...x })),
  '1': legacyRow(TARIFF[ver]['1']),
  '2': legacyRow(TARIFF[ver]['2']),
});
/** 시간대 비중 기본 — 하루 24시간 중 경부하 10시간 · 최대부하 2시간 · 나머지 중간부하 12시간(2026-10-12 사용자) */
export const SHARE_HOURS = { light: 10, peak: 2 } as const;
export const shareOfHours = (light: number, peak: number): TariffShare => ({ light: light / 24, mid: (24 - light - peak) / 24, peak: peak / 24 });
export const TARIFF_TABLE_SEED: TariffTable = { ...legacyTable('old'), share: [0, 1, 2].map(() => shareOfHours(SHARE_HOURS.light, SHARE_HOURS.peak)) };
export const TARIFF_LIM = { base: [0, 100_000], unit: [0, 1_000], share: [0, 1] } as const;
const clip = (v: unknown, [lo, hi]: readonly [number, number], fb: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fb;
};
/** 저장된 요금표가 깨졌으면 시드로 — 숫자는 범위 안으로 */
export function cleanTable(t: unknown): TariffTable {
  const src = (t ?? {}) as Partial<TariffTable>;
  const d = TARIFF_TABLE_SEED;
  const arr = (a: unknown, da: number[]) => da.map((x, k) => clip((a as number[] | undefined)?.[k], TARIFF_LIM.unit, x));
  const row = (r: Partial<TariffRow> | undefined, dr: TariffRow): TariffRow => ({
    base: clip(r?.base, TARIFF_LIM.base, dr.base),
    light: arr(r?.light, dr.light),
    mid: arr(r?.mid, dr.mid),
    peak: arr(r?.peak, dr.peak),
  });
  // 경부하 · 최대부하를 읽고 중간부하 = 나머지. 경부하가 없는 예전 저장값은 기본 시간(경부하 10 · 최대 2)
  const share = d.share.map((x, k) => {
    const sv = src.share?.[k];
    if (sv?.light == null) return { ...x };
    const light = clip(sv.light, TARIFF_LIM.share, x.light);
    const peak = clip(sv.peak, [0, 1 - light], x.peak);
    return { light, mid: 1 - light - peak, peak };
  });
  const label = typeof src.label === 'string' && src.label.trim() ? src.label.slice(0, 40) : d.label;
  return { label, share, '1': row(src['1'], d['1']), '2': row(src['2'], d['2']) };
}
/** 연도별 한전 요금표 — 관리 › 에너지 설정. 해마다 그 해 마지막 고시 하나. 시뮬레이션은 가장 최근 해 요금표를 쓰고,
 *  해마다 평균 전력량요금 → 전년 대비 · 연평균 상승률(CAGR) 은 자동 계산 */
export type TariffYearTable = TariffTable & { year: number };
const SEASON_MONTH_N = [3, 5, 4]; // 여름 6~8 · 봄가을 3~5 9~10 · 겨울 11~2
/** 요금표 평균 전력량요금(원/kWh) — 시간대 비중 × 계절 월수 가중. 기본요금 · 가산 요금 제외 */
export function tableAvg(t: TariffTable, plan: Plan) {
  return [0, 1, 2].reduce((a, k) => {
    const s = t.share[k]!;
    const r = t[plan];
    return a + (SEASON_MONTH_N[k]! / 12) * (r.light[k]! * s.light + r.mid[k]! * s.mid + r.peak[k]! * s.peak);
  }, 0);
}
/** 연도별 평균 · 연평균 상승률 — 연도 2개 미만이면 null */
export function bookCagr(book: TariffYearTable[] | undefined, plan: Plan): { rate: number; from: TariffYear; to: TariffYear } | null {
  return cagrOf((Array.isArray(book) ? book : []).map((t) => ({ year: t.year, price: tableAvg(t, plan) })));
}
/** 가장 최근 해 요금표 */
export const latestTable = (book: TariffYearTable[] | undefined): TariffYearTable | undefined =>
  [...(Array.isArray(book) ? book : [])].sort((a, b) => b.year - a.year)[0]; // 예전 저장본(요금표 하나)이면 없음 → 시드
// 시드 — 산업용(을) 고압A 선택Ⅰ · Ⅱ, 해마다 그 해 마지막 시행 요금표(한전 전기요금표 · 물가정보 공공요금 거래가격 원문 대조)
//  2019 · 2020: 2013-11-21 시행(변동 없음) · 2021: 2021-01-01 · 2022: 2022-10-01 · 2023: 2023-11-09 · 2024 · 2025: 2024-10-24(2025-04-01 원문 같음)
//  2026: 2026-04-16 계시별 개편 — 정부 발표 증감폭(최대부하 여름·겨울 −16.9 · 봄가을 −13.2, 경부하 +5.1원)을 2025 표에 적용한 참고값. 고시 원문 확인 뒤 관리에서 고친다
//  [기본요금, 경부하 여름·봄가을·겨울, 중간부하, 최대부하]
type RawRow = [number, number[], number[], number[]];
const RAW_BOOK: [number, RawRow, RawRow][] = [
  [2019, [7220, [61.6, 61.6, 68.6], [114.5, 84.1, 114.7], [196.6, 114.8, 172.2]], [8320, [56.1, 56.1, 63.1], [109.0, 78.6, 109.2], [191.1, 109.3, 166.7]]],
  [2020, [7220, [61.6, 61.6, 68.6], [114.5, 84.1, 114.7], [196.6, 114.8, 172.2]], [8320, [56.1, 56.1, 63.1], [109.0, 78.6, 109.2], [191.1, 109.3, 166.7]]],
  [2021, [7220, [56.6, 56.6, 63.6], [109.5, 79.1, 109.7], [191.6, 109.8, 167.2]], [8320, [51.1, 51.1, 58.1], [104.0, 73.6, 104.2], [186.1, 104.3, 161.7]]],
  [2022, [7220, [73.4, 73.4, 80.4], [126.3, 95.9, 126.5], [208.4, 126.6, 184.0]], [8320, [67.9, 67.9, 74.9], [120.8, 90.4, 121.0], [202.9, 121.1, 178.5]]],
  [2023, [7220, [99.5, 99.5, 106.5], [152.4, 122.0, 152.6], [234.5, 152.7, 210.1]], [8320, [94.0, 94.0, 101.0], [146.9, 116.5, 147.1], [229.0, 147.2, 204.6]]],
];
const rowOf = ([base, light, mid, peak]: RawRow): TariffRow => ({ base, light, mid, peak });
export const TARIFF_BOOK_SEED: TariffYearTable[] = [
  ...RAW_BOOK.map(([year, a, b]) => ({ label: String(year), share: TARIFF_TABLE_SEED.share.map((x) => ({ ...x })), '1': rowOf(a), '2': rowOf(b), year })),
  { ...TARIFF_TABLE_SEED, year: 2024, label: '2024' },
  { ...TARIFF_TABLE_SEED, year: 2025, label: '2025' },
  { ...TARIFF_TABLE_SEED, '1': legacyRow(TARIFF.new['1']), '2': legacyRow(TARIFF.new['2']), year: 2026, label: '2026' },
];
/** 저장된 연도별 요금표가 깨졌으면 시드로 — 연도 중복 · 범위 밖은 뺀다 */
export function cleanBook(raw: unknown): TariffYearTable[] {
  if (!Array.isArray(raw)) return TARIFF_BOOK_SEED.map((t) => structuredClone(t));
  const seen = new Set<number>();
  const out: TariffYearTable[] = [];
  for (const r of raw as Partial<TariffYearTable>[]) {
    const y = Number(r?.year);
    if (!Number.isInteger(y) || y < TARIFF_YEAR_LIM.year[0] || y > TARIFF_YEAR_LIM.year[1] || seen.has(y)) continue;
    seen.add(y);
    out.push({ ...cleanTable(r), year: y, label: String(y) });
  }
  return out.length ? out.sort((a, b) => a.year - b.year) : TARIFF_BOOK_SEED.map((t) => structuredClone(t));
}
/** 검토에 쓸 요금표 — 검토 시점에 남긴 요금표, 없으면 그 기록의 요금 기준 원본 값 */
export const tableOf = (i: { tariff?: TariffTable }, ver: TariffVer): TariffTable => (i.tariff ? cleanTable(i.tariff) : legacyTable(ver));

/** 기존 태양광 설비 — 이미 설치한 설비(기록용, 계산에는 안 들어감) */
export interface Facility {
  source: string;
  kw: number;
  genKwh: number; // 연간 발전량
  useKwh: number; // 연간 사용량
}

export interface PpaSegInput {
  linked: boolean; // 한전 대체단가 연동
  price: number; // 원/kWh
}

export interface SimInput {
  mode: 'self' | 'ppa';
  site: string;
  address: string;
  facilities: Facility[];
  // 공통
  roof: number; // 지붕 가용면적 ㎡
  areaPerKw: number;
  avgH: number; // 일평균 발전시간 h/일
  deg: number; // 모듈 효율감소율 %/yr
  kau: number; // 원/t
  kauEsc: number; // %/yr
  co2f: number; // t/MWh
  climateChg?: number; // 기후환경요금 원/kWh — 예전 기록에는 없을 수 있다 → 기본값
  fuelAdj?: number; // 연료비조정요금 원/kWh — 예전 기록에는 없을 수 있다 → 기본값
  tariff?: TariffTable; // 한전 요금표 — 검토 시점 값. 예전 기록에는 없을 수 있다 → 그 기록의 요금 기준 원본 값
  ets: boolean; // 배출권 할당대상업체
  // 자가소비
  // capexUnit·extraCost·om: 예전 기록에는 없을 수 있다 → 기본값
  self: { cap: number; ctr: number; usage: number; plan: Plan; ver: TariffVer; esc: number; peakR: number; capexUnit?: number; extraCost?: number; om?: number };
  // OnSite PPA
  // op: 달마다 가동 비율(가동일 ÷ 일수) — 쉬는 날 인버터 OFF(관리 › 에너지 설정). opDays · opYear: 연간 가동일 · 기준 해. 예전 기록엔 없음 → 365일
  ppa: { cap: number; plan: Plan; ver: TariffVer; esc: number; peakR: number; b1: number; b2: number; segs: [PpaSegInput, PpaSegInput, PpaSegInput]; ppaEsc: number; op?: number[]; opDays?: number; opYear?: number };
}

export function defaultSimInput(site = '', address = ''): SimInput {
  return {
    mode: 'self',
    site,
    address,
    facilities: [],
    roof: 0,
    areaPerKw: 10,
    avgH: 3.82,
    deg: 0.5,
    kau: 30000,
    kauEsc: 0,
    co2f: ELEC_FACTOR,
    ets: false,
    // usage — 자가소비는 발전량을 전부 쓴다고 본다(2026-10-12). 원본 계산식 min(발전량, 사용량)은 그대로 두고 사용량을 입력 상한으로
    self: { cap: 320, ctr: 10000, usage: 1_000_000_000, plan: '2', ver: 'old', esc: 2.5, peakR: 30, capexUnit: SELF_CAPEX_UNIT, extraCost: SELF_EXTRA_COST, om: SELF_OM },
    ppa: {
      cap: 1000,
      plan: '2',
      ver: 'old',
      esc: 2.5,
      peakR: 30,
      // PPA 단가는 구간 없이 20년 한 단가(2026-10-12) — 1구간이 1~20년차 전부
      b1: 20,
      b2: 20,
      segs: [
        { linked: false, price: PPA_PRICE_DEFAULT },
        { linked: false, price: PPA_PRICE_DEFAULT },
        { linked: false, price: PPA_PRICE_DEFAULT },
      ],
      ppaEsc: 0,
    },
  };
}

/* ── 입력 범위 — 엉터리 값(1e40 등)으로 계산이 깨지지 않게. 실제 기업이 넘을 일 없는 넉넉한 값. ── */
export const LIM = {
  roof: [0, 1_000_000], areaPerKw: [1, 30], avgH: [0, 8], deg: [0, 5],
  kau: [0, 1_000_000], kauEsc: [0, 50], co2f: [0, 2],
  facKw: [0, 100_000], facKwh: [0, 10_000_000_000],
  cap: [1, 10_000], ctr: [0, 1_000_000], usage: [0, 1_000_000_000], pct: [0, 100], esc: [0, 30],
  capexUnit: [0, 10_000_000], extraCost: [0, 100_000_000_000], segPrice: [0, 1_000], b: [0, 20],
  climateChg: [0, 100], fuelAdj: [-100, 100], remain: [0, 100_000],
} as const satisfies Record<string, readonly [number, number]>;
export const NAME_MAX = 50;
export const ADDRESS_MAX = 100;
const cl = (v: number | undefined, [lo, hi]: readonly [number, number]) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v as number)) : lo);
const clOpt = (v: number | undefined, r: readonly [number, number]) => (v === undefined ? undefined : cl(v, r));
/** 저장된 기록·API 값도 범위 안으로 — 계산 전에 한 번 맞춘다 */
export function clampSimInput(i: SimInput): SimInput {
  return {
    ...i,
    facilities: i.facilities.map((f) => ({ ...f, kw: cl(f.kw, LIM.facKw), genKwh: cl(f.genKwh, LIM.facKwh), useKwh: cl(f.useKwh, LIM.facKwh) })),
    roof: cl(i.roof, LIM.roof), areaPerKw: cl(i.areaPerKw, LIM.areaPerKw), avgH: cl(i.avgH, LIM.avgH), deg: cl(i.deg, LIM.deg),
    kau: cl(i.kau, LIM.kau), kauEsc: cl(i.kauEsc, LIM.kauEsc), co2f: cl(i.co2f, LIM.co2f),
    climateChg: clOpt(i.climateChg, LIM.climateChg), fuelAdj: clOpt(i.fuelAdj, LIM.fuelAdj),
    self: {
      ...i.self,
      cap: cl(i.self.cap, LIM.cap), ctr: cl(i.self.ctr, LIM.ctr), usage: cl(i.self.usage, LIM.usage),
      esc: cl(i.self.esc, LIM.esc), peakR: cl(i.self.peakR, LIM.pct),
      capexUnit: clOpt(i.self.capexUnit, LIM.capexUnit), extraCost: clOpt(i.self.extraCost, LIM.extraCost), om: clOpt(i.self.om, LIM.pct),
    },
    ppa: {
      ...i.ppa,
      cap: cl(i.ppa.cap, LIM.cap), esc: cl(i.ppa.esc, LIM.esc), peakR: cl(i.ppa.peakR, LIM.pct), ppaEsc: cl(i.ppa.ppaEsc, LIM.esc),
      b1: cl(i.ppa.b1, LIM.b), b2: cl(i.ppa.b2, LIM.b),
      segs: i.ppa.segs.map((g) => ({ ...g, price: cl(g.price, LIM.segPrice) })) as SimInput['ppa']['segs'],
    },
  };
}

/* ── 계산 ── */
/** 계절별 태양광 대체단가(원/kWh) */
export function saveUnit(season: number, plan: Plan, table: TariffTable = TARIFF_TABLE_SEED, adj: TariffAdj = DEFAULT_ADJ) {
  const t = table[plan];
  const s = table.share[season]!;
  return (t.light[season]! * s.light + t.mid[season]! * s.mid + t.peak[season]! * s.peak + adj.climate + adj.fuel) * (1 + FUND);
}
/** 1차년 한전 태양광 대체단가(원/kWh) — 월별 일조시간 가중 평균. PPA 연동 구간의 기준 단가 */
export function avgSaveUnit(plan: Plan, table: TariffTable = TARIFF_TABLE_SEED, adj: TariffAdj = DEFAULT_ADJ) {
  return SUN.reduce((a, h, m) => a + h * saveUnit(SEASON[m]!, plan, table, adj), 0) / SUNTOT;
}
/** 사업 검토서 번호 — SR-연도-일련번호 */
export const reviewNo = (id: number, createdAt: string) => `SR-${createdAt.slice(0, 4)}-${String(id).padStart(4, '0')}`;
/** 월별 1차년 발전량 [kWh] — 연간 = cap×avgH×365, 월별은 일조시간 비중 배분 */
/** 자가소비 사업비 — 입력 칸은 없지만(2026-10-12) 결과의 투자 회수 곡선이 이 금액에서 시작한다(2026-11-25 다시 넣음). 설치용량 × 설치 단가(data/energy-settings INSTALL_UNIT_PRICE), 전액 기업 부담 */
export function selfCost(i: SimInput) {
  const install = i.self.cap * (i.self.capexUnit ?? SELF_CAPEX_UNIT);
  const extra = i.self.extraCost ?? SELF_EXTRA_COST;
  const total = install + extra;
  return { install, extra, total, consumer: total };
}
const monthlyGen = (cap: number, avgH: number) => SUN.map((h) => (cap * avgH * 365 * h) / SUNTOT);

export interface PpaSeg extends PpaSegInput {
  idx: number;
  start: number;
  end: number;
}
export function ppaSegs(i: SimInput): PpaSeg[] {
  // 구간은 둘 — 1구간(1~b1년차) · 2구간(b1+1~20년차). 3구간은 쓰지 않는다
  const b1 = i.ppa.b1;
  const b2 = 20;
  return (
    [
      [1, b1],
      [b1 + 1, b2],
      [b2 + 1, 20],
    ] as const
  ).map((r, k) => ({ idx: k + 1, start: r[0], end: r[1], ...i.ppa.segs[k]! }));
}
const segOf = (segs: PpaSeg[], y: number) => segs.find((x) => y >= x.start && y <= x.end) ?? segs[segs.length - 1]!;
// 고정단가 구간: 구간 시작연차 기준 상승률 누적. 연동 구간: null (월별 한전 대체단가 적용)
const ppaUnitForYear = (seg: PpaSeg, y: number, esc: number) => (seg.linked ? null : seg.price * Math.pow(1 + esc, y - seg.start));
export const segLabel = (sg: { start: number; end: number }) =>
  sg.end < sg.start ? '미사용' : sg.start === sg.end ? `${sg.start}년차` : `${sg.start}~${sg.end}년차`;

export interface SelfYear {
  y: number; gen: number; eSave: number; bSave: number; save: number; om: number; net: number; cum: number; co2: number; cumCo2: number; carbon: number; cumCarbon: number;
}
export interface PpaYear {
  y: number; seg: number; linked: boolean; ku: number; pu: number; gen: number; kep: number; ppaAmt: number; bSave: number; saveD: number; cumD: number; co2: number; cumCo2: number; carbon: number; cumCarbon: number; saveT: number; cumT: number;
}
export interface SelfResult {
  mode: 'self'; cap: number; plan: Plan; ver: TariffVer; esc: number; degR: number; usage: number; baseSaveM: number; mg: number[];
  mrows: { su: number; self: number; surplus: number }[]; annualGen1: number; selfRatio: number;
  install: number; extra: number; total: number; consumer: number; // 설치비 · 추가 시공비 · 총사업비 · 기업 부담(화면엔 안 보임)
  ets: boolean; kau: number; co2f: number; adj: TariffAdj; table: TariffTable; cumCarbon: number; years: SelfYear[]; cumSave: number; cumGen: number; cumCo2: number; payback: number | null;
  save1: number; eSave1: number; bSave1: number; carbon1: number;
}
export interface PpaResult {
  mode: 'ppa'; cap: number; plan: Plan; ver: TariffVer; esc: number; degR: number; baseSaveM: number; segs: PpaSeg[]; ppaEsc: number; ets: boolean; kau: number; co2f: number; adj: TariffAdj; table: TariffTable;
  mg: number[]; mrows: { su: number; kepco: number; ppaCost: number }[]; annualGen1: number; opDays: number; years: PpaYear[]; cumSaveD: number; cumGen: number; cumCo2: number; cumCarbon: number; cumT: number;
  saveD1: number; avgSu: number; avgPu: number; avgKu: number; firstFixed: PpaYear | null; sumKep: number; sumPpa: number;
}
export type SimResult = SelfResult | PpaResult;

/** escOv: 한전요금 상승률 덮어쓰기(시나리오), 없으면 입력값 */
export function calc(i: SimInput, escOv?: number): SimResult {
  i = clampSimInput(i);
  const avgH = i.avgH;
  const degR = i.deg / 100;
  const co2f = i.co2f || ELEC_FACTOR;
  const kau = i.kau;
  const kauEsc = i.kauEsc / 100;
  const ets = i.ets;
  const adj = adjOf(i);
  if (i.mode === 'self') {
    const { cap, usage, plan, ver } = i.self;
    const table = tableOf(i, ver);
    const esc = escOv !== undefined ? escOv : i.self.esc / 100;
    const peakR = i.self.peakR / 100;
    const base = table[plan].base;
    const mg = monthlyGen(cap, avgH);
    const annualGen1 = mg.reduce((a, b) => a + b, 0);
    const baseSaveM = base * cap * peakR * (1 + FUND); // 월 기본요금 절감
    const mrows = mg.map((g, m) => {
      const su = saveUnit(SEASON[m]!, plan, table, adj);
      return { su, self: Math.min(g, usage), surplus: Math.max(0, g - usage) };
    });
    const selfRatio = annualGen1 > 0 ? mrows.reduce((a, r) => a + r.self, 0) / annualGen1 : 0;
    const years: SelfYear[] = [];
    const omR = (i.self.om ?? SELF_OM) / 100;
    const { install, extra, total, consumer } = selfCost(i);
    // J-curve — 소비자 부담에서 마이너스로 시작해 매년 순절감(절감 - O&M)을 쌓는다
    let cum = -consumer, cumSave = 0, cumGen = 0, cumCo2 = 0, cumCarbon = 0;
    let payback: number | null = null;
    for (let y = 1; y <= 20; y++) {
      const df = Math.max(0, 1 - degR * (y - 1));
      const ef = Math.pow(1 + esc, y - 1);
      let gen = 0, eSave = 0;
      mrows.forEach((r, m) => {
        const g = mg[m]! * df;
        gen += g;
        eSave += Math.min(g, usage) * r.su * ef;
      });
      const bSave = baseSaveM * 12 * ef;
      const co2 = (gen / 1000) * co2f;
      const carbon = co2 * kau * Math.pow(1 + kauEsc, y - 1);
      const save = eSave + bSave + (ets ? carbon : 0);
      const om = total * omR; // O&M 은 총사업비 대비 (원본)
      const net = save - om;
      cum += net; cumSave += save; cumGen += gen; cumCo2 += co2; cumCarbon += carbon;
      if (payback === null && cum >= 0) payback = y;
      years.push({ y, gen, eSave, bSave, save, om, net, cum, co2, cumCo2, carbon, cumCarbon });
    }
    return {
      mode: 'self', cap, plan, ver, esc, degR, usage, baseSaveM, mg, mrows, annualGen1, selfRatio, install, extra, total, consumer, ets, kau, co2f, adj, table, cumCarbon,
      years, cumSave, cumGen, cumCo2, payback, save1: years[0]!.save, eSave1: years[0]!.eSave, bSave1: years[0]!.bSave, carbon1: years[0]!.carbon,
    };
  }
  const { cap, plan, ver } = i.ppa;
  const table = tableOf(i, ver);
  const ppaEsc = i.ppa.ppaEsc / 100;
  const segs = ppaSegs(i);
  const esc = escOv !== undefined ? escOv : i.ppa.esc / 100;
  const peakR = i.ppa.peakR / 100;
  const base = table[plan].base;
  // 쉬는 날은 인버터 OFF — 그 달 가동 비율만큼만 발전
  const mg = monthlyGen(cap, avgH).map((g, m) => g * (i.ppa.op?.[m] ?? 1));
  const annualGen1 = mg.reduce((a, b) => a + b, 0);
  const baseSaveM = base * cap * peakR * (1 + FUND);
  const u1 = ppaUnitForYear(segOf(segs, 1), 1, ppaEsc);
  const mrows = mg.map((g, m) => {
    const su = saveUnit(SEASON[m]!, plan, table, adj);
    const pu = u1 === null ? su : u1;
    return { su, kepco: g * su, ppaCost: g * pu };
  });
  const years: PpaYear[] = [];
  let cumSaveD = 0, cumGen = 0, cumCo2 = 0, cumCarbon = 0, cumT = 0, sumKep = 0, sumPpa = 0;
  for (let y = 1; y <= 20; y++) {
    const df = Math.max(0, 1 - degR * (y - 1));
    const kf = Math.pow(1 + esc, y - 1);
    const seg = segOf(segs, y);
    const pu = ppaUnitForYear(seg, y, ppaEsc);
    let gen = 0, kep = 0, ppaAmt = 0;
    mrows.forEach((r, m) => {
      const g = mg[m]! * df;
      gen += g;
      const k = g * r.su * kf;
      kep += k;
      ppaAmt += pu === null ? k : g * pu;
    });
    const bSave = baseSaveM * 12 * kf;
    const saveD = kep - ppaAmt + bSave; // 전기요금 절감 (전력량 + 기본요금)
    const co2 = (gen / 1000) * co2f;
    const carbon = co2 * kau * Math.pow(1 + kauEsc, y - 1);
    const saveT = saveD + (ets ? carbon : 0); // 배출권 합산 절감 (할당업체일 때)
    cumSaveD += saveD; cumGen += gen; cumCo2 += co2; cumCarbon += carbon; cumT += saveT; sumKep += kep; sumPpa += ppaAmt;
    years.push({ y, seg: seg.idx, linked: seg.linked, ku: gen ? kep / gen : 0, pu: gen ? ppaAmt / gen : 0, gen, kep, ppaAmt, bSave, saveD, cumD: cumSaveD, co2, cumCo2, carbon, cumCarbon, saveT, cumT });
  }
  const avgSu = annualGen1 ? mrows.reduce((a, r) => a + r.kepco, 0) / annualGen1 : 0;
  return {
    mode: 'ppa', cap, plan, ver, esc, degR, baseSaveM, segs, ppaEsc, ets, kau, co2f, adj, table, mg, mrows, annualGen1, opDays: i.ppa.opDays ?? 365, years, cumSaveD, cumGen, cumCo2, cumCarbon, cumT,
    saveD1: years[0]!.saveD, avgSu, avgPu: cumGen ? sumPpa / cumGen : 0, avgKu: cumGen ? sumKep / cumGen : 0, firstFixed: years.find((r) => !r.linked) ?? null, sumKep, sumPpa,
  };
}

/**
 * 입력 화면에 없는 값 — 사업 검토 계산에 뒤에서 쓰는 기본값 · 고정값(2026-10-12 사용자 요청: 어디서 볼 수 있게).
 * 입력 화면 [기본값 보기] 와 검토서 '기본값' 표가 같은 목록을 쓴다. [이름, 값, 어디서 관리]
 */
export function hiddenDefaultsOf(i: SimInput): [string, string, string][] {
  const self = i.mode === 'self';
  const ver = self ? i.self.ver : i.ppa.ver;
  const t = tableOf(i, ver);
  const hr = (v: number) => `${Math.round(v * 240) / 10}시간`;
  const share = (k: number) => `경부하 ${hr(t.share[k]!.light)} · 중간부하 ${hr(t.share[k]!.mid)} · 최대부하 ${hr(t.share[k]!.peak)}`;
  const adj = adjOf(i);
  const common: [string, string, string][] = [
    ['기후환경요금 · 연료비조정요금', `${adj.climate} · ${adj.fuel} 원/kWh`, '관리 › 에너지 설정'],
    ['전력산업기반기금', FUND_LABEL, '고정'],
    ['태양광 시간대 비중', `여름 · 봄가을 ${share(0)} / 겨울 ${share(2)}`, '관리 › 에너지 설정 요금표'],
    ['월별 발전 배분', '월별 일조시간 표로 1년 발전량을 달마다 나눔', '고정 (원본 시뮬레이터)'],
    ['전기 사용량', '발전량 전부를 기업이 직접 쓴다고 봄(사용량 입력 없음)', '고정'],
    ['계약 · 분석 기간', '20년', '고정'],
    ['한전요금 실적 CAGR 시나리오', '연도별 한전 요금표 평균 전력량요금의 연평균 상승률', '관리 › 에너지 설정 한전 요금표 (자동)'],
  ];
  if (self) {
    return [
      ['요금제 · 요금 기준', `${PLAN_LABEL[i.self.plan]} · ${t.label || VER_LABEL[ver]}`, '기본값'],
      ['기본요금 (kW당)', `${t[i.self.plan].base.toLocaleString('ko-KR')} 원`, '요금표'],
      ['기본요금 피크감축 반영률', `${i.self.peakR}%`, '기본값'],
      ['가동일', '365일 (자가소비는 쉬는 날에도 가동)', '고정'],
      ...common,
    ];
  }
  return [
    ['비교 요금제 · 요금 기준', `${PLAN_LABEL[i.ppa.plan]} · ${t.label || VER_LABEL[ver]}`, '기본값'],
    ['기본요금 (kW당)', `${t[i.ppa.plan].base.toLocaleString('ko-KR')} 원`, '요금표'],
    ['기본요금 피크감축 반영률', `${i.ppa.peakR}%`, '기본값'],
    ['가동일 (쉬는 날 인버터 OFF)', i.ppa.opDays ? `${i.ppa.opDays}일 / ${i.ppa.opYear && i.ppa.opYear % 4 === 0 ? 366 : 365}일 (${i.ppa.opYear}년 달력)` : '365일', '관리 › 에너지 설정'],
    ...common,
  ];
}

export const escInput = (i: SimInput) => (i.mode === 'self' ? i.self.esc : i.ppa.esc) / 100;
export const SCEN_COLOR = ['#94a3b8', '#3b82f6', '#10b981'];
/** 한전요금 시나리오 — 동결 0% / 입력값 / 실적 CAGR(관리 › 에너지 설정 연도별 한전 요금표에서 자동 계산) */
export function scenarios(i: SimInput, cagr = CAGR) {
  const e = escInput(i);
  return [
    { e: 0, name: '한전요금 동결 (0%)', R: calc(i, 0) },
    { e, name: `상승분 반영 · 입력값 (${(e * 100).toFixed(1)}%)`, R: calc(i, e) },
    { e: cagr, name: `실적 CAGR (${(cagr * 100).toFixed(2)}%)`, R: calc(i, cagr) },
  ];
}
/** 민감도 — 입력값 위아래 1%p */
export const SENS_STEP = 0.01;
export const SENS_COLOR = ['#94a3b8', '#f59e0b', '#2563eb', '#7c3aed', '#10b981'];
/** 민감도 시나리오 — 동결 · 입력값 −1%p · 입력값 · 입력값 +1%p · 실적 CAGR */
export function sensitivity(i: SimInput, cagr = CAGR) {
  const e = escInput(i);
  const p = (v: number) => `${(v * 100).toFixed(1)}%`;
  const lo = Math.max(0, e - SENS_STEP);
  return [
    { input: false, e: 0, name: '한전요금 동결 (0%)', R: calc(i, 0) },
    { input: false, e: lo, name: `입력값 −1%p (${p(lo)})`, R: calc(i, lo) },
    { input: true, e, name: `입력값 (${p(e)})`, R: calc(i, e) },
    { input: false, e: e + SENS_STEP, name: `입력값 +1%p (${p(e + SENS_STEP)})`, R: calc(i, e + SENS_STEP) },
    { input: false, e: cagr, name: `실적 CAGR (${(cagr * 100).toFixed(2)}%)`, R: calc(i, cagr) },
  ];
}
/** k 년차까지 누적 절감(원) — 자가소비 = 절감액, PPA = 전기요금(할당대상업체면 배출권 합산) */
export function cumSaveAt(R: SimResult, k: number) {
  if (R.mode === 'self') return R.years.slice(0, k).reduce((a, y) => a + y.save, 0);
  const y = R.years[k - 1]!;
  return R.ets ? y.cumT : y.cumD;
}

/** 선택 연차의 월별 상세 */
export function monthlyFor(R: SimResult, y: number) {
  const df = Math.max(0, 1 - R.degR * (y - 1));
  const ef = Math.pow(1 + R.esc, y - 1);
  if (R.mode === 'self') {
    return R.mrows.map((r, m) => {
      const g = R.mg[m]! * df;
      const self = Math.min(g, R.usage);
      const eSave = self * r.su * ef;
      const bSave = R.baseSaveM * ef;
      return { g, self, su: r.su * ef, pu: 0, kepco: 0, ppaCost: 0, eSave, bSave, save: eSave + bSave };
    });
  }
  const seg = segOf(R.segs, y);
  const pu = ppaUnitForYear(seg, y, R.ppaEsc);
  return R.mrows.map((r, m) => {
    const g = R.mg[m]! * df;
    const kepco = g * r.su * ef;
    const ppaCost = pu === null ? kepco : g * pu;
    const bSave = R.baseSaveM * ef;
    return { g, self: g, su: r.su * ef, pu: g ? ppaCost / g : 0, kepco, ppaCost, eSave: 0, bSave, save: kepco - ppaCost + bSave };
  });
}
export const segOfYear = (R: PpaResult, y: number) => segOf(R.segs, y);

/* ── 표기 ── */
export const F = (n: number) => Math.round(n).toLocaleString('ko-KR');
export const F1 = (n: number) => n.toLocaleString('ko-KR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
export const F2 = (n: number) => n.toLocaleString('ko-KR', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
export const EOK = (n: number) => (n / 1e8).toLocaleString('ko-KR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
