'use client';

import { BackButton } from '@/components/layout/PageTitle';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { RmsAreaChart, RmsLineChart } from '@/components/ui/Chart';
import { SectionCard } from '@/components/features';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { ContractBadge, SourceBadge, StatusBadge } from '@/components/ui/Design';
import { CONTRACT_KIND, contractSplitOf } from '@/lib/design';
import { useEnergySettings } from '@/hooks/common/useSettings';
import type { EnergySource, PlantStatus, InverterStatus, PlantConnectionStatus, PlantContractKind } from '@/types/monitoring';
import { useMonitoringPlantDetail, useMonitoringPlantHistory, useMonitoringPlants } from '@/hooks/monitoring/useMonitoring';
import { useMyPlantMatcher, filterPlantsByOwnership } from '@/hooks/monitoring/useMyPlantFilter';
import { contractDisplayName, expandByContract } from '@/lib/contract-plants';
import { ConnectionBanner, InverterDetailSection } from '@/components/features/monitoring/InverterPanels';
import { PpaOpInfo } from '@/components/features/monitoring/PpaSchedule';
import { FuelCellDetail, OrcDetail } from '@/components/features/monitoring/HeatPlantPanels';
import { EvChargerDetail } from '@/components/features/monitoring/EvChargerPanels';
import { useHydrateTradingPoc, useTradingPocStore } from '@/stores/useTradingPocStore';
import { unitDay } from '@/lib/generation';


/** 발전소 상세에 쓰는 값 — 화면은 하나다(표의 발전소 · 새 계약 발전소 모두 같은 구성). 표에 없는 발전소용 옛 화면은 지웠다(2026-12-01) */
interface MockPlantDetail {
  id: number;
  name: string;
  type: EnergySource;
  status: PlantStatus;
  capacity: number;
  currentOutput: number;
  address: string;
  todayGeneration: number;
  connectionStatus?: PlantConnectionStatus;
  inverters?: InverterStatus[];
  contractType?: string;
  contractTypes?: string[];
  contracts?: { kind: string; capacityKw: number }[];
}


const MAX_REALTIME_POINTS = 120;

/** 이력 점(시간별) → 기간 발전량. dailyEnergy 는 그날 누적값이라 하루 최댓값의 합이 기간 발전량 */
function sumDailyEnergy(points: { time: string; dailyEnergy: number }[] | undefined): number {
  if (!points?.length) return 0;
  const byDay = new Map<string, number>();
  for (const p of points) byDay.set(p.time.slice(0, 10), Math.max(byDay.get(p.time.slice(0, 10)) ?? 0, p.dailyEnergy ?? 0));
  let total = 0;
  byDay.forEach((v) => (total += v));
  return Math.round(total);
}

interface RealtimePoint {
  [key: string]: string | number;
  time: string;
  dcPower: number;
  acPower: number;
  dailyEnergy: number;
}

function useRealtimeAccumulator(inverters: InverterStatus[] | undefined) {
  const [points, setPoints] = useState<RealtimePoint[]>([]);
  const lastDataRef = useRef<string>('');

  useEffect(() => {
    if (!inverters || inverters.length === 0) return;
    const latestDataAt = inverters.reduce((latest, inv) => (inv.lastDataAt > latest ? inv.lastDataAt : latest), '');
    if (latestDataAt === lastDataRef.current) return;
    lastDataRef.current = latestDataAt;

    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    const dcPower = +inverters.reduce((s, inv) => s + inv.dc.power, 0).toFixed(1);
    const acPower = +inverters.reduce((s, inv) => s + inv.ac.power, 0).toFixed(1);
    const dailyEnergy = +inverters.reduce((s, inv) => s + inv.dailyEnergy, 0).toFixed(1);

    setPoints((prev) => [...prev.slice(-(MAX_REALTIME_POINTS - 1)), { time, dcPower, acPower, dailyEnergy }]);
  }, [inverters]);

  return points;
}

/* ── Main Page ── */

export default function PlantDetailPage() {
  const { id } = useParams<{ id: string }>();
  // 목록에서 계약 행을 골라 들어오면 그 계약만 보여준다 (?contract=SELF_CONSUMPTION | ONSITE)
  const selectedContract = useSearchParams().get('contract') as PlantContractKind | null;
  const numId = Number(id);
  const { data: apiPlant, isError } = useMonitoringPlantDetail(numId);
  // 계약 유형별 단가 — 자가소비는 한전 단가(절감액), 온사이트는 PPA 계약 단가(PPA 요금). 관리자 에너지 설정값
  const { data: energySettings } = useEnergySettings();
  const unitPriceOf = (key: string) => Number((energySettings as any)?.[key] ?? 0);
  // 월·년 발전량 — 금월 1일~금일, 금년 1월 1일~금일 이력
  const periodRange = useMemo(() => {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    return { monthFrom: `${today.slice(0, 7)}-01`, yearFrom: `${now.getFullYear()}-01-01`, today };
  }, []);
  const { data: monthHistory } = useMonitoringPlantHistory(numId, periodRange.monthFrom, periodRange.today);
  const { data: yearHistory } = useMonitoringPlantHistory(numId, periodRange.yearFrom, periodRange.today);
  const monthEnergy = useMemo(() => sumDailyEnergy(monthHistory as any), [monthHistory]);
  const yearEnergy = useMemo(() => sumDailyEnergy(yearHistory as any), [yearHistory]);
  // 돌아갈 목록이 있는지 — 발전소가 1개인 역할(발전사업자)은 목록 화면이 없으므로 뒤로 버튼도 없다
  const { data: allPlants } = useMonitoringPlants();
  const myPlantMatcher = useMyPlantMatcher();
  // 계약 단위 항목이 2개 이상이면 돌아갈 목록이 있다 (한일튜브는 자가소비·onsite 두 항목)
  const hasPlantList = useMemo(() => expandByContract(filterPlantsByOwnership(allPlants ?? [], myPlantMatcher)).length > 1, [allPlants, myPlantMatcher]);
  const realtimeSeries = useRealtimeAccumulator((apiPlant as any)?.inverters);
  // PPA 계약 기업 — 인버터 원격 운전(쉬는 날 자동 OFF)
  useHydrateTradingPoc();
  const ppaCompanyId = useTradingPocStore((s) => s.contracts.find((c) => c.kind === 'ONSITE' && c.status === 'ACTIVE' && c.plantId === numId)?.consumerCompanyId);
  // PPA 금월 금액 — 그 계약의 단가 × 인버터가 꺼진 시간을 뺀 금월 발전량(청구서 · 대시보드와 같은 식, 2026-12-01)
  const ppaContractPrice = useTradingPocStore((s) => s.contracts.find((c) => c.kind === 'ONSITE' && c.status === 'ACTIVE' && c.plantId === numId)?.unitPrice);
  const ppaMonthKwhOf = (unitKw: number, todayOnly = false) => {
    const hourNow = new Date().getHours();
    let sum = 0;
    const lastDay = Number(periodRange.today.slice(8, 10));
    for (let d = todayOnly ? lastDay : 1; d <= lastDay; d++) {
      const date = `${periodRange.today.slice(0, 8)}${String(d).padStart(2, '0')}`;
      const day = unitDay(numId, unitKw, 'ONSITE', date);
      sum += date === periodRange.today ? day.hourly.reduce((a, v, h) => (h <= hourNow ? a + v : a), 0) : day.kwh;
    }
    return Math.round(sum);
  };

  const historyRange = useMemo(() => {
    const now = new Date();
    const to = now.toISOString();
    const from = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
    return { from, to };
  }, []);
  const { data: historyData } = useMonitoringPlantHistory(
    numId,
    historyRange.from,
    historyRange.to,
  );

  // 그래프 가로축은 24시간제 'HH:00' — 오전 · 오후를 쓰지 않는다(2026-11-25 사용자)
  const hhmm = (t: string) => `${t.slice(11, 13)}:${t.slice(14, 16)}`;
  // 최근 24시간 — 지금부터 24시간 전까지만. 이력은 날짜 단위로 통째로 와서(어제 0~23시 + 오늘 0~23시) 그대로 그리면 이틀 치가 이어 붙고 아직 오지 않은 시간까지 나온다
  const last24 = useMemo(() => {
    const to = Date.now();
    const from = to - 24 * 60 * 60 * 1000;
    return (historyData ?? []).filter((pt) => {
      const t = new Date(pt.time).getTime();
      return t > from && t <= to;
    });
  }, [historyData]);

  const plant: MockPlantDetail =
    !isError && apiPlant
      ? {
          id: (apiPlant as any).id ?? numId,
          name: (apiPlant as any).name ?? '',
          type: ((apiPlant as any).type ?? 'SOLAR') as EnergySource,
          status: ((apiPlant as any).status ?? 'NORMAL') as PlantStatus,
          capacity: (apiPlant as any).capacity ?? 0,
          currentOutput: (apiPlant as any).currentOutput ?? 0,
          address: (apiPlant as any).address ?? '',
          todayGeneration: (apiPlant as any).dailyEnergy ?? (apiPlant as any).todayGeneration ?? 0,
          connectionStatus: (apiPlant as any).connectionStatus,
          inverters: (apiPlant as any).inverters,
          contractType: (apiPlant as any).contractType,
          contractTypes: (apiPlant as any).contractTypes,
          contracts: (apiPlant as any).contracts,
        }
      : (undefined as any);
  if (!plant) return null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <Breadcrumb items={[{ label: '통합관제', path: '/dashboard' }, { label: '발전소 상세' }]} />
      <div className="flex items-center gap-3">
        {hasPlantList && (
          <BackButton href="/monitoring/plant" label="발전소 목록으로" />
        )}
        <div className="flex-1">
          <h1 className="text-xl font-bold text-white">
            {contractDisplayName(plant.name, selectedContract ?? undefined, contractSplitOf(plant).length > 1)}
          </h1>
          <div className="flex items-center gap-2 mt-1">
            <SourceBadge type={plant.type} />
            {/* 계약 유형 — 목록에서 고른 계약 하나, 바로 들어왔으면 이 발전소의 계약 전부 */}
            {(selectedContract && contractSplitOf(plant).some((c) => c.kind === selectedContract)
              ? [selectedContract]
              : contractSplitOf(plant).map((c) => c.kind)
            ).map((k) => (
              <ContractBadge key={k} kind={k} className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5" />
            ))}
            <StatusBadge status={plant.status} />
            <span className="text-sm text-slate-400">{plant.address}</span>
          </div>
        </div>
      </div>

      {/* 연료전지 · ORC — 인버터가 없어 계측 구조가 다르다(호기 · 모듈 · 열 계통) */}
      {plant.type === 'FUEL_CELL' && <FuelCellDetail />}
      {plant.type === 'ORC' && <OrcDetail />}
      {plant.type === 'EV_CHARGER' && <EvChargerDetail />}

      {/* 연결 상태 줄 */}
      {plant.type === 'SOLAR' && plant.connectionStatus && (
        <ConnectionBanner status={plant.connectionStatus} plantId={numId} />
      )}

      {plant.type === 'SOLAR' && (<>
      {/* 계약별로 행을 나눈다 — 자가소비 / PPA 각각 KPI 한 줄. 출력·발전량은 계약 용량 비율로 배분(계약별 계측 없음) */}
      <div className="space-y-5">
        {(() => {
          const split = contractSplitOf(plant);
          const total = split.reduce((s, c) => s + c.capacityKw, 0) || plant.capacity || 1;
          const all = split.length > 0 ? split : [{ kind: undefined as PlantContractKind | undefined, capacityKw: plant.capacity }];
          // 목록에서 고른 계약만 — 없거나 안 맞으면 전부
          const picked = all.filter((c) => c.kind === selectedContract);
          const rows = picked.length > 0 ? picked : all;
          const card = (label: string, value: string, sub?: string) => (
            <div key={label} className="rounded-lg border border-accent/20 bg-surface-card p-4">
              <p className="text-sm text-slate-300 mb-1">{label}</p>
              <p className="text-2xl font-bold text-white tabular-nums">{value}</p>
              {sub && <p className="mt-1 text-xs text-slate-300 tabular-nums">{sub}</p>}
            </div>
          );
          return rows.map((c) => {
            const share = c.capacityKw / total;
            const meta = c.kind ? CONTRACT_KIND[c.kind] : undefined;
            const output = Math.round(plant.currentOutput * share);
            // PPA 는 금일 발전량도 꺼진 시간을 뺀 값 — 금월 발전량 · 금월 금액과 같은 식이어야 금일이 금월보다 커지지 않는다
            const energy = c.kind === 'ONSITE' ? ppaMonthKwhOf(c.capacityKw, true) : Math.round(plant.todayGeneration * share);
            const cumulative = Math.round(((apiPlant as any)?.totalEnergy ?? 0) * share);
            const month = c.kind === 'ONSITE' ? ppaMonthKwhOf(c.capacityKw) : Math.round(monthEnergy * share);
            const year = Math.round(yearEnergy * share);
            // onsite — 금월 발전량 × 계약 단가 = SPC 에 납부하는 금액
            const ppaPrice = ppaContractPrice || unitPriceOf(CONTRACT_KIND.ONSITE.priceKey);
            const payment = Math.round(month * ppaPrice);
            const isOnsite = c.kind === 'ONSITE';
            return (
              <section key={c.kind ?? 'all'} className="space-y-2">
                {/* 계약 유형은 헤더 배지로 보인다. 두 계약을 한 화면에 같이 볼 때만 행을 구분하는 제목을 둔다 */}
                {rows.length > 1 && meta && <h2 className="text-base font-bold text-white">{meta.label}</h2>}
                {/* 자가소비: 설비 용량 · 현재 출력 · 금일 발전량 · 누적 발전량 · 년 발전량 · 월 발전량
                    PPA:  설비 용량 · 현재 출력 · 금일 발전량 · 누적 발전량 · 월 발전량 · 금월 금액(대시보드와 같은 이름, 2026-11-25 사용자) */}
                {/* 3 + 3 두 줄 */}
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                  {card('설비 용량', `${c.capacityKw.toLocaleString()} kW`)}
                  {card('현재 출력', `${output.toLocaleString()} kW`)}
                  {card('금일 발전량', `${energy.toLocaleString()} kWh`)}
                  {card('누적 발전량', `${cumulative.toLocaleString()} kWh`)}
                  {isOnsite
                    ? [
                        card('월 발전량', `${month.toLocaleString()} kWh`),
                        card('금월 금액', `${payment.toLocaleString()} 원`, `금월 ${month.toLocaleString()} kWh × ₩${ppaPrice.toLocaleString()}/kWh`),
                      ]
                    : [card('년 발전량', `${year.toLocaleString()} kWh`), card('월 발전량', `${month.toLocaleString()} kWh`)]}
                </div>
              </section>
            );
          });
        })()}
      </div>

      {/* 금일 발전량 추이 */}
      {historyData && historyData.length > 0 ? (
        <RmsAreaChart
          data={last24.map((p) => ({ time: hhmm(p.time), energy: +p.dailyEnergy.toFixed(1) }))}
          xKey="time"
          areas={[{ key: 'energy', name: '누적 발전량 (kWh)', color: '#10B981' }]}
          title="금일 발전량 추이"
          description="최근 24시간"
          height={280}
        />
      ) : (
        <div className="rounded-lg border border-accent/20 bg-surface-card p-8 text-center h-[280px] flex items-center justify-center">
          <p className="text-sm text-slate-500">발전량 데이터를 수집 중입니다.</p>
        </div>
      )}

      {/* 실시간 출력 추이 + 24시간 출력 추이 */}
      {historyData && historyData.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <RmsLineChart
            data={realtimeSeries}
            xKey="time"
            lines={[
              { key: 'dcPower', name: 'DC 전력 (kW)', color: '#F59E0B' },
              { key: 'acPower', name: 'AC 전력 (kW)', color: '#3B82F6' },
            ]}
            title="실시간 출력 추이"
            description="60초 간격 수집"
            height={220}
          />
          <RmsAreaChart
            data={last24.map((p) => ({ time: hhmm(p.time), output: +p.acPower.toFixed(1) }))}
            xKey="time"
            areas={[{ key: 'output', name: 'AC 출력 (kW)', color: '#2563EB' }]}
            title="24시간 출력 추이"
            description="1분 간격 수집"
            height={220}
          />
        </div>
      ) : (
        <div className="rounded-lg border border-accent/20 bg-surface-card p-8 text-center">
          <p className="text-sm text-slate-500">출력 이력 데이터를 수집 중입니다. 잠시 후 차트가 표시됩니다.</p>
        </div>
      )}

      {/* PPA — 발전사업자는 인버터 원격 운전, 그 밖(관리자 · 전기사용자)은 운전 안내만 */}
      {ppaCompanyId !== undefined && (!selectedContract || selectedContract === 'ONSITE') && (
        <>
          <PpaOpInfo companyId={ppaCompanyId} />
        </>
      )}

      {/* 인버터 상세 */}
      {plant.inverters && plant.inverters.length > 0 && (
        <SectionCard title="인버터 상세 현황" description={`${plant.inverters.length}대`} noPadding>
          <InverterDetailSection inverters={plant.inverters} flush />
        </SectionCard>
      )}
      </>)}

    </div>
  );
}
