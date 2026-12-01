'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/useAuthStore';
import { getPersona, usePersonaOverride } from '@/lib/persona';
import { PpaOpInline, usePpaOffAt } from '@/components/features/monitoring/PpaSchedule';
import { inOffWindow, opRuleOf } from '@/lib/op-calendar';
import {
  ChevronRight,
  ChevronLeft,
  X,
  Plus,
} from 'lucide-react';
import { StatCard, StatsGrid } from '@/components/features';

import { RmsAreaLineChart } from '@/components/ui/Chart';
import { Select } from '@/components/ui/Select';
import { cn } from '@/lib/utils';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { useScopedPlants, usePlantsHistory } from '@/hooks/monitoring/useScopedPlants';
import { expandByContract, type ContractPlant } from '@/lib/contract-plants';
import { unitDay, unitMonthKwh } from '@/lib/generation';
import { useHydrateTradingPoc, useTradingPocStore } from '@/stores/useTradingPocStore';
import { CONTRACT_KIND, CONTRACT_KIND_LABEL, CONTRACT_KIND_ORDER } from '@/lib/design';
import type { PlantContractKind } from '@/types/monitoring';
import { useMyPlantIds } from '@/hooks/monitoring/useMyPlantFilter';
import { useEnergySettings } from '@/hooks/common/useSettings';
import * as monitoringApi from '@/api/monitoring';
import type { PlantHistoryPoint } from '@/api/monitoring/monitoring';
import { monitoringKeys } from '@/api/queryKeys';
import { ELEC_FACTOR } from '@/lib/constants/emission-factor';
import { facilityHourlyKw } from '@/lib/heat-plants';



// 시간/일/월 단위 토글 (lease/dashboard 패턴)
type TimeUnit = 'hour' | 'day' | 'month';
const TIME_UNIT_OPTIONS: { value: TimeUnit; label: string }[] = [
  { value: 'hour', label: '시간' },
  { value: 'day', label: '일' },
  { value: 'month', label: '월' },
];

/** 예상 발전량 — 설비 용량 × 표준 일사 곡선. 시간 단위는 kW, 일/월 단위는 kWh(일 3.4h 등가 가동 기준) */
function withForecast(
  rows: Array<Record<string, unknown> & { x: string }>,
  tu: TimeUnit,
  capacityKw: number,
  /** 태양광이 아닌 설비(연료전지 · ORC · EV 충전설비) — 해 높이 곡선이 아니라 그 설비의 식으로(lib/heat-plants). 전에는 연료전지에도 낮에만 솟는 선이 그려졌다(2026-12-01) */
  own?: { type: string; date: string; month: string; year: number },
) {
  const peak = capacityKw * 0.9; // 표준 일사 기준 피크 — 실측(기상 감쇠 반영)보다 완만하게 높음
  const p2 = (n: number) => String(n).padStart(2, '0');
  const dayKwh = (date: string) => facilityHourlyKw(own!.type, date).reduce((a, v) => a + v, 0);
  const monthKwh = (ym: string) => {
    const [y = 2026, m = 1] = ym.split('-').map(Number);
    const days = new Date(y, m, 0).getDate();
    let s = 0;
    for (let d = 1; d <= days; d++) s += dayKwh(`${ym}-${p2(d)}`);
    return s;
  };
  const ownHours = own && tu === 'hour' ? facilityHourlyKw(own.type, own.date) : [];
  return rows.map((row, i) => {
    let forecast: number;
    if (own) {
      forecast =
        tu === 'hour' ? (ownHours[Number(String(row.x).slice(0, 2))] ?? 0) : tu === 'day' ? dayKwh(`${own.month}-${p2(i + 1)}`) : monthKwh(`${own.year}-${p2(i + 1)}`);
    } else if (tu === 'hour') {
      // 해 있는 시간 07~19시 곡선 — 13시 최대, 17시 최대의 절반(설비 329.6 kW 면 10시 약 210, 17시 약 150). 2026-10-14 사용자 확인
      const hour = Number(String(row.x).slice(0, 2));
      const RISE = 7;
      const SET = 19;
      const sun = hour > RISE && hour < SET ? Math.sin(((hour - RISE) / (SET - RISE)) * Math.PI) : 0;
      forecast = Math.round(peak * sun * 10) / 10;
    } else if (tu === 'day') {
      // 일별: 3.4h 등가 가동 ± 완만한 기상 변동
      forecast = Math.round(capacityKw * 3.4 * (1 + Math.sin(i / 2.7) * 0.12));
    } else {
      // 월별: 계절 계수(여름 높고 겨울 낮음) × 30일
      const season = 1 + Math.sin(((i + 1 - 3) / 12) * Math.PI * 2) * 0.22;
      forecast = Math.round(capacityKw * 3.4 * 30 * season);
    }
    return { ...row, forecast };
  });
}

const DEFAULT_CO2_EMISSION_FACTOR = ELEC_FACTOR; // 관리 › 에너지 설정 값이 없을 때만
const EMPTY_IDS: number[] = [];
const PLANT_COLORS = ['#3B82F6', '#8B5CF6', '#EC4899', '#14B8A6', '#F97316', '#EAB308'] as const;
const shortPlantName = (name: string) => name.replace(/^울산\s*/, '');

/** 시간대별(금일) 발전량 행 — 이력이 없으면 빈 배열(가짜 값 금지) */
function buildHourlyGenData(history: any[] | undefined): { x: string; generation: number }[] {
  if (!history || !Array.isArray(history) || history.length === 0) return [];
  return history.map((h) => ({ x: h.time ? h.time.slice(11, 16) : '', generation: h.acPower ?? h.dcPower ?? 0 }));
}

const GEN_SERIES = [
  { id: 'generation', label: '현재 발전량', color: '#10B981' },
  { id: 'forecast', label: '예상 발전량', color: '#F59E0B' },
] as const;
type GenSeriesId = (typeof GEN_SERIES)[number]['id'];

const CO2_LINES = [{ id: 'hanil', label: '전체', color: '#10B981' }] as const;

type Co2Unit = 'day' | 'month';
const CO2_UNIT_OPTIONS: { value: Co2Unit; label: string }[] = [
  { value: 'day', label: '일' },
  { value: 'month', label: '월' },
];

const toTonWith = (kwh: number, factor: number) => Math.round((kwh * factor) / 10) / 100;

function buildDailyGenData(history: any[] | undefined, month: string) {
  const today = new Date().toISOString().slice(0, 10);
  const byDate = new Map<string, number>();
  if (history && Array.isArray(history)) {
    for (const h of history) {
      const dateKey = h.time ? h.time.slice(0, 10) : '';
      if (!dateKey || dateKey > today) continue;
      const cur = byDate.get(dateKey) ?? 0;
      byDate.set(dateKey, Math.max(cur, h.dailyEnergy ?? 0));
    }
  }
  const [y = 0, m = 1] = month.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  // 축은 늘 1일~말일 전부, 아직 오지 않은 날은 값 없이 둔다(선이 거기서 멈춤)
  const lastDay = month > today.slice(0, 7) ? 0 : month === today.slice(0, 7) ? Number(today.slice(8, 10)) : daysInMonth;
  return Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    const dateKey = `${month}-${String(day).padStart(2, '0')}`;
    return day <= lastDay ? { x: `${day}일`, generation: byDate.get(dateKey) ?? 0 } : { x: `${day}일` };
  });
}

function buildMonthlyGenData(history: any[] | undefined, year: number) {
  const today = new Date();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth() + 1;
  const todayStr = today.toISOString().slice(0, 10);

  const byMonth = new Map<string, number>();
  if (history && Array.isArray(history)) {
    const byDate = new Map<string, number>();
    for (const h of history) {
      const dateKey = h.time ? h.time.slice(0, 10) : '';
      if (!dateKey || dateKey > todayStr) continue;
      const cur = byDate.get(dateKey) ?? 0;
      byDate.set(dateKey, Math.max(cur, h.dailyEnergy ?? 0));
    }
    for (const [date, kwh] of byDate) {
      const m = date.slice(0, 7);
      byMonth.set(m, (byMonth.get(m) ?? 0) + kwh);
    }
  }
  // 축은 늘 1~12월 전부, 아직 오지 않은 달은 값 없이 둔다
  const lastMonth = year > currentYear ? 0 : year === currentYear ? currentMonth : 12;
  return Array.from({ length: 12 }, (_, i) => {
    const m = `${year}-${String(i + 1).padStart(2, '0')}`;
    return i < lastMonth ? { x: `${i + 1}월`, generation: Math.round(byMonth.get(m) ?? 0) } : { x: `${i + 1}월` };
  });
}

interface YearEnergy {
  /** 1월~12월 발전량(kWh) */
  months: number[];
  total: number;
  /** 'MM' → 1일~31일 발전량(kWh) */
  days: Record<string, number[]>;
}

/** 시간별 이력 → 일별 최대 dailyEnergy → 월별 합. 해당 연도·금일까지만 센다 */
function sumByMonth(history: PlantHistoryPoint[] | undefined, year: number, todayStr: string): YearEnergy {
  const months = Array<number>(12).fill(0);
  const days: Record<string, number[]> = {};
  if (!history || history.length === 0) return { months, total: 0, days };
  const byDate = new Map<string, number>();
  for (const h of history) {
    const dateKey = h.time ? h.time.slice(0, 10) : '';
    if (!dateKey || dateKey > todayStr || Number(dateKey.slice(0, 4)) !== year) continue;
    byDate.set(dateKey, Math.max(byDate.get(dateKey) ?? 0, h.dailyEnergy ?? 0));
  }
  let total = 0;
  for (const [date, kwh] of byDate) {
    const m = Number(date.slice(5, 7)) - 1;
    months[m] = (months[m] ?? 0) + kwh;
    total += kwh;
    const mm = date.slice(5, 7);
    const dayArr = days[mm] ?? (days[mm] = Array<number>(31).fill(0));
    dayArr[Number(date.slice(8, 10)) - 1] = kwh;
  }
  return { months, total, days };
}


/** 여러 발전소 × 여러 해 — 발전소별·연도별 발전량 (CO₂ 저감 차트·카드용) */
function usePlantsYearlyEnergy(plantIds: number[], years: number[], todayStr: string) {
  const pairs = plantIds.flatMap((id) => years.map((y) => ({ id, y })));
  const results = useQueries({
    queries: pairs.map(({ id, y }) => ({
      queryKey: monitoringKeys.plantHistory(id, `${y}-01-01`, `${y}-12-31`),
      queryFn: () => monitoringApi.getPlantHistory(id, `${y}-01-01`, `${y}-12-31`),
      staleTime: 5 * 60_000,
      enabled: id > 0,
    })),
  });
  const dataKey = results.map((r) => (r.data ? r.data.length : -1)).join(',');
  return useMemo(() => {
    const out: Record<number, Record<number, YearEnergy>> = {};
    pairs.forEach(({ id, y }, i) => {
      (out[id] ??= {})[y] = sumByMonth(results[i]?.data, y, todayStr);
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataKey, plantIds.join(','), years.join(','), todayStr]);
}

/** 설비 용량 — 1,000 을 넘어도 kW 그대로(1,004.96 kW, 2026-11-30 사용자). 발전량은 1,000 이상이면 MWh */
const fmtKw = (v: number) => `${v.toLocaleString('ko-KR', { maximumFractionDigits: 2 })} kW`;
const fmtWon = (v: number) => (v > 0 ? `${Math.round(v).toLocaleString('ko-KR')} 원` : '- 원'); // 1원 단위 그대로
// 금일은 kWh 그대로 (하루치를 MWh 로 보이지 않게)
const fmtKwhDay = (v: number) => (v <= 0 ? '- kWh' : `${Math.round(v).toLocaleString('ko-KR')} kWh`);
const fmtKwh = (v: number) =>
  v <= 0
    ? '- kWh'
    : v >= 1000
      ? `${(v / 1000).toLocaleString('ko-KR', { maximumFractionDigits: 2 })} MWh`
      : `${v.toLocaleString('ko-KR', { maximumFractionDigits: 1 })} kWh`;

export default function DashboardPage() {

  const { data: energySettings } = useEnergySettings();
  const co2Factor = energySettings?.CO2_EMISSION_FACTOR
    ? Number(energySettings.CO2_EMISSION_FACTOR)
    : DEFAULT_CO2_EMISSION_FACTOR;

  // 칩 X/Plus 토글 — 클릭으로 차트 라인 표시/숨김
  // 발전소 발전·공급 시리즈 토글 (현재/예상 발전량)
  const [hiddenGenSeries, setHiddenGenSeries] = useState<Set<GenSeriesId>>(new Set());
  const toggleGenSeries = (id: GenSeriesId) => {
    setHiddenGenSeries((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // 시간/일/월 + < 날짜 > picker
  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const todayMonth = useMemo(() => todayStr.slice(0, 7), [todayStr]);
  const todayYear = useMemo(() => new Date().getFullYear(), []);
  const [genCtl, setGenCtl] = useState<{ tu: TimeUnit; date: string; month: string; year: number }>({
    tu: 'hour',
    date: todayStr,
    month: todayMonth,
    year: todayYear,
  });

  // CO₂ 저감량 토글 + 단위 (일/월/년)
  const [co2Unit, setCo2Unit] = useState<Co2Unit>('day');

  const user = useAuthStore((s) => s.user);
  const personaOverride = usePersonaOverride((s) => s.override);
  const persona = personaOverride ?? getPersona(user);
  const isAdmin = persona === 'admin';
  const isConsumer = persona === 'consumer';

  const { hasPlants } = useMyPlantIds();
  // 역할별 범위: 관리자=전체, 발전사업자·전기사용자=자사 계약 발전소
  const { plants: scopedPlants } = useScopedPlants();
  // 발전소별 칩·계열은 계약 단위 — 한일튜브(자가소비)·한일튜브(PPA). 이력은 발전소 것에 계약 몫(share)을 곱한다
  const allContractPlants = useMemo(() => expandByContract(scopedPlants), [scopedPlants]);

  const activePlants = scopedPlants; // 관리자는 전체 합산, 발전사업자·전기사용자는 자사 범위
  const scopedIds = useMemo(() => activePlants.map((p) => p.plantId), [activePlants]);
  // 계약 유형이 둘(자가소비 · PPA)이면 한 화면에 섞지 않고 골라서 본다 — 계약마다 주체가 다르다.
  // 관리자(SPC)도 같다. 관리자는 PPA(플랫폼이 보유한 설비)가 처음, 그 밖은 자가소비가 처음
  // PPA 가 있으면 PPA 가 먼저(셀렉트 순서 · 처음 보이는 유형)
  const kindChoices = useMemo(
    () => [...CONTRACT_KIND_ORDER].reverse().filter((k) => allContractPlants.some((p) => p.contractKind === k)),
    [allContractPlants],
  );
  const multiKind = kindChoices.length > 1;
  const [kindPick, setKindSel] = useState<PlantContractKind | null>(null);
  const kindSel: PlantContractKind = kindPick ?? (kindChoices.includes('ONSITE') ? 'ONSITE' : 'SELF_CONSUMPTION');
  const pickedContracts = useMemo(
    () => (multiKind ? allContractPlants.filter((p) => p.contractKind === kindSel) : allContractPlants),
    [multiKind, allContractPlants, kindSel],
  );
  // 관리자: 발전소 발전·공급 · CO₂ 에서 기업(계약 발전소) 하나를 고른다 — 전체 계약, 한일튜브는 한일튜브(자가소비) · 한일튜브(PPA)로 나눠서
  //        (계약 유형 셀렉트를 제목 줄에 두지 않는다. 고르는 곳은 이 셀렉트 하나)
  // 관리자 대시보드는 계약 설비만 다룬다 — 위 네 칸이 계약 설비의 합이라, 계약 없는 설비(연료전지 · ORC · EV 충전설비)는 여기서 고르지 않는다.
  // 그 설비는 관제 홈 · 발전소 상세에서 보고, 그 기업 계정의 대시보드에서 본다(2026-12-01 사용자. 전에는 선택지에 있어 PPA 단가를 곱한 금액 · 태양광 예상 곡선이 나왔다)
  const companyContracts = useMemo(() => (isAdmin ? allContractPlants.filter((p) => p.contractKind) : pickedContracts), [isAdmin, allContractPlants, pickedContracts]);
  const [selectedCompanyKey, setSelectedCompanyKey] = useState('');
  const selectedCompany = useMemo(
    () => companyContracts.find((p) => p.key === selectedCompanyKey) ?? companyContracts[0],
    [companyContracts, selectedCompanyKey],
  );
  const companyOptions = useMemo(
    () => companyContracts.map((p) => ({ value: p.key, label: isAdmin ? p.displayName : p.baseName })),
    [companyContracts, isAdmin],
  );
  // 발전소별 칩은 관리자 화면엔 없고, 계약 유형을 고르는 화면에도 없다(고른 계약 하나만 본다)
  const contractPlants = useMemo(() => (isAdmin || multiKind ? [] : allContractPlants), [isAdmin, multiKind, allContractPlants]);
  const plant = useMemo(
    () => ({
      currentOutput: activePlants.reduce((sum, p) => sum + p.currentOutput, 0),
      capacity: activePlants.reduce((sum, p) => sum + p.capacity, 0),
      dailyEnergy: activePlants.reduce((sum, p) => sum + (p.dailyEnergy ?? 0), 0),
    }),
    [activePlants],
  );
  // 발전소별 선 표시 토글 (기본 꺼짐 — 칩으로 켠다)
  const [visiblePlantKeys, setVisiblePlantKeys] = useState<Set<string>>(new Set());
  // 계약 단위 항목이 여럿이면 처음부터 전부 켜 둔다 — 한일튜브(자가소비)·(onsite) 가 바로 보이게
  const chipsInitRef = useRef(false);
  useEffect(() => {
    if (chipsInitRef.current || contractPlants.length <= 1) return;
    chipsInitRef.current = true;
    const all = new Set(contractPlants.map((p) => p.key));
    setVisiblePlantKeys(all);
  }, [contractPlants]);
  const togglePlantKey = (key: string) => {
    setVisiblePlantKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // 금년 · 금월 발전량 — 금년 이력을 발전소마다 달별로 더한다(CO₂ 카드와 같은 조회 · 캐시)
  const kpiYears = useMemo(() => [todayYear], [todayYear]);
  const kpiByPlant = usePlantsYearlyEnergy(scopedIds, kpiYears, todayStr);
  const monthNo = Number(todayStr.slice(5, 7));
  // 계약 유형을 고르는 화면은 고른 계약 몫(share)만, 그 밖은 설비 전체
  const kpiCapacity = multiKind ? pickedContracts.reduce((a, p) => a + p.capacity, 0) : plant.capacity;
  // PPA 계약의 발전량 — 인버터가 꺼진 시간(주말 · 공휴일 · 운전 시간 밖)을 뺀 값. 청구서 사용량과 같은 식(lib/generation unitDay)이다.
  // 전에는 '발전소 발전량 × 계약 몫'이라 꺼진 시간의 발전량까지 들어가 청구서와 어긋났다(2026-12-01 사용자)
  const hourNow = new Date().getHours();
  const dayNo = Number(todayStr.slice(8, 10));
  const pad2 = (n: number) => String(n).padStart(2, '0');
  type Scope = 'today' | 'month' | 'year';
  const ppaKwh = (p: ContractPlant, scope: Scope): number => {
    const dayKwh = (date: string) => {
      const d = unitDay(p.plantId, p.capacity, 'ONSITE', date);
      return date === todayStr ? d.hourly.reduce((a, v, h) => (h <= hourNow ? a + v : a), 0) : d.kwh;
    };
    // 지난 달은 달 전체, 금월은 1일 ~ 금일 지금까지
    const monthKwhOf = (m: number) => {
      const ym = `${todayYear}-${pad2(m)}`;
      if (m < monthNo) return unitMonthKwh(p.plantId, p.capacity, 'ONSITE', ym);
      let s = 0;
      for (let d = 1; d <= dayNo; d++) s += dayKwh(`${ym}-${pad2(d)}`);
      return s;
    };
    if (scope === 'today') return Math.round(dayKwh(todayStr));
    if (scope === 'month') return Math.round(monthKwhOf(monthNo));
    let y = 0;
    for (let m = 1; m <= monthNo; m++) y += monthKwhOf(m);
    return Math.round(y);
  };
  /** 계약 설비 하나의 발전량 — PPA 는 위 식, 자가소비는 발전소 이력 × 계약 몫 */
  const kwhOf = (p: ContractPlant, scope: Scope): number =>
    p.contractKind === 'ONSITE'
      ? ppaKwh(p, scope)
      : scope === 'today'
        ? (p.dailyEnergy ?? 0)
        : scope === 'month'
          ? (kpiByPlant[p.plantId]?.[todayYear]?.months[monthNo - 1] ?? 0) * p.share
          : (kpiByPlant[p.plantId]?.[todayYear]?.total ?? 0) * p.share;
  // 금일 · 금월 발전량 — 고른 계약(유형을 고르는 화면) 또는 자기 계약 전부
  const kpiPlants = multiKind ? pickedContracts : allContractPlants;
  const todayKwh = kpiPlants.reduce((a, p) => a + kwhOf(p, 'today'), 0);
  const monthKwh = kpiPlants.reduce((a, p) => a + kwhOf(p, 'month'), 0);
  // 금년 발전량 — 1/1 ~ 금일 지금까지. 위 카드는 설비 용량 · 금년 · 금월 · 금일 순이다(2026-12-01 사용자, 전에는 전년 발전량)
  const thisYearKwh = kpiPlants.reduce((a, p) => a + kwhOf(p, 'year'), 0);

  // PPA 계약 단가 — 관리자 설정 › 에너지 설정 PPA_UNIT_PRICE (없으면 예전 기본값)
  const ppaUnitPrice = Number(energySettings?.PPA_UNIT_PRICE ?? 0) || 92.6;
  // 금액은 그 계약의 단가로 — 청구서와 같은 값. 계약을 못 찾을 때만 에너지 설정의 단가(전에는 늘 설정 값이라 계약 단가가 다른 계약은 청구서와 금액이 달랐다, 2026-12-01)
  useHydrateTradingPoc();
  const tradeContracts = useTradingPocStore((s) => s.contracts);
  const ppaPriceOf = (plantId: number) => tradeContracts.find((c) => c.kind === 'ONSITE' && c.status === 'ACTIVE' && c.plantId === plantId)?.unitPrice || ppaUnitPrice;
  // 카드는 어느 계정이든 (총) 설비 용량 · 금년 발전량 · 금월 발전량 + 마지막 한 칸 — 매일 들어오지 않으니 금년 · 금월을 먼저 본다(2026-12-01 사용자)
  // 마지막 칸: 자가소비 · 설비만 있는 기업 = 금일 발전량 / PPA · 관리자 = 금일 금액
  const viewKind: PlantContractKind | undefined = multiKind ? kindSel : kindChoices[0];
  // PPA 시간 보기 — 인버터 ON · OFF 를 그래프에 그리는 경우(숫자 시각 축)
  const ppaHour = genCtl.tu === 'hour' && (isAdmin ? selectedCompany?.contractKind === 'ONSITE' : viewKind === 'ONSITE');
  const selfCards = isConsumer || viewKind === 'SELF_CONSUMPTION';
  // 관리자 PPA — 플랫폼(SPC)이 보유한 설비와 받는 PPA 요금(금년 · 금월 · 금일)
  const adminPpa = isAdmin && viewKind === 'ONSITE';
  // 계약이 둘(자가소비 + PPA)인 기업 — 관리자와 같은 구조: 맨 위는 두 계약 합(총 설비 용량 · 금년 · 금월 발전량 · 금일 금액(PPA 몫)),
  // 유형은 발전·공급 카드 안 셀렉트로 골라 각각 본다. 오른쪽 위 계약 유형 셀렉트 · 전년 발전량 칸은 없다(2026-11-24 사용자)
  const combo = !isAdmin && multiKind;
  const comboCapacity = allContractPlants.reduce((a, p) => a + p.capacity, 0);
  // 관리자 총 설비 용량 — 유형 셀렉트와 상관없이 전체 계약(자가소비 + PPA) 합 = 1,004.96 kW(실제 대상 5곳 904.32 + 데모 기업 미포테크 PPA 100).
  // 계약이 없는 연료전지(39.6 MW) · ORC(2.16 MW)는 세지 않는다 — 넣으면 42.51 MW 가 되는데 그 둘은 사업계획서의 계획 용량이고, 옆 카드(발전량 · 금액)도 태양광 계약 기준이다(2026-11-24 사용자: 실제를 바탕으로)
  const adminTotalCapacity = allContractPlants.filter((p) => p.contractKind).reduce((a, p) => a + p.capacity, 0);
  const ppaContracts = (multiKind ? pickedContracts : allContractPlants).filter((p) => p.contractKind === 'ONSITE');
  // PPA 시간 보기 — 그 발전소 그날 일정(주말 · 공휴일 · 매일 OFF 시간 · 수동)으로 시각마다 꺼졌는지. 없으면 에너지 설정 기준
  const ppaOffAtPlant = usePpaOffAt(isAdmin ? selectedCompany?.plantId : ppaContracts[0]?.plantId, genCtl.date);
  const ppaOff = useMemo(() => {
    if (ppaOffAtPlant) return ppaOffAtPlant;
    const rule = opRuleOf(energySettings);
    return (hhmm: string) => inOffWindow(rule, hhmm);
  }, [ppaOffAtPlant, energySettings]);
  // 켜지는 · 꺼지는 시각(빨간 점선 · 실선) — 그날 일정에서 바뀌는 곳마다
  const ppaEdges = useMemo(() => {
    const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;
    const out: { h: number; on: boolean }[] = [];
    for (let h = 1; h < 24; h++) {
      const a = ppaOff(hh(h - 1));
      const b = ppaOff(hh(h));
      if (a !== b) out.push({ h, on: !b });
    }
    return out;
  }, [ppaOff]);
  // 관리자 PPA — 금년 · 금월 발전량(PPA 몫), 금액은 금일만
  const yearKwh = ppaContracts.reduce((a, p) => a + kwhOf(p, 'year'), 0);
  // 금일 금액 — PPA 몫의 금일 발전량 × PPA 단가
  const comboYearKwh = allContractPlants.reduce((a, p) => a + kwhOf(p, 'year'), 0);
  const comboMonthKwh = allContractPlants.reduce((a, p) => a + kwhOf(p, 'month'), 0);
  const comboTodayAmount = allContractPlants.filter((p) => p.contractKind === 'ONSITE').reduce((sum, p) => sum + kwhOf(p, 'today') * ppaPriceOf(p.plantId), 0);
  const todayAmount = (multiKind ? pickedContracts : allContractPlants)
    .filter((p) => p.contractKind === 'ONSITE')
    .reduce((sum, p) => sum + kwhOf(p, 'today') * ppaPriceOf(p.plantId), 0);

  // ── CO₂ 저감 — 역할 공통: 월·년 + ‹ 연도 › 피커. 관리자는 회사 셀렉트로 한 회사, 그 외는 자사 계약 발전소(전체 + 발전소별 선)
  const co2Plants = isAdmin ? companyContracts : allContractPlants;
  const [co2CompanyKey, setCo2CompanyKey] = useState('');
  const co2Company = isAdmin ? (co2Plants.find((p) => p.key === co2CompanyKey) ?? co2Plants[0]) : undefined;
  // 발전사업자·전기사용자 — 발전소 칩(발전소 발전·공급과 같은 디자인)으로 끄고 켠다. 처음엔 전부 켬. 카드·선은 켜진 것만
  const [co2Off, setCo2Off] = useState<Set<string>>(new Set());
  const toggleCo2Plant = (key: string) =>
    setCo2Off((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const co2Targets = useMemo(
    () =>
      isAdmin
        ? co2Company
          ? [co2Company]
          : []
        : multiKind
          ? pickedContracts
          : co2Plants.filter((p) => !co2Off.has(p.key)),
    [isAdmin, co2Company, co2Plants, co2Off, multiKind, pickedContracts],
  );
  // ‹ › 피커 — 일: 고른 달(달 단위로 넘김, 연도 경계 넘김), 월: 고른 해(해 단위)
  const [co2Year, setCo2Year] = useState(todayYear);
  const [co2Month, setCo2Month] = useState(Number(todayStr.slice(5, 7)));
  const co2Years = useMemo(() => [co2Year], [co2Year]);
  const co2PlantIds = useMemo(() => Array.from(new Set(co2Targets.map((p) => p.plantId))), [co2Targets]);
  const co2ByPlantYear = usePlantsYearlyEnergy(co2PlantIds, co2Years, todayStr);
  const co2Step = (delta: number) => {
    const tm = Number(todayStr.slice(5, 7));
    if (co2Unit === 'month') {
      setCo2Year((y) => Math.min(y + delta, todayYear));
      return;
    }
    let m = co2Month + delta;
    let y = co2Year;
    if (m < 1) {
      m = 12;
      y -= 1;
    }
    if (m > 12) {
      m = 1;
      y += 1;
    }
    if (y > todayYear || (y === todayYear && m > tm)) return;
    setCo2Year(y);
    setCo2Month(m);
  };
  const co2AtLatest = co2Unit === 'day' ? co2Year === todayYear && co2Month === Number(todayStr.slice(5, 7)) : co2Year >= todayYear;
  // 계약 발전소의 그 해(또는 그 달) 발전량 — 이력은 설비 전체라 계약 몫(share)을 곱한다
  type Co2Plant = (typeof co2Plants)[number];
  const co2KwhOf = (p: Co2Plant, year: number, monthIdx?: number, dayIdx?: number) => {
    const ye = co2ByPlantYear[p.plantId]?.[year];
    if (!ye) return 0;
    if (monthIdx === undefined) return ye.total * p.share;
    if (dayIdx === undefined) return (ye.months[monthIdx] ?? 0) * p.share;
    return (ye.days[String(monthIdx + 1).padStart(2, '0')]?.[dayIdx] ?? 0) * p.share;
  };
  const co2ChartData = useMemo((): Array<Record<string, string | number>> => {
    const tm = Number(todayStr.slice(5, 7));
    const td = Number(todayStr.slice(8, 10));
    const row = (x: string, pick: (p: Co2Plant) => number) => {
      const r: Record<string, string | number> = { x, hanil: toTonWith(co2Targets.reduce((a, p) => a + pick(p), 0), co2Factor) };
      if (!isAdmin) for (const p of co2Targets) r[p.key] = toTonWith(pick(p), co2Factor);
      return r;
    };
    // 축은 늘 전부(1일~말일 · 1~12월), 아직 오지 않은 날·달은 값 없이 둔다
    if (co2Unit === 'day') {
      const n = new Date(co2Year, co2Month, 0).getDate();
      const last = co2Year === todayYear && co2Month === tm ? td : n;
      return Array.from({ length: n }, (_, i) => (i < last ? row(`${i + 1}일`, (p) => co2KwhOf(p, co2Year, co2Month - 1, i)) : { x: `${i + 1}일` }));
    }
    const last = co2Year === todayYear ? tm : 12;
    return Array.from({ length: 12 }, (_, i) => (i < last ? row(`${i + 1}월`, (p) => co2KwhOf(p, co2Year, i)) : { x: `${i + 1}월` }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [co2Targets, co2ByPlantYear, co2Unit, co2Year, co2Month, co2Factor, isAdmin, todayStr, todayYear]);
  // CO₂ 기본 계열 이름 — 관리자는 고른 회사, 그 외는 전체
  const co2MainLabel = isAdmin && co2Company ? shortPlantName(co2Company.displayName) : '전체';
  // 카드 — 금일 / 금월 / 금년 누적. 피커와 무관하게 늘 금일 기준 (관리자: 고른 회사, 그 외: 자사 계약 발전소 합)
  const co2KpiYears = useMemo(() => [todayYear], [todayYear]);
  const co2KpiByPlant = usePlantsYearlyEnergy(co2PlantIds, co2KpiYears, todayStr);
  const co2TodayTon = toTonWith(co2Targets.reduce((a, p) => a + (p.dailyEnergy ?? 0) * p.share, 0), co2Factor);
  const co2ThisMonthTon = toTonWith(
    co2Targets.reduce((a, p) => a + (co2KpiByPlant[p.plantId]?.[todayYear]?.months[Number(todayStr.slice(5, 7)) - 1] ?? 0) * p.share, 0),
    co2Factor,
  );
  const co2YtdTon = toTonWith(co2Targets.reduce((a, p) => a + (co2KpiByPlant[p.plantId]?.[todayYear]?.total ?? 0) * p.share, 0), co2Factor);

  // 발전소 발전·공급 이력 — 관리자는 고른 회사의 발전소 하나, 그 외는 자사 범위
  const genIds = useMemo(() => (isAdmin ? (selectedCompany ? [selectedCompany.plantId] : EMPTY_IDS) : scopedIds), [isAdmin, selectedCompany, scopedIds]);
  // 고른 회사 카드 — 기간별 발전량 · 금액(계약 단가: 자가소비 = 한전 단가, PPA = PPA 단가)
  const selKwh: Record<TimeUnit, number> = {
    hour: selectedCompany ? kwhOf(selectedCompany, 'today') : 0,
    day: selectedCompany ? kwhOf(selectedCompany, 'month') : 0,
    month: selectedCompany ? kwhOf(selectedCompany, 'year') : 0,
  };
  const selUnitPrice = Number(energySettings?.[CONTRACT_KIND[selectedCompany?.contractKind ?? 'ONSITE'].priceKey] ?? 0) || (selectedCompany?.contractKind === 'SELF_CONSUMPTION' ? 0 : ppaUnitPrice);
  // PPA 는 그 계약의 단가(위 ppaPriceOf), 자가소비는 에너지 설정의 한전 단가(절감액)
  const selPrice = selectedCompany?.contractKind === 'ONSITE' ? ppaPriceOf(selectedCompany.plantId) : selUnitPrice;
  const PERIOD_LABEL: Record<TimeUnit, string> = { hour: '금일', day: '금월', month: '금년' };
  // 일별 차트: 선택 월의 1일~말일 범위
  const dailyRange = useMemo(() => {
    const [y = 0, m = 1] = genCtl.month.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    return { from: `${genCtl.month}-01`, to: `${genCtl.month}-${String(last).padStart(2, '0')}` };
  }, [genCtl.month]);
  const { merged: dailyHistory, byPlant: dailyByPlant } = usePlantsHistory(
    genCtl.tu === 'day' ? genIds : EMPTY_IDS,
    dailyRange.from,
    dailyRange.to,
  );

  // 월별 차트: 선택 연도 1/1~12/31 범위
  const yearlyRange = useMemo(
    () => ({
      from: `${genCtl.year}-01-01`,
      to: `${genCtl.year}-12-31`,
    }),
    [genCtl.year],
  );
  const { merged: monthlyHistory, byPlant: monthlyByPlant } = usePlantsHistory(
    genCtl.tu === 'month' ? genIds : EMPTY_IDS,
    yearlyRange.from,
    yearlyRange.to,
  );

  const { merged: historyData, byPlant: hourlyByPlant } = usePlantsHistory(
    genCtl.tu === 'hour' ? genIds : EMPTY_IDS,
    genCtl.date,
    genCtl.date,
  );
  // 시간 보기 — 아직 안 온 시간도 0~23시 칸을 둔다(예상 선 · OFF/ON 기준선이 하루 전체에 보이게)
  const hourlyData = useMemo(() => {
    const rows = buildHourlyGenData(historyData);
    const have = new Set(rows.map((r) => r.x));
    const padded: { x: string; generation?: number }[] = [...rows];
    for (let h = 0; h < 24; h++) {
      const x = `${String(h).padStart(2, '0')}:00`;
      if (!have.has(x)) padded.push({ x });
    }
    return padded.sort((a, b) => a.x.localeCompare(b.x));
  }, [historyData]);

  // 설비만 있는 기업(연료전지 · ORC · EV 충전설비) — 예상 발전량을 그 설비의 식으로
  const ownType = !isAdmin && activePlants.length === 1 && activePlants[0]!.type !== 'SOLAR' ? activePlants[0]!.type : undefined;
  const ownForecast = useMemo(
    () => (ownType ? { type: ownType, date: genCtl.date, month: genCtl.month, year: Number(genCtl.year) } : undefined),
    [ownType, genCtl.date, genCtl.month, genCtl.year],
  );
  const genChartData = useMemo(() => {
    const base =
      genCtl.tu === 'hour'
        ? hourlyData
        : genCtl.tu === 'day'
          ? buildDailyGenData(dailyHistory, genCtl.month)
          : buildMonthlyGenData(monthlyHistory, genCtl.year);
    // 관리자 — 발전소 전체가 아니라 고른 계약 몫(자가소비 / PPA)만
    const share = isAdmin ? (selectedCompany?.share ?? 1) : 1;
    const scaled = share === 1 ? base : base.map((r) => ('generation' in r && typeof r.generation === 'number' ? { ...r, generation: Math.round(r.generation * share) } : r));
    const rows = withForecast(scaled, genCtl.tu, kpiCapacity || 500, ownForecast) as Array<Record<string, unknown> & { x: string }>;
    // 발전소별 시리즈 — 같은 x 라벨에 p_<id> 값을 붙인다
    const byPlant = genCtl.tu === 'hour' ? hourlyByPlant : genCtl.tu === 'day' ? dailyByPlant : monthlyByPlant;
    const perPlant = new Map<string, Record<string, number>>();
    for (const p of multiKind ? pickedContracts : contractPlants) {
      const hist = byPlant[p.plantId];
      if (!hist || hist.length === 0) continue;
      const prows =
        genCtl.tu === 'hour'
          ? buildHourlyGenData(hist)
          : genCtl.tu === 'day'
            ? buildDailyGenData(hist, genCtl.month)
            : buildMonthlyGenData(hist, genCtl.year);
      for (const r of prows) {
        const cur = perPlant.get(r.x) ?? {};
        cur[p.key] = Math.round(Number((r as Record<string, unknown>).generation ?? 0) * p.share);
        perPlant.set(r.x, cur);
      }
    }
    const merged = rows.map((r) => ({ ...r, ...(perPlant.get(r.x) ?? {}) }));
    // PPA 시간 보기 — 인버터가 설정으로 꺼진 시간(18:00~10:00)엔 발전이 없다. 실적 · 예상 · 발전소별 전부 0 (2026-10-14)
    if (ppaHour) {
      // 꺼진 시간은 전부 0. 켜지는 시각은 0 → 값, 꺼지는 시각은 값 → 0 으로 같은 자리에서 수직(주말 · 공휴일은 종일 0).
      // x 는 숫자 시각 h(0~23) — 같은 시각에 점이 둘이어도 칸 간격은 그대로(2026-10-14)
      const zero = (r: Record<string, unknown>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, k !== 'x' && typeof v === 'number' ? 0 : v]));
      const out: typeof merged = [];
      let prevOff: boolean | undefined;
      for (const r of merged) {
        const h = Number(r.x.slice(0, 2));
        const off = ppaOff(r.x);
        const at = (v: Record<string, unknown>) => ({ ...v, x: r.x, h }) as typeof r;
        if (prevOff === true && !off) out.push(at(zero(r)), at(r));
        else if (prevOff === false && off) out.push(at(r), at(zero(r)));
        else out.push(at(off ? zero(r) : r));
        prevOff = off;
      }
      return out;
    }
    return merged;
  }, [
    ppaHour,
    ppaOff,
    genCtl.tu,
    genCtl.month,
    genCtl.year,
    hourlyData,
    dailyHistory,
    monthlyHistory,
    kpiCapacity,
    multiKind,
    pickedContracts,
    hourlyByPlant,
    dailyByPlant,
    monthlyByPlant,
    contractPlants,
    isAdmin,
    selectedCompany,
  ]);

  return (
    <div className="space-y-6">
      {/* Breadcrumb — QA #0 */}
      <Breadcrumb items={[{ label: '통합관제', path: '/dashboard' }, { label: '대시보드' }]} />

      {/* Header */}
      {hasPlants && (
        <>
          {/* 제목 줄 오른쪽 끝 — 계약 유형 셀렉트(유형이 둘이면 자가소비 / PPA 골라서 본다, 하나면 그 유형) */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold text-white">대시보드</h1>
              {/* 지금 보는 계약 유형 — 색이 아니라 글자로(design.ts 규칙) */}
              {viewKind && !isAdmin && !combo && (
                <span className="rounded-md bg-white/[0.08] px-2.5 py-1 text-sm font-semibold text-white ring-1 ring-white/[0.16]">
                  {CONTRACT_KIND_LABEL[viewKind]}
                </span>
              )}
            </div>
          </div>

          {/* 카드 4개 — 자가소비 = 설비 용량 · 금년 · 금월 · 금일 발전량 / PPA = 설비 용량 · 금년 · 금월 발전량 · 금일 금액 / 관리자 PPA = 총 설비 용량(5개소 전체 계약 합) · 금년 · 금월 발전량 · 금일 금액('총'은 설비 용량만, 2026-11-23 사용자) */}
          <StatsGrid columns={4}>
            {/* StatsGrid 는 자식 하나를 칸 하나로 감싼다 — Fragment 로 묶으면 한 칸에 몰리므로 배열로 */}
            {(combo
              ? [
                  <StatCard key="cap" label="총 설비 용량" value={fmtKw(comboCapacity)} />,
                  <StatCard key="y" label="금년 발전량" value={fmtKwh(comboYearKwh)} />,
                  <StatCard key="m" label="금월 발전량" value={fmtKwh(comboMonthKwh)} />,
                  <StatCard key="d" label="금일 금액" value={fmtWon(comboTodayAmount)} />,
                ]
              : adminPpa
              ? [
                  <StatCard key="cap" label="총 설비 용량" value={fmtKw(adminTotalCapacity)} />,
                  <StatCard key="y" label="금년 발전량" value={fmtKwh(yearKwh)} />,
                  <StatCard key="m" label="금월 발전량" value={fmtKwh(monthKwh)} />,
                  <StatCard key="d" label="금일 금액" value={fmtWon(todayAmount)} />,
                ]
              : [
                  <StatCard key="cap" label="설비 용량" value={fmtKw(kpiCapacity)} />,
                  <StatCard key="y" label="금년 발전량" value={fmtKwh(thisYearKwh)} />,
                  <StatCard key="m" label="금월 발전량" value={fmtKwh(monthKwh)} />,
                  selfCards ? <StatCard key="d" label="금일 발전량" value={fmtKwhDay(todayKwh)} /> : <StatCard key="amt" label="금일 금액" value={fmtWon(todayAmount)} />,
                ]
            ).filter(Boolean)}
          </StatsGrid>


          {/* 발전소 발전·공급 — 모든 역할. 관리자는 회사 셀렉트로 발전소 하나(고른 계약 몫)를 보고, 안의 카드 3개(설비 용량 | 발전량 | 금액)가 시간 · 일 · 월을 따라 바뀐다 */}
          <div className="rounded-xl bg-[#0d1520] ring-1 ring-white/[0.06] overflow-hidden">
            <div className="px-5 py-3 border-b border-white/[0.06] flex items-center justify-between flex-wrap gap-2">
              <div>
                <div className="flex items-center gap-3">
                  {/* 관리자는 제목 앞에 고른 기업 이름 — 캡처 한 장만 봐도 어느 기업인지 알게(2026-11-24 사용자). 기업 계정은 자기 기업뿐이라 이름 없이 */}
                  <h3 className="text-md font-semibold text-white">{isAdmin && selectedCompany ? `${selectedCompany.displayName} 발전소 발전·공급` : '발전소 발전·공급'}</h3>
                  {/* PPA 인버터 지금 ON/OFF · 수동/설정 — 글자 한 줄(관리자 · 발전사업자) */}
                  {viewKind === 'ONSITE' && (isAdmin ? selectedCompany?.plantId : ppaContracts[0]?.plantId) !== undefined && (
                    <PpaOpInline plantId={(isAdmin ? selectedCompany?.plantId : ppaContracts[0]?.plantId) as number} />
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  {/* 부제는 실제로 보이는 기간 그대로(날짜를 뺐다가 2026-12-01 사용자: 날짜도 있어야 한다 — 되돌림) — 고른 날 · 고른 달(1일~말일) · 고른 해(1~12월). '최근 30일 · 최근 12개월'은 틀린 글자였다(2026-11-24 사용자). CO₂ 저감량 카드와 같은 꼴 */}
                  {genCtl.tu === 'hour' && `${genCtl.date} 시간대별 발전량 (kW)`}
                  {genCtl.tu === 'day' && `${genCtl.month} 일별 발전량 (kWh)`}
                  {genCtl.tu === 'month' && `${genCtl.year} 월별 발전량 (kWh)`}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex rounded-md bg-white/[0.04] p-0.5 ring-1 ring-white/[0.06]">
                  {TIME_UNIT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setGenCtl((s) => ({ ...s, tu: opt.value }))}
                      className={cn(
                        'rounded px-2.5 h-7 text-xs transition-colors',
                        genCtl.tu === opt.value
                          ? 'bg-primary text-white font-medium'
                          : 'text-slate-400 hover:text-white',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="px-5 py-4">
              {/* 관리자 — 고른 회사(고른 계약): 설비 용량 | 발전량(초록) | 금액. 기간은 시간(금일) · 일(금월) · 월(금년) */}
              {/* 관리자 — 고른 계약. PPA: 설비 용량 | 기간 발전량 | 기간 금액(SPC 가 받는 요금)
                  자가소비 · 계약 없는 설비(연료전지 · ORC): 금액 없음(내는 곳이 없다 — 전에는 연료전지에 PPA 단가를 곱한 금액이 나왔다, 2026-12-01) — 설비 용량 | 기간 발전량. 기간은 시간 · 일 · 월 선택을 따른다 */}
              {(isAdmin || combo) && selectedCompany && selectedCompany.contractKind !== 'ONSITE' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                  <div className="rounded-lg bg-white/[0.03] ring-1 ring-white/[0.06] p-3">
                    <p className="text-sm text-slate-300">설비 용량</p>
                    <p className="text-xl font-semibold text-white tabular-nums mt-1">{fmtKw(selectedCompany.capacity)}</p>
                  </div>
                  <div className="rounded-lg bg-emerald-500/[0.06] ring-1 ring-emerald-500/30 p-3">
                    <p className="text-sm text-emerald-300/90">{`${PERIOD_LABEL[genCtl.tu]} 발전량`}</p>
                    <p className="text-xl font-semibold text-emerald-300 tabular-nums mt-1">{genCtl.tu === 'hour' ? fmtKwhDay(selKwh[genCtl.tu]) : fmtKwh(selKwh[genCtl.tu])}</p>
                  </div>
                </div>
              )}
              {(isAdmin || combo) && selectedCompany && selectedCompany.contractKind === 'ONSITE' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                  <div className="rounded-lg bg-white/[0.03] ring-1 ring-white/[0.06] p-3">
                    <p className="text-sm text-slate-300">설비 용량</p>
                    <p className="text-xl font-semibold text-white tabular-nums mt-1">{fmtKw(selectedCompany.capacity)}</p>
                  </div>
                  <div className="rounded-lg bg-emerald-500/[0.06] ring-1 ring-emerald-500/30 p-3">
                    <p className="text-sm text-emerald-300/90">{`${PERIOD_LABEL[genCtl.tu]} 발전량`}</p>
                    <p className="text-xl font-semibold text-emerald-300 tabular-nums mt-1">{genCtl.tu === 'hour' ? fmtKwhDay(selKwh[genCtl.tu]) : fmtKwh(selKwh[genCtl.tu])}</p>
                  </div>
                  <div className="rounded-lg bg-white/[0.03] ring-1 ring-white/[0.06] p-3">
                    <p className="text-sm text-slate-300">{`${PERIOD_LABEL[genCtl.tu]} 금액`}</p>
                    <p className="text-xl font-semibold text-white tabular-nums mt-1">{fmtWon(selKwh[genCtl.tu] * selPrice)}</p>
                  </div>
                </div>
              )}
              <div className="flex items-end justify-between mb-3 flex-wrap gap-2">
                {/* 발전소 칩 — 클릭으로 차트 라인 토글 */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {isAdmin && (
                    <div className="mr-2 w-48">
                      <Select
                        options={companyOptions}
                        value={selectedCompany?.key ?? ''}
                        placeholder="기업 선택"
                        // 위에서 기업을 바꾸면 아래 CO₂ 저감량도 그 기업으로 따라간다(아래 셀렉트로 따로 바꿀 수도 있다, 2026-11-24 사용자)
                        onChange={(e) => {
                          setSelectedCompanyKey(e.target.value);
                          setCo2CompanyKey(e.target.value);
                        }}
                        className="h-7 text-xs"
                      />
                    </div>
                  )}
                  {/* 계약이 둘인 기업 — 관리자의 기업 셀렉트 자리에 계약 유형 셀렉트(자가소비 / PPA) */}
                  {combo && (
                    <div className="mr-2 w-48">
                      <Select
                        options={kindChoices.map((k) => ({ value: k, label: CONTRACT_KIND_LABEL[k] }))}
                        value={kindSel}
                        onChange={(e) => setKindSel(e.target.value as PlantContractKind)}
                        className="h-7 text-xs"
                      />
                    </div>
                  )}
                  {GEN_SERIES.map((m) => {
                    const hidden = hiddenGenSeries.has(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleGenSeries(m.id)}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition-colors',
                          hidden
                            ? 'bg-transparent text-slate-600 ring-white/[0.06] hover:text-slate-400'
                            : 'bg-white/[0.06] text-white ring-white/[0.12] hover:bg-white/[0.10]',
                        )}
                        aria-pressed={!hidden}
                        title={hidden ? '클릭해서 다시 표시' : '클릭해서 숨김'}
                      >
                        <span
                          className="h-2 w-2 rounded-full shrink-0 transition-opacity"
                          style={{ backgroundColor: m.color, opacity: hidden ? 0.3 : 1 }}
                        />
                        {m.label}
                        {hidden ? <Plus size={10} className="opacity-50" /> : <X size={10} className="opacity-70" />}
                      </button>
                    );
                  })}
                  {contractPlants.length > 1 && <span className="mx-1 h-4 w-px bg-white/10" />}
                  {contractPlants.length > 1 &&
                    contractPlants.map((p, i) => {
                      const key = p.key;
                      const on = visiblePlantKeys.has(key);
                      const color = PLANT_COLORS[i % PLANT_COLORS.length];
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => togglePlantKey(key)}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition-colors',
                            on
                              ? 'bg-white/[0.06] text-white ring-white/[0.12] hover:bg-white/[0.10]'
                              : 'bg-transparent text-slate-600 ring-white/[0.06] hover:text-slate-400',
                          )}
                          aria-pressed={on}
                          title={on ? '클릭해서 숨김' : '클릭해서 표시'}
                        >
                          <span
                            className="h-2 w-2 rounded-full shrink-0 transition-opacity"
                            style={{ backgroundColor: color, opacity: on ? 1 : 0.3 }}
                          />
                          {shortPlantName(p.displayName)}
                          {on ? <X size={10} className="opacity-70" /> : <Plus size={10} className="opacity-50" />}
                        </button>
                      );
                    })}
                </div>
                {/* < 날짜 > picker */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (genCtl.tu === 'hour') {
                        const d = new Date(genCtl.date);
                        d.setDate(d.getDate() - 1);
                        setGenCtl((s) => ({
                          ...s,
                          date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
                        }));
                      } else if (genCtl.tu === 'day') {
                        const [y = 0, m = 1] = genCtl.month.split('-').map(Number);
                        const d = new Date(y, m - 2, 1);
                        setGenCtl((s) => ({
                          ...s,
                          month: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
                        }));
                      } else {
                        setGenCtl((s) => ({ ...s, year: s.year - 1 }));
                      }
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-md bg-white/[0.04] text-slate-400 hover:text-white hover:bg-white/[0.08] ring-1 ring-white/[0.06]"
                    aria-label="이전"
                  >
                    <ChevronLeft size={13} />
                  </button>
                  <span className="text-sm font-semibold text-white tabular-nums px-2 min-w-[100px] text-center">
                    {genCtl.tu === 'hour' && genCtl.date}
                    {genCtl.tu === 'day' && genCtl.month}
                    {genCtl.tu === 'month' && `${genCtl.year}`}
                  </span>
                  {(() => {
                    const isAtFutureBound =
                      (genCtl.tu === 'hour' && genCtl.date >= todayStr) ||
                      (genCtl.tu === 'day' && genCtl.month >= todayMonth) ||
                      (genCtl.tu === 'month' && genCtl.year >= todayYear);
                    return (
                      <button
                        type="button"
                        disabled={isAtFutureBound}
                        onClick={() => {
                          if (isAtFutureBound) return;
                          if (genCtl.tu === 'hour') {
                            const d = new Date(genCtl.date);
                            d.setDate(d.getDate() + 1);
                            setGenCtl((s) => ({
                              ...s,
                              date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
                            }));
                          } else if (genCtl.tu === 'day') {
                            const [y = 0, m = 1] = genCtl.month.split('-').map(Number);
                            const d = new Date(y, m, 1);
                            setGenCtl((s) => ({
                              ...s,
                              month: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
                            }));
                          } else {
                            setGenCtl((s) => ({ ...s, year: s.year + 1 }));
                          }
                        }}
                        className={cn(
                          'flex h-7 w-7 items-center justify-center rounded-md ring-1 ring-white/[0.06]',
                          isAtFutureBound
                            ? 'bg-white/[0.02] text-slate-600 cursor-not-allowed'
                            : 'bg-white/[0.04] text-slate-400 hover:text-white hover:bg-white/[0.08]',
                        )}
                        aria-label="다음"
                      >
                        <ChevronRight size={13} />
                      </button>
                    );
                  })()}
                </div>
              </div>
              {/* PPA 시간 보기 — 설정으로 꺼지는 시각(빨강 실선) · 켜지는 시각(빨강 점선) */}
              <RmsAreaLineChart
                refLines={
                  ppaHour
                    ? ppaEdges.map((e) =>
                        e.on
                          ? { x: e.h, label: 'ON', legend: '인버터 ON', color: '#ef4444', dashed: true }
                          : { x: e.h, label: 'OFF', legend: '인버터 OFF', color: '#ef4444' },
                      )
                    : []
                }
                data={genChartData as Array<Record<string, string | number>>}
                xKey={ppaHour ? 'h' : 'x'}
                numericX={ppaHour ? { min: 0, max: 23, format: (v) => `${String(v).padStart(2, '0')}:00` } : undefined}
                stacked={false}
                areas={
                  hiddenGenSeries.has('generation')
                    ? []
                    : [
                        {
                          // 계약 유형을 고른 화면은 그 계약 몫이 본 계열
                          key: isAdmin ? 'generation' : multiKind ? (pickedContracts[0]?.key ?? 'generation') : 'generation',
                          name: genCtl.tu === 'hour' ? '현재 발전량 (kW)' : '현재 발전량 (kWh)',
                          color: '#10B981',
                        },
                      ]
                }
                lines={[
                  ...(hiddenGenSeries.has('forecast')
                    ? []
                    : [
                        {
                          key: 'forecast',
                          name: genCtl.tu === 'hour' ? '예상 발전량 (kW)' : '예상 발전량 (kWh)',
                          color: '#F59E0B',
                          dashed: true,
                        },
                      ]),
                  ...contractPlants
                    .map((p, i) => ({ p, i }))
                    .filter(({ p }) => visiblePlantKeys.has(p.key))
                    .map(({ p, i }) => ({
                      key: p.key,
                      name: shortPlantName(p.displayName),
                      color: PLANT_COLORS[i % PLANT_COLORS.length],
                    })),
                ]}
                height={280}
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#0d1520] ring-1 ring-white/[0.06] overflow-hidden">
            <div className="px-5 py-3 border-b border-white/[0.06] flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="text-md font-semibold text-white">{isAdmin && co2Company ? `${co2Company.displayName} CO₂ 저감량` : 'CO₂ 저감량'}</h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  {co2Unit === 'day' ? `${co2Year}-${String(co2Month).padStart(2, '0')} 일별 CO₂ 저감 (tCO₂)` : `${co2Year} 월별 CO₂ 저감 (tCO₂)`}
                </p>
              </div>
              <div className="flex rounded-md bg-white/[0.04] p-0.5 ring-1 ring-white/[0.06]">
                {CO2_UNIT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setCo2Unit(opt.value)}
                    className={cn(
                      'rounded px-2.5 h-7 text-xs transition-colors',
                      co2Unit === opt.value ? 'bg-primary text-white font-medium' : 'text-slate-400 hover:text-white',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="px-5 py-4">
              {/* 누적 KPI 카드 — 금일 / 금월 / 금년 누적 (단위: tCO₂) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                <div className="rounded-lg bg-emerald-500/[0.06] ring-1 ring-emerald-500/30 p-3">
                  <p className="text-sm text-emerald-300/90">금일 CO₂ 저감</p>
                  <p className="text-xl font-semibold text-emerald-300 tabular-nums mt-1">
                    {co2TodayTon.toFixed(2)} <span className="text-emerald-300">tCO₂</span>
                  </p>
                </div>
                <div className="rounded-lg bg-white/[0.03] ring-1 ring-white/[0.06] p-3">
                  <p className="text-sm text-slate-300">금월 CO₂ 저감</p>
                  <p className="text-xl font-semibold text-white tabular-nums mt-1">
                    {co2ThisMonthTon.toFixed(2)} <span className="text-white">tCO₂</span>
                  </p>
                </div>
                <div className="rounded-lg bg-white/[0.03] ring-1 ring-white/[0.06] p-3">
                  <p className="text-sm text-slate-300">금년 누적</p>
                  <p className="text-xl font-semibold text-white tabular-nums mt-1">
                    {co2YtdTon.toFixed(2)} <span className="text-white">tCO₂</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
                  {multiKind && !isAdmin ? (
                  <span className="text-sm font-medium text-white">{CONTRACT_KIND_LABEL[kindSel]}</span>
                  ) : isAdmin ? (
                  <div className="w-48">
                    <Select
                      options={companyOptions}
                      value={co2Company?.key ?? ''}
                      placeholder="기업 선택"
                      onChange={(e) => setCo2CompanyKey(e.target.value)}
                      className="h-7 text-xs"
                    />
                  </div>
                  ) : (
                  /* 발전소 칩 — 발전소 발전·공급 차트의 칩과 같은 디자인 (색 점 · 켜짐 × / 꺼짐 +) */
                  <div className="flex flex-wrap gap-1.5">
                    {co2Plants.map((pl, i) => {
                      const on = !co2Off.has(pl.key);
                      const color = PLANT_COLORS[i % PLANT_COLORS.length];
                      return (
                        <button
                          key={pl.key}
                          type="button"
                          onClick={() => toggleCo2Plant(pl.key)}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition-colors',
                            on
                              ? 'bg-white/[0.06] text-white ring-white/[0.12] hover:bg-white/[0.10]'
                              : 'bg-transparent text-slate-600 ring-white/[0.06] hover:text-slate-400',
                          )}
                          aria-pressed={on}
                        >
                          <span className="h-2 w-2 rounded-full shrink-0 transition-opacity" style={{ backgroundColor: color, opacity: on ? 1 : 0.3 }} />
                          {shortPlantName(pl.displayName)}
                          {on ? <X size={10} className="opacity-70" /> : <Plus size={10} className="opacity-50" />}
                        </button>
                      );
                    })}
                  </div>
                  )}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => co2Step(-1)}
                      className="flex h-7 w-7 items-center justify-center rounded-md bg-white/[0.04] text-slate-400 hover:text-white hover:bg-white/[0.08] ring-1 ring-white/[0.06]"
                      aria-label="이전"
                    >
                      <ChevronLeft size={13} />
                    </button>
                    <span className="text-sm font-semibold text-white tabular-nums px-1 min-w-[88px] text-center">
                      {co2Unit === 'day' ? `${co2Year}-${String(co2Month).padStart(2, '0')}` : `${co2Year}`}
                    </span>
                    <button
                      type="button"
                      disabled={co2AtLatest}
                      onClick={() => co2Step(1)}
                      className={cn(
                        'flex h-7 w-7 items-center justify-center rounded-md ring-1 ring-white/[0.06]',
                        co2AtLatest
                          ? 'bg-white/[0.02] text-slate-600 cursor-not-allowed'
                          : 'bg-white/[0.04] text-slate-400 hover:text-white hover:bg-white/[0.08]',
                      )}
                      aria-label="다음"
                    >
                      <ChevronRight size={13} />
                    </button>
                  </div>
              </div>
              {/* 선 아래를 칠한 면 그래프 — 관리자: 고른 회사 한 선, 그 외: 계약 발전소별 선 (한일튜브 자가소비·onsite) */}
              <RmsAreaLineChart
                data={co2ChartData}
                xKey="x"
                stacked={false}
                areas={
                  isAdmin
                    ? [{ key: 'hanil', name: `${co2MainLabel} (tCO₂)`, color: CO2_LINES[0].color }]
                    : co2Plants
                        .map((pl, i) => ({ pl, i }))
                        .filter(({ pl }) => co2Targets.includes(pl))
                        .map(({ pl, i }) => ({
                          key: pl.key,
                          name: `${shortPlantName(pl.displayName)} (tCO₂)`,
                          color: PLANT_COLORS[i % PLANT_COLORS.length],
                        }))
                }
                height={260}
              />
            </div>
          </div>

        </>
      )}
    </div>
  );
}
