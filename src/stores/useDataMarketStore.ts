/**
 * 데이터 마켓플레이스(WBS 3.3) POC 스토어 — 내 정보를 판다.
 * 기업이 판매에 동의하면 그 기업의 데이터가 바로 상품으로 공개된다(등록 · 승인 없음). 동의 = 등록.
 * 상품은 기업별 태양광 발전량 하나 — 계산한 값(배출량 · 탄소 감축 · 소나무 등)이 아니라 발전 정보 그대로.
 * 탄소 · 온실가스 · 소나무 환산은 사는 쪽이 각자 계산식으로 한다.
 * 제공은 모두 API(토큰) + CSV 다운로드. 가격은 모두 월 1,000원.
 * 브라우저 localStorage 에 저장(데모). 시드가 바뀌면 SEED_VERSION 을 올린다.
 */
import { useEffect } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ssrSafeStorage } from '@/lib/ssr-storage';
import { demoCompany } from '@/data/companies';
import { DM_CONSENT_SEED, DM_SELLER_SEED, DM_TRADE_SEED } from '@/data/data-market';
import { ppaDayStatus, unitMonthDays } from '@/lib/generation';
import { useTradingPocStore } from '@/stores/useTradingPocStore';
import type { PlantContractKind } from '@/types/monitoring';
import { offAt, weekdayOf, WEEKDAY } from '@/lib/op-calendar';

export const DM_SEED_VERSION = 20; // 20 — 2026-12-01 용인금속 304.64 kW. 19 — 2026-11-30 발전 정보는 통합관제 발전량(lib/generation)에서. 18 — 18 — 2026-11-30 용인금속 304 kW. 17 — 17 — 판매 중지 예약 기업을 태성산업에서 용인금속으로(2026-11-16 사용자). 16 — 판매 중지 · 이용 취소는 금월 말일까지(태성산업 판매 중지 예약, 한길 이용 취소 예약). 15 — 한일튜브 자가소비 · PPA 데이터 따로(설비 · 인버터가 따로), PPA 는 운전 칸

export const DATA_KINDS = ['태양광 발전량'] as const;
export type DataKind = (typeof DATA_KINDS)[number];
/** 가격 방식 — 월 이용료 / 1회 구매 */
export type PriceType = 'MONTHLY' | 'ONCE';
export const PRICE_TYPE_LABEL: Record<PriceType, string> = {
  MONTHLY: '월 이용료',
  ONCE: '1회 구매',
};
export const DM_PRICE = 1_000;
/** 플랫폼 수수료율 — 이용 기업에게 받은 금액에서 떼고 제공 기업에게 넘긴다. 아직 정하지 않아 0 */
export const DM_FEE_RATE = 0;

/** 지금 날짜(데모 기준) · 금월 · 마지막으로 끝난 달 */
export const DM_TODAY = '2026-10-02';
export const THIS_MONTH = DM_TODAY.slice(0, 7);
const LAST_MONTH = '2026-09';
const PERIOD_FROM = '2025-03';
/* ── 판매 데이터 단위 — 설비(계약) 하나 = 데이터 하나. 설비 · 인버터가 따로라 한일튜브는 자가소비 · PPA 둘(2026-10-15).
 *  id = 데이터 단위 id(기업 id 와 같거나, 한일튜브 PPA 는 8), companyId = 제공 기업 ── */
export interface SellerCompany {
  id: number;
  /** 제공 기업 — 없으면 id 와 같다 */
  companyId?: number;
  name: string;
  /** 계약 유형 — 한 기업에 설비가 둘일 때만(자가소비 / PPA) */
  unit?: '자가소비' | 'PPA';
  /** 태양광 설비 용량(kW) — 그 설비 하나 */
  solarKw: number;
  /** 데이터 시작 달 = 전력거래 계약 시작 달(PERIOD_FROM 보다 늦을 때만). 온실가스 배출원과 같은 범위 */
  from?: string;
  /** 발전소 번호 — 새 계약으로 생긴 단위만(시드 단위는 기업 기준표에서 찾는다) */
  plantId?: number;
}
export const DM_SELLERS: SellerCompany[] = DM_SELLER_SEED;
/**
 * 판매 단위 전부 = 시드 + 새 계약. 전력거래에서 승인된 계약 가운데 시드 단위에 없는 것(화면에서 새로 승인된 계약 · 미포테크)은 계약 하나가 데이터 하나로 생긴다.
 * 데이터 기간(LAST_MONTH)이 계약 시작 달보다 앞이면 아직 팔 데이터가 없어 나오지 않는다 — 계약이 시작해 발전 데이터가 쌓인 달부터 나온다.
 */
export function dmSellers(): SellerCompany[] {
  const covered = (companyId: number, ppa: boolean) => DM_SELLER_SEED.some((x) => companyOfSeller(x) === companyId && (x.unit ? (x.unit === 'PPA') === ppa : true));
  const extra = useTradingPocStore
    .getState()
    .contracts.filter((k) => k.status === 'ACTIVE' && k.plantId != null && !covered(k.consumerCompanyId, k.kind === 'ONSITE'))
    .map((k): SellerCompany => ({
      id: 1000 + k.id,
      companyId: k.consumerCompanyId,
      name: k.consumerCompanyName,
      ...(k.kind === 'ONSITE' ? { unit: 'PPA' as const } : {}),
      solarKw: k.capacityKw,
      from: k.startDate.slice(0, 7),
      plantId: k.plantId,
    }))
    .filter((x) => (x.from ?? PERIOD_FROM) <= LAST_MONTH);
  return [...DM_SELLER_SEED, ...extra];
}
/** 제공 기업 id */
export const companyOfSeller = (c: SellerCompany) => c.companyId ?? c.id;
/** PPA 운전 — 기본 규칙(주말 · 공휴일 OFF, 매일 10:00 ~ 17:00 운전)으로 시간마다 꺼졌는지. PPA 설비만 */
const ppaDay = ppaDayStatus;
/** 운전 칸 글자 — ON / OFF(사유) */
export function runText(date: string, hour?: number): string {
  const d = ppaDay(date);
  if (!d.on) return `OFF · ${d.reason === '요일 OFF' ? `${WEEKDAY[weekdayOf(date)]}요일` : d.reason}`;
  if (hour === undefined) return d.run ? `ON ${d.run.from}~${d.run.to}` : 'ON';
  return offAt(d, `${String(hour).padStart(2, '0')}:00`) ? 'OFF · 설정' : 'ON';
}

/** 판매 동의 — 데이터 단위(설비) × 종류. 있으면 공개 중 */
export interface Consent {
  /** 데이터 단위 id(DM_SELLERS.id) */
  sellerId: number;
  kind: DataKind;
  consentedAt: string;
  /** 판매 중지 예약 — 그 달 말일. 이날까지 판매, 다음 날 목록에서 내려간다 */
  endsAt?: string;
}

/** 상품 — 동의에서 만들어진다(따로 저장하지 않는다) */
export interface Dataset {
  id: number;
  name: string;
  kind: DataKind;
  periodFrom: string;
  periodTo: string;
  description: string;
  /** 데이터 단위(설비) — DM_SELLERS.id */
  sellerId: number;
  /** 계약 유형 — 한 기업에 설비가 둘일 때만 */
  unit?: '자가소비' | 'PPA';
  ownerCompanyId: number;
  ownerCompanyName: string;
  priceType: PriceType;
  price: number;
  /** 공개 중 — 판매 동의(종료 예정 포함) */
  onSale: boolean;
  /** 공개일 */
  consentedAt?: string;
  /** 판매 종료 예정일 — 판매 중지를 예약하면 그 달 말일. 이때부터 새 신청은 받지 않는다 */
  endsAt?: string;
}

/** 거래 — 신청하면 바로 성립하고 토큰이 발급된다. 이용 취소하면 토큰을 더 쓸 수 없다 */
export interface DataTrade {
  id: number;
  datasetId: number;
  datasetName: string;
  sellerCompanyId: number;
  sellerCompanyName: string;
  buyerCompanyId: number;
  buyerCompanyName: string;
  priceType: PriceType;
  price: number;
  startedAt: string;
  token: string;
  tokenUpdatedAt: string;
  /** 이용 취소를 누른 날 */
  cancelledAt?: string;
  /** 이용 종료일 — 이용 취소 · 판매 중지를 한 달 말일. 월 이용료라 그날까지 쓴다 */
  endsAt?: string;
  /** 누가 끝냈나 — 사는 쪽 이용 취소 / 파는 쪽 판매 중지 */
  endBy?: 'buyer' | 'seller';
}

const tokenOf = (seed: number) => {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let x = seed * 2654435761;
  let out = '';
  for (let i = 0; i < 40; i++) {
    x = (x * 1103515245 + 12345) % 2147483648;
    out += chars[x % chars.length];
  }
  return `ue.${out}`;
};
const randomToken = () => tokenOf(Math.floor(Math.random() * 1_000_000) + 1000);
const nowIso = () => new Date().toISOString().slice(0, 19);

/* ── 발전 정보 — 통합관제 발전량(src/lib/generation.ts)을 그대로 가져온다. 여기서 발전량을 다시 계산하지 않는다(2026-11-30 사용자).
 *  발전시간 = 발전량 ÷ 설비 용량(일조시간 아님) ── */
const r1 = (v: number) => Math.round(v * 10) / 10;

/** 2025-03 ~ 2026-09 */
function months(): { month: string; m: number; days: number; i: number }[] {
  const out: { month: string; m: number; days: number; i: number }[] = [];
  let [y = 2025, m = 3] = PERIOD_FROM.split('-').map(Number);
  for (let i = 0; ; i++) {
    const month = `${y}-${String(m).padStart(2, '0')}`;
    if (month > LAST_MONTH) break;
    out.push({ month, m, days: new Date(Date.UTC(y, m, 0)).getUTCDate(), i });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}
/** 판매 단위의 발전소 · 계약 유형 — 통합관제 발전량에서 이 설비 몫을 꺼낼 때 쓴다 */
const plantOfSeller = (c: SellerCompany) => c.plantId ?? demoCompany(companyOfSeller(c)).plantId;
const kindOfSeller = (c: SellerCompany): PlantContractKind => (c.unit === 'PPA' ? 'ONSITE' : 'SELF_CONSUMPTION');

/** 달마다 발전시간 · 발전량 — 통합관제 발전량의 그 설비 몫. 온실가스 감축량 · 청구서 사용량과 같은 값.
 *  PPA 설비는 꺼진 시간(주말 · 공휴일 · 10:00 ~ 17:00 밖)이 0 */
export function generationOf(c: SellerCompany): { month: string; hours: number; kwh: number; opDays?: number }[] {
  return months()
    .filter(({ month }) => !c.from || month >= c.from)
    .map(({ month, days }) => {
      const ds = unitMonthDays(plantOfSeller(c), c.solarKw, kindOfSeller(c), month);
      const kwh = ds.reduce((a, x) => a + x.kwh, 0);
      return { month, hours: r1(kwh / c.solarKw / days), kwh, ...(c.unit === 'PPA' ? { opDays: ds.filter((x) => x.run).length } : {}) };
    });
}
/* ── 상품 — 기업 × 종류. id = 기업 id × 10 + 종류 번호 ── */
const kindNo = (k: DataKind) => DATA_KINDS.indexOf(k) + 1;
function describe(c: SellerCompany): string {
  return `${c.name}${c.unit ? ` ${c.unit}` : ''} 태양광 ${c.solarKw} kW 시간별 발전량(kWh)`;
}

/* ── 시간별 · 날마다 발전량 — 수집 단위. 통합관제 시간별 발전량의 그 설비 몫(합 = 그 날 · 그 달 발전량) ── */
export interface DayGen {
  date: string;
  kwh: number;
  /** 그 날 발전시간 = 발전량 ÷ 설비 용량 */
  hours: number;
  /** 0시 ~ 23시 발전량(kWh, 소수 1자리) */
  hourly: number[];
  /** PPA 운전한 날인지 — PPA 설비만 */
  run?: boolean;
}
/** 기간 전체 날마다 발전량 — 기업마다 한 번만 계산 */
const dayCache = new Map<number, DayGen[]>();
export function dailyOf(companyId: number): DayGen[] {
  const hit = dayCache.get(companyId);
  if (hit) return hit;
  const c = dmSellers().find((x) => x.id === companyId);
  if (!c) return [];
  const out = months()
    .filter(({ month }) => !c.from || month >= c.from)
    .flatMap(({ month }) => unitMonthDays(plantOfSeller(c), c.solarKw, kindOfSeller(c), month))
    .map((d): DayGen => ({ date: d.date, kwh: d.kwh, hours: r1(d.kwh / c.solarKw), hourly: d.hourly, ...(d.run === undefined ? {} : { run: d.run }) }));
  dayCache.set(companyId, out);
  return out;
}

/** 그 달 날수 */
const daysIn = (month: string) => {
  const [y = 2025, m = 1] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};
/** 기업 데이터 시작 달 */
const fromOf = (c: SellerCompany) => (c.from && c.from > PERIOD_FROM ? c.from : PERIOD_FROM);

export function productsOf(consents: Consent[]): Dataset[] {
  const base = {
    periodTo: LAST_MONTH,
    priceType: 'MONTHLY' as PriceType,
    price: DM_PRICE,
  };
  return dmSellers().flatMap((c) =>
    DATA_KINDS.map((kind) => {
      // 종료일이 지난 판매 중지는 동의가 없는 것과 같다
      const consent = consents.find((x) => x.sellerId === c.id && x.kind === kind && !(x.endsAt && x.endsAt < DM_TODAY));
      return {
        ...base,
        periodFrom: fromOf(c),
        id: c.id * 10 + kindNo(kind),
        name: `${c.name}${c.unit ? ` ${c.unit}` : ''} ${kind}`,
        kind,
        description: describe(c),
        sellerId: c.id,
        unit: c.unit,
        ownerCompanyId: companyOfSeller(c),
        ownerCompanyName: c.name,
        onSale: !!consent,
        consentedAt: consent?.consentedAt,
        endsAt: consent?.endsAt,
      };
    }),
  );
}

/** 수집 주기 · 데이터 항목 — 모든 데이터가 같다 */
export const DATA_INTERVAL = '시간별';
export const DATA_ITEMS = '시간·일·월별 발전량 (kWh)';
/** 데이터 항목 — PPA 는 운전(ON / OFF) 칸이 더 있다 */
export const itemsOf = (d: Pick<Dataset, 'unit'>) => (d.unit === 'PPA' ? `${DATA_ITEMS} · 운전` : DATA_ITEMS);
/** 보기 단위 */
export type SheetUnit = 'hour' | 'day' | 'month';
export const UNIT_LABEL: Record<SheetUnit, string> = { hour: '시간별', day: '일별', month: '월별' };

/** 데이터 요약 — 상세 위 칸. 월별 표(generationOf)에서 계산해 표와 어긋나지 않게 */
export interface DataSummary {
  /** 설비 용량 — 그 설비 하나 */
  kwText: string;
  /** 기간 하루 평균 발전시간(h) — 날수 가중 */
  avgHours: number;
  /** 기간 누적 발전량(kWh) */
  totalKwh: number;
}
export function summaryOf(d: Pick<Dataset, 'sellerId'>): DataSummary | undefined {
  const c = dmSellers().find((x) => x.id === d.sellerId);
  if (!c) return undefined;
  const g = generationOf(c);
  const days = g.reduce((a, r) => a + daysIn(r.month), 0);
  const hourDays = g.reduce((a, r) => a + r.hours * daysIn(r.month), 0);
  const kw = c.solarKw.toFixed(2);
  return {
    kwText: `${kw} kW`,
    avgHours: days ? Math.round((hourDays / days) * 10) / 10 : 0,
    totalKwh: g.reduce((a, r) => a + r.kwh, 0),
  };
}

/** 표 — 칸 이름 · 줄. 첫 칸(월) 말고는 숫자, 오른쪽 정렬 */
export interface DataSheet {
  columns: { key: string; label: string; strong?: boolean }[];
  rows: Record<string, string | number>[];
}
const fmt1 = (v: number) =>
  v.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** 시간별 — 고른 날 하루 24줄 */
export function hourSheetOf(d: Pick<Dataset, 'sellerId' | 'unit'>, date: string): DataSheet {
  const g = dailyOf(d.sellerId).find((x) => x.date === date);
  const ppa = d.unit === 'PPA';
  return {
    columns: [
      { key: 'at', label: '일시' },
      ...(ppa ? [{ key: 'run', label: '운전' }] : []),
      { key: 'kwh', label: '발전량 (kWh)', strong: true },
    ],
    rows: (g?.hourly ?? []).map((v, h) => ({
      at: `${date} ${String(h).padStart(2, '0')}:00`,
      ...(ppa ? { run: runText(date, h) } : {}),
      kwh: fmt1(v),
    })),
  };
}
/** 일별 — 고른 달의 날마다 */
export function daySheetOf(d: Pick<Dataset, 'sellerId' | 'unit'>, month: string): DataSheet {
  const ppa = d.unit === 'PPA';
  return {
    columns: [
      { key: 'date', label: '날짜' },
      ...(ppa ? [{ key: 'run', label: '운전' }] : []),
      { key: 'hours', label: '발전시간 (h)' },
      { key: 'kwh', label: '발전량 (kWh)', strong: true },
    ],
    rows: dailyOf(d.sellerId)
      .filter((g) => g.date.startsWith(month))
      .map((g) => ({ date: g.date, ...(ppa ? { run: runText(g.date) } : {}), hours: fmt1(g.hours), kwh: g.kwh.toLocaleString('ko-KR') })),
  };
}
/** 시간별 전체 — CSV 내려받기(기간 전체, 한 시간 한 줄) */
export function hourlyCsvOf(d: Pick<Dataset, 'sellerId' | 'unit'>): string {
  const ppa = d.unit === 'PPA';
  const lines = dailyOf(d.sellerId).flatMap((g) =>
    g.hourly.map((v, h) => `${g.date} ${String(h).padStart(2, '0')}:00,${ppa ? `${runText(g.date, h)},` : ''}${v.toFixed(1)}`),
  );
  return [ppa ? '일시,운전,발전량 (kWh)' : '일시,발전량 (kWh)', ...lines].join('\n');
}
/** 데이터가 있는 날짜 · 달 */
export const dataDates = (sellerId: number) => dailyOf(sellerId).map((g) => g.date);
export const dataMonths = (sellerId: number) => {
  const c = dmSellers().find((x) => x.id === sellerId);
  return months()
    .map((m) => m.month)
    .filter((m) => !c?.from || m >= c.from);
};

/** 월별 — 기간 전체(2025-03 ~ 2026-09) */
export function sheetOf(d: Dataset): DataSheet {
  const c = dmSellers().find((x) => x.id === d.sellerId);
  if (!c) return { columns: [], rows: [] };
  const ppa = c.unit === 'PPA';
  return {
    columns: [
      { key: 'month', label: '월' },
      { key: 'kw', label: '설비 용량 (kW)' },
      ...(ppa ? [{ key: 'op', label: '운전일' }] : []),
      { key: 'hours', label: '하루 평균 발전시간 (h)' },
      { key: 'kwh', label: '발전량 (kWh)', strong: true },
    ],
    rows: generationOf(c).map((r) => ({
      month: r.month,
      kw: c.solarKw.toFixed(2),
      ...(ppa ? { op: `${r.opDays ?? 0}일` } : {}),
      hours: fmt1(r.hours),
      kwh: r.kwh.toLocaleString('ko-KR'),
    })),
  };
}

/** CSV — 표 그대로(천 단위 쉼표는 뺀다) */
export function csvOf(t: DataSheet): string {
  const esc = (v: string | number) => String(v).replace(/,/g, '');
  const head = t.columns.map((c) => c.label).join(',');
  const body = t.rows.map((r) => t.columns.map((c) => esc(r[c.key] ?? '')).join(','));
  return [head, ...body].join('\n');
}

/* ── 시드 — 동의 · 거래. 실제 기업 5곳 중 4곳 판매 중(데이터마다 이용 중 2곳)
 *  한길은 아직 동의 안 함 — 전기사용자 데모 계정으로 판매 동의(등록)를 직접 해 본다
 *  취소 섞임: 태성산업(한길 취소) · 건호이엔씨(태성산업 취소)
 *  사는 쪽: 한길 이용 중 2 + 취소 1(다시 신청 가능), 한일튜브(발전사업자 데모 계정 박발전) 이용 중 2 ── */
function seed(): { consents: Consent[]; trades: DataTrade[] } {
  const consents: Consent[] = DM_CONSENT_SEED.map((x) => ({ ...x }));
  const products = productsOf(consents);
  const by = (id: number) => products.find((d) => d.id === id)!;
  const t = (
    id: number,
    d: Dataset,
    buyer: [number, string],
    startedAt: string,
    cancelledAt?: string,
    end?: Pick<DataTrade, 'endsAt' | 'endBy'>,
  ): DataTrade => ({
    id,
    datasetId: d.id,
    datasetName: d.name,
    sellerCompanyId: d.ownerCompanyId,
    sellerCompanyName: d.ownerCompanyName,
    buyerCompanyId: buyer[0],
    buyerCompanyName: buyer[1],
    priceType: d.priceType,
    price: d.price,
    startedAt,
    token: tokenOf(id * 11),
    tokenUpdatedAt: startedAt,
    cancelledAt,
    ...end,
  });
  const trades: DataTrade[] = DM_TRADE_SEED.map((r) =>
    t(r.id, by(r.datasetId), [r.buyerCompanyId, demoCompany(r.buyerCompanyId).name], r.startedAt, r.cancelledAt, r.endsAt ? { endsAt: r.endsAt, endBy: r.endBy } : undefined),
  );
  return { consents, trades };
}

interface DataMarketState {
  version: number;
  consents: Consent[];
  trades: DataTrade[];
  /** 판매 동의 · 중지 — 동의하면 바로 공개, 중지는 금월 말일까지 판매(예약). 말일 전에 다시 켜면 예약 취소 */
  /** sellerId — 데이터 단위(설비) */
  setConsent: (sellerId: number, kind: DataKind, on: boolean) => void;
  apply: (d: Dataset, buyer: { id: number; name: string }) => DataTrade | undefined;
  refreshToken: (tradeId: number) => void;
  /** 이용 취소 — 구매 기업 또는 관리자. 금월 말일까지 쓰고 끝난다 */
  cancel: (tradeId: number) => void;
}

const nextId = (xs: { id: number }[]) => xs.reduce((m, x) => Math.max(m, x.id), 0) + 1;
const same = (x: Consent, sellerId: number, kind: DataKind) => x.sellerId === sellerId && x.kind === kind;

export const useDataMarketStore = create<DataMarketState>()(
  persist(
    (set, get) => ({
      version: DM_SEED_VERSION,
      ...seed(),
      setConsent: (sellerId, kind, on) =>
        set((s) => {
          const datasetId = sellerId * 10 + kindNo(kind);
          const cur = s.consents.find((x) => same(x, sellerId, kind) && !(x.endsAt && x.endsAt < DM_TODAY));
          const rest = s.consents.filter((x) => !same(x, sellerId, kind));
          if (on) {
            // 종료 예정이면 예약 취소 — 판매 중지로 끝날 예정이던 이용도 되살린다
            if (cur?.endsAt)
              return {
                consents: [...rest, { ...cur, endsAt: undefined }],
                trades: s.trades.map((t) =>
                  t.datasetId === datasetId && t.endBy === 'seller' && isActive(t) ? { ...t, endsAt: undefined, endBy: undefined } : t,
                ),
              };
            return { consents: [...rest, { sellerId, kind, consentedAt: nowIso() }] };
          }
          if (!cur) return {};
          // 판매 중지 예약 — 금월 말일까지 판매, 이용 중인 기업도 그날까지 쓰고 끝
          const endsAt = monthEndOf(DM_TODAY);
          return {
            consents: [...rest, { ...cur, endsAt }],
            trades: s.trades.map((t) =>
              t.datasetId === datasetId && isActive(t) && !endOf(t) ? { ...t, endsAt, endBy: 'seller' as const } : t,
            ),
          };
        }),
      apply: (d, buyer) => {
        // 판매 종료 예정이면 새 신청은 받지 않는다
        if (!d.onSale || d.endsAt) return undefined;
        const at = nowIso();
        const t: DataTrade = {
          id: nextId(get().trades),
          datasetId: d.id,
          datasetName: d.name,
          sellerCompanyId: d.ownerCompanyId,
          sellerCompanyName: d.ownerCompanyName,
          buyerCompanyId: buyer.id,
          buyerCompanyName: buyer.name,
          priceType: d.priceType,
          price: d.price,
          startedAt: at,
          token: randomToken(),
          tokenUpdatedAt: at,
        };
        set((s) => ({ trades: [t, ...s.trades] }));
        return t;
      },
      cancel: (tradeId) =>
        set((s) => ({
          trades: s.trades.map((t) =>
            t.id === tradeId && !endOf(t) ? { ...t, cancelledAt: nowIso(), endsAt: monthEndOf(DM_TODAY), endBy: 'buyer' as const } : t,
          ),
        })),
      refreshToken: (tradeId) =>
        set((s) => ({
          trades: s.trades.map((t) =>
            t.id === tradeId ? { ...t, token: randomToken(), tokenUpdatedAt: nowIso() } : t,
          ),
        })),
    }),
    {
      name: 'ulsan-data-market-poc',
      storage: createJSONStorage(() => ssrSafeStorage),
      skipHydration: true,
      partialize: (s) => ({ version: s.version, consents: s.consents, trades: s.trades }),
      // 시드 버전이 다르면 저장본을 버린다
      merge: (persisted, current) => {
        const p = persisted as Partial<DataMarketState> | undefined;
        if (!p || p.version !== DM_SEED_VERSION) return current;
        return { ...current, ...p };
      },
    },
  ),
);

/** 브라우저에서 저장본을 올린다 — 화면 최상단에서 한 번 */
export function useHydrateDataMarket() {
  useEffect(() => {
    void useDataMarketStore.persist.rehydrate();
  }, []);
}

/* ── 정산 — 제공 기업에 들어오는 돈. 월 이용료는 시작한 달부터 끝나는 달까지 매달 ── */
/** 그 달 말일 — 2026-10-02 → 2026-10-31 */
export function monthEndOf(day: string): string {
  const [y = 2026, m = 1] = day.slice(0, 7).split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
/** 이용 종료일 — 이용 취소 · 판매 중지를 한 달 말일(예전 저장본은 취소한 달 말일) */
export const endOf = (t: DataTrade) => t.endsAt ?? (t.cancelledAt ? monthEndOf(t.cancelledAt) : undefined);
/** 이용 중 — 종료 예정(금월 말일까지)도 이용 중 */
export const isActive = (t: DataTrade) => {
  const end = endOf(t);
  return !end || end >= DM_TODAY;
};
/** 종료 예정 — 이용 취소 · 판매 중지로 금월 말일에 끝난다 */
export const isEnding = (t: DataTrade) => !!endOf(t) && isActive(t);
/** 그 달에 돈을 내는 거래인지 — 시작한 달 ~ 끝나는 달 */
export const billedIn = (t: DataTrade, month: string) => {
  const end = endOf(t);
  return t.startedAt.slice(0, 7) <= month && (!end || end.slice(0, 7) >= month);
};

/** 2026-06 처럼 첫 거래 달부터 금월까지 */
export function monthsUntilNow(trades: DataTrade[]): string[] {
  const first = trades.map((t) => t.startedAt.slice(0, 7)).sort()[0];
  if (!first) return [];
  const out: string[] = [];
  let [y = 2026, m = 1] = first.split('-').map(Number);
  for (;;) {
    const p = `${y}-${String(m).padStart(2, '0')}`;
    if (p > THIS_MONTH) break;
    out.push(p);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

/** 정산 한 줄 — 이용 기업 × 이용한 달. 그 달 이용분은 익월 15일에 들어온다(다른 정산과 같은 익월 15일 확정) */
export interface SettleRow {
  key: string;
  /** 이용한 달 */
  period: string;
  /** 정산일 — 익월 15일 */
  payDate: string;
  trade: DataTrade;
  amount: number;
  /** 들어온 것(확정) — 아니면 예상 */
  confirmed: boolean;
}
export const payDateOf = (period: string) => {
  let [y = 2026, m = 1] = period.split('-').map(Number);
  m += 1;
  if (m > 12) {
    m = 1;
    y += 1;
  }
  return `${y}-${String(m).padStart(2, '0')}-15`;
};
/** 정산 내역 — 최근 달이 위 */
export function settleRows(trades: DataTrade[]): SettleRow[] {
  return monthsUntilNow(trades)
    .flatMap((period) =>
      trades
        .filter((t) => billedIn(t, period))
        .map((t) => {
          const payDate = payDateOf(period);
          return {
            key: `${t.id}-${period}`,
            period,
            payDate,
            trade: t,
            amount: t.price,
            confirmed: payDate <= DM_TODAY,
          };
        }),
    )
    .sort(
      (a, b) =>
        b.period.localeCompare(a.period) ||
        a.trade.buyerCompanyName.localeCompare(b.trade.buyerCompanyName, 'ko'),
    );
}

/* ── 사용량 — 토큰별 일별 API 호출 수(최근 30일, 데모 값) ── */
/** 최근 30일 호출 합계 */
export const usage30 = (t: DataTrade) => usageDays().reduce((a, d) => a + usageOf(t, d), 0);
/** 시작일 ~ 종료일 사이 날짜(양 끝 포함) */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  if (!from || !to || from > to) return out;
  const d = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (d <= end) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}
/** 고른 기간의 호출 합계 */
export const usageIn = (t: DataTrade, days: string[]) =>
  days.reduce((a, d) => a + usageOf(t, d), 0);
export function usageDays(days = 30): string[] {
  const end = new Date(`${DM_TODAY}T00:00:00Z`);
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(end);
    d.setUTCDate(end.getUTCDate() - (days - 1 - i));
    return d.toISOString().slice(0, 10);
  });
}
export function usageOf(t: DataTrade, day: string): number {
  if (day < t.startedAt.slice(0, 10)) return 0;
  // 종료일 다음 날부터는 호출할 수 없다
  const end = endOf(t);
  if (end && day > end) return 0;
  const n = Number(day.slice(8, 10));
  const wd = new Date(`${day}T00:00:00Z`).getUTCDay();
  const weekend = wd === 0 || wd === 6;
  const base = ((t.id * 37 + n * 13) % 40) + 20;
  return weekend ? Math.round(base * 0.3) : base;
}
