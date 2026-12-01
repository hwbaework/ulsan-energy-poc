/**
 * POC 픽스처 — 주요 화면(통합관제 지도·대시보드·전기사용자)이 비어 보이지 않을 정도의 최소 데이터.
 * 나머지 엔드포인트는 라우터의 기본 빈 응답으로 처리된다.
 */
import { registerMock, pageOf } from './registry';
import { demoStorage } from '@/lib/ssr-storage';
import { NOTIFICATION_CATALOG, notifPathOf, notifResolveNameOf, type NotifAccount } from '@/lib/notification-catalog';
import { getPersona } from '@/lib/persona';
import { LASEE_PLANTS } from '@/constants/plant-mapping';
import { DEMO_COMPANIES, FACILITY_COMPANIES, JOINED_ONLY_COMPANY, KW, PENDING_SIGNUP_COMPANY, demoCapacityKw, demoCompany } from '@/data/companies';
import { DX_SENSORS } from '@/lib/dx';
import { ENERGY_SETTINGS_SEED } from '@/data/energy-settings';
import { isDocMode } from '@/lib/demo-mode';
import { dayIndexOf, plantHourlyKw, weatherFactor } from '@/lib/generation';
import { useAuthStore } from '@/stores/useAuthStore';
import type { LaseeMonitoringPlant } from '@/api/monitoring/monitoring';
import type { MonitoringConsumer, PlantContractKind, PlantAnomalySummary } from '@/types/monitoring';
import type { PowerStation } from '@/types/power-station';
import type { ConsumerSite } from '@/types/consumer';
import { HOLIDAYS_SEED, type Holiday } from '@/lib/op-calendar';
import { TARIFF_YEAR_SEED, cleanBook, type TariffYear, type TariffYearTable } from '@/lib/solar-sim';
import { activeWeatherWarnings } from '@/lib/weather-warning';
import { buildRe100Notifications } from './re100Notifications';
import { useTradingPocStore } from '@/stores/useTradingPocStore';
import { hasEverContracted, isPreContractPath } from '@/lib/pre-contract';
import { FIELD_LABEL, useCompanyChangeStore } from '@/stores/useCompanyChangeStore';
import { COMPANIES, USERS, canReadMenuPath } from './adminFixtures'; // 관리(ADMIN) 축 목업 + 역할별 메뉴 권한
import { FC_CAPACITY_KW, ORC_CAPACITY_KW, fuelCellAt, fuelCellTodayKwh, orcAt, orcTodayKwh } from '@/lib/heat-plants';

const NOW = '2026-09-15T10:00:00';

/* ── 발전소·발전자산 (울산미포 7개소 — DT정리 v0.84 "2. 건물" 기준) ─────── */
/** 발전소 상태 데모 — 건호이엔씨는 미조치 이상감지 1건 */
const SOLAR_STATUS: Record<number, LaseeMonitoringPlant['status']> = { 17513: 'ANOMALY' };
const PLANT_SPECS: Record<
  number,
  { type: 'SOLAR' | 'ORC' | 'FUEL_CELL' | 'EV_CHARGER'; capacity: number; status: LaseeMonitoringPlant['status']; contract?: PlantContractKind; contracts?: PlantContractKind[]; split?: { kind: PlantContractKind; capacityKw: number }[] }
> = {
  // 태양광 6개소 — 용량 · 계약 유형은 기업 기준표(data/companies)에서. 자가소비와 PPA 가 모두 있으면(한일튜브) 계약별로 나눈다
  ...Object.fromEntries(
    DEMO_COMPANIES.map((c) => {
      const mixed = c.units.length > 1;
      const main: PlantContractKind = mixed ? 'ONSITE' : (c.units[0]?.kind ?? 'SELF_CONSUMPTION');
      return [
        c.plantId,
        {
          type: 'SOLAR' as const,
          capacity: demoCapacityKw(c.id),
          status: SOLAR_STATUS[c.plantId] ?? ('NORMAL' as const),
          contract: main,
          ...(mixed ? { contracts: c.units.map((u) => u.kind), split: c.units.map((u) => ({ ...u })) } : {}),
        },
      ];
    }),
  ),
  17601: { type: 'FUEL_CELL', capacity: FC_CAPACITY_KW, status: 'NORMAL' }, // 연료전지 — 계약 유형 없음 · 39.6MW(사업계획서)
  17602: { type: 'ORC', capacity: ORC_CAPACITY_KW, status: 'NORMAL' }, // ORC — 계약 유형 없음 · 150kW × 12대 = 1.8MW(발표자료 p.12, 전에는 사업계획서 p.45 의 180kW, 수령 태그 ORC#1~#12)
  17603: { type: 'EV_CHARGER', capacity: 0, status: 'NORMAL' }, // EV 충전설비 6대 — 한 대당 용량은 자료에 없어 넣지 않는다(lib/ev-chargers)
};

function inverter(n: number, capacity: number, ratio: number, dailyEnergy: number): LaseeMonitoringPlant['inverters'][number] {
  const power = Math.round(capacity * ratio);
  return {
    number: n,
    capacity,
    connectionState: 'NORMAL',
    lastDataAt: NOW,
    dc: { voltage: 612, current: Math.round((power * 1000) / 612), power },
    ac: { voltR: 380, voltS: 381, voltT: 379, currentR: 120, currentS: 118, currentT: 121, power },
    powerFactor: 0.98,
    frequency: 60,
    dailyEnergy,
    totalEnergy: Math.round(capacity * 1650),
    statusMessages: [], // 비어 있어야 정상. 메시지가 있으면 화면이 알람(경고 배너·빨간 배지)으로 취급한다
  };
}

const PLANT_ADDRESS: Record<number, string> = {
  ...Object.fromEntries(DEMO_COMPANIES.map((c) => [c.plantId, c.address])),
  17601: '울산 남구 상개동 427-5',
  17602: '울산 남구 사평로 119',
  17603: '울산국가산단 통합안전관리센터',
};

/** 오늘(한국 시각) 0시부터 지금 시각까지 발전량 — 발전 이력과 같은 식 */
function todaySoFarKwh(capacityKw: number, plantId: number): number {
  const kst = new Date(Date.now() + 9 * 3600_000);
  const hourNow = kst.getUTCHours();
  return plantHourlyKw(capacityKw, plantId, kst.toISOString().slice(0, 10)).reduce((a, v, h) => (h <= hourNow ? a + v : a), 0);
}

type PlantSpec = (typeof PLANT_SPECS)[number];
/** 발전소 한 곳 — 번호 · 이름 · 설비(용량 · 계약 유형)로 통합관제 발전소 한 줄을 만든다. 시드 발전소와 새 계약으로 생긴 발전소가 같은 식 */
function buildPlant(p: { laseeId: number; name: string }, idx: number, spec: PlantSpec, address?: string): LaseeMonitoringPlant {
  const ratio = spec.status === 'MAINTENANCE' ? 0 : spec.status === 'WARNING' ? 0.42 : 0.68 + (idx % 3) * 0.06;
  // 인버터 수 — 태양광은 DX 센서 수와 같게(센서 1개 = 인버터 1대: 한일튜브 · 용인금속 4대, 나머지 1대). 예지보전 · 안전 · 이상 감지의 '인버터 #n'과 같은 번호(2026-11-30 사용자).
  // 연료전지 · ORC 는 센서가 없어 예전처럼 2대
  const sensorCount = DX_SENSORS.filter((s) => s.plantId === p.laseeId).length;
  // EV 충전설비는 발전 설비가 아니라 인버터가 없다(충전기는 lib/ev-chargers)
  const invCount = spec.type === 'SOLAR' ? Math.max(1, sensorCount) : spec.type === 'EV_CHARGER' ? 0 : 2;
  const invCap = invCount ? Math.round((spec.capacity / invCount) * 100) / 100 : 0;
  const invNumbers = Array.from({ length: invCount }, (_, i) => i + 1);
  // 금일 발전량 — 발전 이력(lib/generation)의 오늘 지금까지 합. 카드와 그래프가 같은 값(따로 두던 '용량 × 3.1' 뺌, 2026-11-30)
  const todayKwh = spec.type === 'SOLAR' ? todaySoFarKwh(spec.capacity, p.laseeId) : 0;
  return {
    plantId: p.laseeId,
    name: p.name,
    type: spec.type,
    status: spec.status,
    address: address ?? PLANT_ADDRESS[p.laseeId] ?? '울산광역시 남구',
    capacity: spec.capacity,
    currentOutput: Math.round(spec.capacity * ratio),
    contractType: spec.contract,
    contractTypes: spec.contracts ?? (spec.contract ? [spec.contract] : undefined),
    // 계약별 용량 — 혼합 계약만 분할, 단일 계약은 설비 전체
    contracts: spec.split ?? (spec.contract ? [{ kind: spec.contract, capacityKw: spec.capacity }] : undefined),
    dailyEnergy: todayKwh,
    totalEnergy: Math.round(spec.capacity * 1650),
    connectionStatus: {
      rtuPower: 'ON',
      rtuConnection: spec.status === 'MAINTENANCE' ? 'ERROR' : 'NORMAL',
      inverterConnections: invNumbers.map((n) => ({ number: n, state: n === invCount && spec.status === 'WARNING' ? ('ERROR' as const) : ('NORMAL' as const) })),
    },
    inverters: invNumbers.map((n) => inverter(n, invCap, ratio, Math.round(todayKwh / Math.max(1, invCount)))),
  };
}

export const PLANTS: LaseeMonitoringPlant[] = LASEE_PLANTS.map((p, idx): LaseeMonitoringPlant =>
  buildPlant(p, idx, PLANT_SPECS[p.laseeId] ?? { type: 'SOLAR', capacity: 300, status: 'NORMAL', contract: 'SELF_CONSUMPTION' }),
).map((p) => {
  // 연료전지 · ORC — 목록 · 지도의 현재 출력 · 금일 발전량을 상세 화면(heat-plants)과 같은 값으로
  const now = new Date();
  if (p.type === 'FUEL_CELL')
    return { ...p, currentOutput: Math.round(fuelCellAt(now).reduce((s, u) => s + u.powerKw, 0)), dailyEnergy: fuelCellTodayKwh(now) };
  if (p.type === 'ORC') return { ...p, currentOutput: Math.round(orcAt(now).grossKw), dailyEnergy: orcTodayKwh(now).gross };
  return p;
});

/**
 * 새 계약으로 생긴 발전소 — 전력거래에서 승인된 계약 중 시드 발전소에 없는 것(화면에서 새로 신청해 승인된 계약).
 * 계약 하나 = 발전소 하나, 용량 · 계약 유형 · 주소는 계약 값. 발전량은 시드 발전소와 같은 식(lib/generation)이라 청구서 · 온실가스와 같은 값이 나온다.
 * 좌표가 없어 지도에는 표시되지 않는다(목록 · 대시보드 · 발전소 상세에는 나온다)
 */
function contractPlants(): LaseeMonitoringPlant[] {
  return useTradingPocStore
    .getState()
    .contracts.filter((c) => c.status === 'ACTIVE' && c.plantId != null && !PLANTS.some((p) => p.plantId === c.plantId))
    .map((c, i) => {
      const built = buildPlant(
        { laseeId: c.plantId!, name: c.plantName || c.consumerCompanyName },
        PLANTS.length + i,
        { type: 'SOLAR', capacity: c.capacityKw, status: 'NORMAL', contract: c.kind },
        c.address,
      );
      // 누적 발전량 — 승인된 때부터 지금까지의 합(시드 발전소의 '용량 × 1,650'은 여러 해 운영한 값이라 오늘 생긴 발전소에는 맞지 않는다)
      const total = kwhSince(c.capacityKw, c.plantId!, c.signedAt ?? c.createdAt);
      const n = Math.max(1, built.inverters?.length ?? 1);
      return { ...built, totalEnergy: total, inverters: built.inverters?.map((inv) => ({ ...inv, totalEnergy: Math.round(total / n) })) };
    });
}
/** 그 시각부터 지금까지의 발전량(kWh) — 날마다 시간별 출력의 합. 시작 전 시간은 발전량 식(lib/generation)이 이미 0으로 둔다 */
function kwhSince(capacityKw: number, plantId: number, sinceIso: string): number {
  const kst = new Date(Date.now() + 9 * 3600_000);
  const today = kst.toISOString().slice(0, 10);
  const hourNow = kst.getUTCHours();
  let sum = 0;
  for (let d = new Date(`${sinceIso.slice(0, 10)}T00:00:00Z`); ; d.setUTCDate(d.getUTCDate() + 1)) {
    const date = d.toISOString().slice(0, 10);
    if (date > today) break;
    plantHourlyKw(capacityKw, plantId, date).forEach((v, h) => {
      if (date < today || h <= hourNow) sum += v;
    });
  }
  return Math.round(sum);
}
/**
 * 그날의 시간별 출력(kW, 24칸) — 발전원마다 자기 식으로.
 * 태양광은 lib/generation, 연료전지 · ORC 는 lib/heat-plants(그 시각의 값). EV 충전설비는 발전 설비가 아니라 0.
 * 전에는 이력 · 예측이 발전원과 상관없이 태양광 식이라, 연료전지 대시보드가 낮에만 솟는 곡선에 금월 발전량이 금일보다 작았다(2026-12-01 사용자)
 */
function hourlyKwOf(p: Pick<LaseeMonitoringPlant, 'type' | 'capacity' | 'plantId'>, dateStr: string): number[] {
  if (p.type === 'SOLAR') return plantHourlyKw(p.capacity, p.plantId, dateStr);
  if (p.type !== 'FUEL_CELL' && p.type !== 'ORC') return Array.from({ length: 24 }, () => 0);
  return Array.from({ length: 24 }, (_, h) => {
    const t = new Date(`${dateStr}T${String(h).padStart(2, '0')}:00:00+09:00`);
    return Math.round(p.type === 'ORC' ? orcAt(t).grossKw : fuelCellAt(t).reduce((a, u) => a + u.powerKw, 0));
  });
}
/** 지금 이 시각의 출력(kW) — 발전 이력과 같은 식의 지금 시간 값 */
function nowOutputKw(capacityKw: number, plantId: number): number {
  const kst = new Date(Date.now() + 9 * 3600_000);
  return plantHourlyKw(capacityKw, plantId, kst.toISOString().slice(0, 10))[kst.getUTCHours()] ?? 0;
}
/**
 * 지금 값으로 — 현재 출력 · 금일 발전량 · 인버터 출력은 부를 때마다 다시 계산한다.
 * 전에는 현재 출력이 '용량 × 고정 비율'이라 밤에도 값이 있고 발전량과 따로 놀았고, 금일 발전량은 화면을 처음 연 시각에 멈춰 있었다(2026-12-01)
 */
function live(p: LaseeMonitoringPlant): LaseeMonitoringPlant {
  const now = new Date();
  if (p.type === 'FUEL_CELL') return { ...p, currentOutput: Math.round(fuelCellAt(now).reduce((a, u) => a + u.powerKw, 0)), dailyEnergy: fuelCellTodayKwh(now) };
  if (p.type === 'ORC') return { ...p, currentOutput: Math.round(orcAt(now).grossKw), dailyEnergy: orcTodayKwh(now).gross };
  if (p.type !== 'SOLAR') return p;
  const out = p.status === 'MAINTENANCE' ? 0 : nowOutputKw(p.capacity, p.plantId);
  const today = todaySoFarKwh(p.capacity, p.plantId);
  const n = Math.max(1, p.inverters?.length ?? 1);
  const power = Math.round(out / n);
  return {
    ...p,
    currentOutput: out,
    dailyEnergy: today,
    inverters: p.inverters?.map((inv) => ({
      ...inv,
      dc: { ...inv.dc, power, current: Math.round((power * 1000) / 612) },
      ac: { ...inv.ac, power },
      dailyEnergy: Math.round(today / n),
    })),
  };
}
const allPlants = (): LaseeMonitoringPlant[] => [...PLANTS, ...contractPlants()].map(live);

registerMock(/^\/monitoring\/map\/plants$/, () => allPlants());
// 발전 이력 — 발전량 식은 src/lib/generation.ts 한 곳(청구서 · 데이터 마켓 · 온실가스도 같은 값을 쓴다)
registerMock(/^\/monitoring\/plants\/(\d+)\/history$/, ({ match, query }) => {
  const id = Number(match[1]);
  const plant = allPlants().find((p) => p.plantId === id) ?? PLANTS[0]!;
  // 날짜는 앞 10글자(YYYY-MM-DD)만 읽어 그 날짜 그대로 센다 — 시각이 붙은 값('2026-12-01T00:00:00')을 그대로 Date 로 만들면
  // 한국 시각이 UTC 로 바뀌며 하루 앞(11-30)부터 세어, 금월 발전량에 전날 하루치가 섞였다(2026-12-01)
  const dayOf = (v: string | null) => new Date(`${(v ?? '2026-09-15').slice(0, 10)}T00:00:00Z`);
  const from = dayOf(query.get('from'));
  const to = dayOf(query.get('to'));
  const points: { time: string; dcPower: number; acPower: number; dailyEnergy: number }[] = [];
  // 아직 오지 않은 시간은 이력에 없다 — 금일은 지금 시각까지만(전에는 금일 24시간이 다 들어가 금월 발전량이 금일 발전량보다 컸다, 2026-12-01)
  const kstNow = new Date(Date.now() + 9 * 3600_000);
  const todayStr = kstNow.toISOString().slice(0, 10);
  const hourNow = kstNow.getUTCHours();
  for (let d = new Date(from); d <= to; d.setUTCDate(d.getUTCDate() + 1)) {
    const dateStr = d.toISOString().slice(0, 10);
    if (dateStr > todayStr) break;
    let energy = 0;
    hourlyKwOf(plant, dateStr).forEach((ac, h) => {
      if (dateStr === todayStr && h > hourNow) return;
      energy += ac;
      points.push({
        time: `${dateStr}T${String(h).padStart(2, '0')}:00:00`,
        dcPower: Math.round(ac * 1.04),
        acPower: ac,
        dailyEnergy: energy,
      });
    });
  }
  return points;
});

/* ── 발전량 예측(아이티공간 연계 v1.1 6.3) — 다음 정시부터 36시간, 1시간 구간 P50·P10·P90 ──
   발전 이력과 같은 식(계절·그날 날씨 × 해 높이)에서 구름 흔들림만 뺀 값이 P50. 15분마다 발행 */
registerMock(/^\/external\/dx\/forecast$/, ({ query }) => {
  const id = Number(query.get('plantId') ?? 17514);
  const plant = allPlants().find((p) => p.plantId === id) ?? PLANTS[0]!;
  const now = Date.now();
  const issued = Math.floor(now / 900_000) * 900_000;
  const nextHour = Math.ceil((now + 1) / 3600_000) * 3600_000;
  const p = (n: number) => String(n).padStart(2, '0');
  const kstOf = (ms: number) => {
    const d = new Date(ms + 9 * 3600_000);
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:00`;
  };
  const items = Array.from({ length: 36 }, (_, i) => {
    const t = nextHour + i * 3600_000;
    const k = kstOf(t);
    const dateStr = k.slice(0, 10);
    const h = Number(k.slice(11, 13));
    const dayIdx = dayIndexOf(dateStr);
    const sun = Math.max(0, Math.sin(((h - 6) / 12) * Math.PI));
    // 태양광만 해 높이 · 날씨로 예측한다 — 연료전지 · ORC 는 그 시각의 운전 값 그대로
    const p50 = plant.type === 'SOLAR' ? Math.round(plant.capacity * 0.85 * sun * weatherFactor(dateStr, dayIdx, id) * 0.85 * 10) / 10 : (hourlyKwOf(plant, dateStr)[h] ?? 0);
    return { start: k, p50, p10: Math.round(p50 * 0.72 * 10) / 10, p90: Math.round(Math.min(plant.capacity, p50 * 1.14) * 10) / 10, issuedAt: kstOf(issued), modelVersion: 'pv-forecast v2' };
  });
  return { items };
});

/* ── 전기사용자 (지도 마커) ───────────────────────────────────── */
/** 전기사용자 — 기업 기준표의 6곳 그대로. RE 목표 · 월 수요 · 공급량은 근거 자료가 없어 넣지 않는다(2026-11-30 사용자) */
export const CONSUMERS: MonitoringConsumer[] = DEMO_COMPANIES.map((c, i) => ({
  id: i + 1,
  companyId: c.id,
  name: c.name,
  address: c.address,
  latitude: c.latitude,
  longitude: c.longitude,
}));
registerMock(/^\/monitoring\/map\/consumers$/, () => CONSUMERS);
registerMock(/^\/monitoring\/consumers\/(\d+)$/, ({ match }) => CONSUMERS.find((c) => c.id === Number(match[1])) ?? CONSUMERS[0]);

/* ── 계약 발전소 — 발전사업자·전기사용자 모두 발전소 1개(한일튜브)만 보유 ──── */
function stationOf(plant: LaseeMonitoringPlant, id: number, ownerCompanyId: number, ownerCompanyName: string): PowerStation {
  const coords = LASEE_PLANTS.find((l) => l.laseeId === plant.plantId);
  return {
    id,
    ownerCompanyId,
    ownerCompanyName,
    name: plant.name,
    generationType: plant.type,
    capacityKw: plant.capacity,
    address: plant.address,
    latitude: coords?.latitude,
    longitude: coords?.longitude,
    externalPlantId: String(plant.plantId),
    commissionedAt: '2024-03-01',
    status: 'ACTIVE',
    createdAt: NOW,
    updatedAt: NOW,
  };
}
// 계약 유형 2가지에 역할을 하나씩 — 발전사업자 = 온사이트 PPA(한일튜브) / 전기사용자 = 자가소비(한길)
const HANIL = PLANTS.find((p) => p.plantId === 17514) ?? PLANTS[0]!;
const HANGIL = PLANTS.find((p) => p.plantId === 17515) ?? PLANTS[0]!;
/** 발전사업자(한일튜브, 회사 4) 발전소 — 한일튜브 1개 (온사이트 PPA) */
export const POWER_STATIONS: PowerStation[] = [stationOf(HANIL, 1, 4, '한일튜브')];
/** 전기사용자(회사 2) 자가소비 발전소 — 한길 1개 */
export const CONSUMER_STATIONS: PowerStation[] = [stationOf(HANGIL, 101, 2, '한길')];
/** 미포테크(회사 9) 발전소 — PPA 계약만 있는 기업 */
const MIPO = PLANTS.find((p) => p.plantId === 17516) ?? PLANTS[0]!;
export const MIPO_STATIONS: PowerStation[] = [stationOf(MIPO, 2, 9, '미포테크')];
/**
 * 그 기업의 발전소 — 기업 기준표의 발전소 + 승인된 계약으로 생긴 발전소(화면에서 새로 승인된 계약도).
 * 전에는 한일튜브 · 한길 · 미포테크만 적혀 있어 다른 기업 계정과 새로 계약한 기업은 대시보드가 비었다(2026-11-30)
 */
registerMock(/^\/power-stations\/by-company\/(\d+)$/, ({ match }) => {
  const companyId = Number(match[1]);
  const fixed = companyId === 4 ? POWER_STATIONS : companyId === 2 ? CONSUMER_STATIONS : companyId === 9 ? MIPO_STATIONS : [];
  const ids = new Set<number>();
  const demo = DEMO_COMPANIES.find((x) => x.id === companyId);
  if (demo) ids.add(demo.plantId);
  // 설비만 있는 기업(연료전지 · ORC · EV 충전설비) — 계약은 없고 자기 설비 하나
  const facility = FACILITY_COMPANIES.find((x) => x.id === companyId);
  if (facility) ids.add(facility.plantId);
  let name = demo?.name ?? facility?.name ?? '';
  for (const ct of useTradingPocStore.getState().contracts) {
    if (ct.consumerCompanyId !== companyId || ct.status !== 'ACTIVE' || !ct.plantId) continue;
    ids.add(ct.plantId);
    name ||= ct.consumerCompanyName;
  }
  const have = new Set(fixed.map((st) => Number(st.externalPlantId)));
  const more = allPlants()
    .filter((pl) => ids.has(pl.plantId) && !have.has(pl.plantId))
    .map((pl, i) => stationOf(pl, companyId * 1000 + i, companyId, name));
  return [...fixed, ...more];
});
registerMock(/^\/power-stations$/, () => pageOf(POWER_STATIONS));
registerMock(/^\/power-stations\/(\d+)$/, ({ match }) => POWER_STATIONS.find((s) => s.id === Number(match[1])) ?? POWER_STATIONS[0]);

/* ── 전기사용자 사업장 ────────────────────────────────────── */
export const SITES: ConsumerSite[] = [
  // 계약전력 · 최대수요 · RE 비율은 근거 자료가 없어 넣지 않는다(2026-11-30 사용자)
  { id: 1, companyId: demoCompany(2).id, name: demoCompany(2).name, siteType: 'FACTORY', siteCode: 'ULS-01', address: demoCompany(2).address, status: 'ACTIVE' },
];
registerMock(/^\/consumer\/sites$/, () => pageOf(SITES));
registerMock(/^\/consumer\/sites\/(\d+)$/, ({ match }) => SITES.find((s) => s.id === Number(match[1])) ?? SITES[0]);

/* ── 공통 ─────────────────────────────────────────────── */
registerMock(/^\/me$/, () => useAuthStore.getState().user);
registerMock(/^\/me\/menus$/, () => []);
/* ── 알림 항목표 — src/lib/notification-catalog.ts 한 곳(개발팀 알림 기획 답변 2026-11-09). 웹 알림/이메일 설정은 메모리에 반영 ── */
const NOTIFICATION_EVENTS = NOTIFICATION_CATALOG.map((e) => ({
  eventKey: e.key,
  name: e.name,
  label: e.label,
  domain: e.domain,
  condition: e.condition,
  receivers: e.receivers,
  go: e.go,
  resolve: e.resolve,
  adminOnly: !!e.adminOnly,
  companyOnly: !!e.companyOnly,
  webOnly: !!e.webOnly,
}));
// 기본값: 웹 알림 전부 켬 · 이메일은 바로 처리해야 하는 것(설비 알림 · 거래 신청 · 가입 신청 · 자동결제 실패)만
// 저장값은 계정마다(이 아이디의 설정) — 사용자 id 로 나눠 메모리에
const defaultNotificationSettings = () => NOTIFICATION_CATALOG.map((e) => ({ eventKey: e.key, inAppEnabled: true, emailEnabled: !!e.emailDefault }));
// 새로 고쳐도 남게 브라우저 세션에 저장(전에는 메모리라 새로 고치면 사라졌다)
const NOTIF_SETTINGS_KEY = 'ulsan-notification-settings-v1';
type NotifSetting = { eventKey: string; inAppEnabled: boolean; emailEnabled: boolean };
let NOTIFICATION_SETTINGS_BY_USER: Record<number, NotifSetting[]> = {};
if (typeof window !== 'undefined') {
  try {
    NOTIFICATION_SETTINGS_BY_USER = JSON.parse(demoStorage.get(NOTIF_SETTINGS_KEY) ?? '{}') ?? {};
  } catch {
    /* 깨졌으면 기본값으로 */
  }
}
const settingsOfMe = () => {
  const uid = useAuthStore.getState().user?.id ?? 0;
  const base = defaultNotificationSettings();
  const saved = NOTIFICATION_SETTINGS_BY_USER[uid] ?? [];
  // 항목표가 늘어도 빠지는 항목이 없게 — 저장된 값 위에 기본값을 깐다
  NOTIFICATION_SETTINGS_BY_USER[uid] = base.map((b) => saved.find((x) => x.eventKey === b.eventKey) ?? b);
  return NOTIFICATION_SETTINGS_BY_USER[uid];
};
/** 이 계정이 웹 알림을 꺼 둔 종류인지 — 꺼 두면 알림 목록 · 안 읽음 수에서 빠진다 */
const inAppOff = (type: string) => settingsOfMe().find((x) => x.eventKey === type)?.inAppEnabled === false;
registerMock(/^\/notifications\/event-catalog$/, () => NOTIFICATION_EVENTS);
registerMock(/^\/notifications\/settings$/, () => settingsOfMe(), 'GET');
registerMock(/^\/notifications\/settings$/, ({ body }) => {
  const list = (Array.isArray(body) ? body : []) as { eventKey: string; inAppEnabled: boolean; emailEnabled: boolean }[];
  const mine = settingsOfMe();
  for (const s of list) {
    const cur = mine.find((x) => x.eventKey === s.eventKey);
    if (cur) {
      cur.inAppEnabled = !!s.inAppEnabled;
      cur.emailEnabled = !!s.emailEnabled;
    }
  }
  try {
    demoStorage.set(NOTIF_SETTINGS_KEY, JSON.stringify(NOTIFICATION_SETTINGS_BY_USER));
  } catch {
    /* 저장 못 하면 이번 화면에서만 */
  }
  return {};
}, 'PUT');

// 종 알림 목업 — 알림 항목표의 모든 항목을 하나씩(항목표 순서), 제목은 짧은 이름(name). 누르면 그 항목의 화면으로 간다(notifPathOf).
// 계정마다 받는 것만: 관리자는 전부, 기업 계정은 관리자 전용 항목과 그 계정에 화면이 없는 항목을 뺀다. 안 읽음은 앞 5건
const NOTIFICATION_MESSAGE: Record<string, string> = {
  // 통신 · 전원은 짧게 — 꺼짐 / 통신 끊김. 시간 기준 없이 Off · 통신오류 값으로 온다(S-Energy API-001, 2026-11-23 사용자)
  RTU_POWER_OFF: '용인금속 — RTU 꺼짐',
  ANOMALY_RTU_COMM: '태성산업 — RTU 통신 끊김',
  TYPHOON_WARNING: '울산동부, 울산서부 — 태풍경보 발효',
  HEAVY_RAIN_WARNING: '울산동부, 울산서부 — 호우경보 발효',
  ANOMALY_INVERTER_COMM: '건호이엔씨 인버터 #1 — 통신 끊김', // 이상 감지 목록의 그 건과 같게(인버터 수는 DX 센서 수와 같다 — 건호이엔씨 · 한길 · 태성산업 1대, 한일튜브 · 용인금속 4대. 없는 번호를 쓰지 않는다, 2026-11-30 사용자)
  // 내용 = 전기안전지수 + 가장 높은 위험 항목(값이 들어오는 항목만 — 전류 · 전압 · 누설 등, 아크는 제공 전이라 쓰지 않음, 2026-11-23 사용자)
  SAFETY_DANGER: '용인금속 인버터 #1 — 전기안전지수 48.0, 누설',
  SAFETY_WARNING: '태성산업 인버터 #1 — 전기안전지수 56.5, 전류',
  PREDICTIVE_SENSOR_STOP: '용인금속 인버터 #4 — 센서 수신 끊김', // 이상 감지 목록의 수신 끊김 건과 같게
  TRADING_SELF_RECEIVED: `한길 → 관리자 : ${KW.HANGIL} kW 신청, 확인`,
  TRADING_SELF_TERMS: `관리자 → 태성산업 : ${KW.TAESUNG} kW 조건 확정, 확인`,
  TRADING_SELF_UNCONFIRMED: `용인금속 → 관리자 : ${KW.YONGIN} kW 조건 변경, 확인`,
  TRADING_SELF_SIGN: `한길 → 관리자 : ${KW.HANGIL} kW 전자서명, 확인`,
  TRADING_SELF_APPROVED: `건호이엔씨 · 관리자 : ${KW.GUNHO} kW 승인`,
  TRADING_SELF_REJECTED: `관리자 → 건호이엔씨 : ${KW.GUNHO} kW 반려`,
  TRADING_PPA_RECEIVED: `한일튜브 → 관리자 : ${KW.HANIL_PPA} kW 신청, 확인`,
  TRADING_PPA_TERMS: `관리자 → 한일튜브 : ${KW.HANIL_PPA} kW 조건 확정, 확인`,
  TRADING_PPA_UNCONFIRMED: `한일튜브 → 관리자 : ${KW.HANIL_PPA} kW 조건 변경, 확인`,
  TRADING_PPA_SIGN: `한일튜브 → 관리자 : ${KW.HANIL_PPA} kW 전자서명, 확인`,
  TRADING_PPA_APPROVED: `미포테크 · 관리자 : ${KW.MIPO} kW 승인`,
  TRADING_PPA_REJECTED: `한일튜브 → 관리자 : ${KW.HANIL_PPA} kW 반려`,
  PPA_CONTRACT_CHANGE_REQUEST: '한길 → 관리자 : 기간 변경 신청',
  PPA_CONTRACT_CHANGE_SIGN: '태성산업 → 관리자 : O&M 변경 전자서명, 확인',
  PPA_CONTRACT_CHANGE_APPROVED: '관리자 → 한일튜브 : O&M 변경 승인',
  PPA_CONTRACT_CHANGE_REJECTED: '관리자 → 한일튜브 : 기간 변경 반려',
  PPA_CONTRACT_TERMINATION_REQUEST: '한일튜브 → 관리자 : 해지 신청',
  PPA_CONTRACT_TERMINATION_SIGN: '관리자 → 용인금속 : 해지 전자서명, 확인',
  PPA_CONTRACT_TERMINATION_APPROVED: '관리자 → 한길 : 해지 승인',
  PPA_CONTRACT_TERMINATION_REJECTED: '관리자 → 태성산업 : 해지 반려',
  INVOICE: '관리자 → 한일튜브 : 2026-09 PPA 청구서 발행, 확인',
  INVOICE_DUE: '한일튜브 : 2026-10 PPA 청구서 작성, 확인',
  TAX_INVOICE: '관리자 → 한일튜브 : 2026-09 PPA 세금계산서 등록, 확인',
  EDATA_CONSENT: '건호이엔씨 — 태양광 발전량',
  EDATA_REQUEST: '한일튜브 — 태성산업 태양광 발전량',
  EDATA_CANCEL: '한길 — 한일튜브 자가소비 태양광 발전량',
  EDATA_SALE_END: '용인금속 — 태양광 발전량, 금월 말일까지 이용',
  EDATA_PAYOUT: '2026-09 이용 대금 — 정산 계좌로 지급', // 정산 화면이 처음 여는 달(2026-10-15 정산 = 2026-09 이용분)과 같게
  SIGNUP_COMPANY: `${PENDING_SIGNUP_COMPANY.name} ${PENDING_SIGNUP_COMPANY.manager} — 기업 관리자`,
  SIGNUP_MEMBER: `${JOINED_ONLY_COMPANY.name} ${JOINED_ONLY_COMPANY.pendingMember.name} — 기업 회원`,
  COMPANY_CHANGE: '한길 — 종목 변경, 새 사업자등록증 첨부',
};
/** 누르면 그 건의 상세로 — 목록 주소(notifPathOf) 뒤에 붙인다. 데모 줄의 id(useTradingPocStore) */
const NOTIFICATION_TARGET: Record<string, string> = {
  TRADING_SELF_RECEIVED: '/view?id=6',
  TRADING_SELF_TERMS: '/view?id=15',
  TRADING_SELF_UNCONFIRMED: '/view?id=20',
  TRADING_SELF_SIGN: '/view?id=22',
  TRADING_SELF_APPROVED: '/view?id=4',
  TRADING_SELF_REJECTED: '/view?id=8',
  TRADING_PPA_RECEIVED: '/view?id=18',
  TRADING_PPA_TERMS: '/view?id=5',
  TRADING_PPA_UNCONFIRMED: '/view?id=21',
  TRADING_PPA_SIGN: '/view?id=17',
  TRADING_PPA_APPROVED: '/view?id=26',
  TRADING_PPA_REJECTED: '/view?id=19',
  PPA_CONTRACT_CHANGE_REQUEST: '/view?id=8',
  PPA_CONTRACT_CHANGE_SIGN: '/view?id=10',
  PPA_CONTRACT_CHANGE_APPROVED: '/view?id=6',
  PPA_CONTRACT_CHANGE_REJECTED: '/view?id=3',
  PPA_CONTRACT_TERMINATION_REQUEST: '/view?id=15',
  PPA_CONTRACT_TERMINATION_SIGN: '/view?id=14',
  PPA_CONTRACT_TERMINATION_APPROVED: '/view?id=13',
  PPA_CONTRACT_TERMINATION_REJECTED: '/view?id=16',
  INVOICE: '/view?contract=1&period=2026-09',
  TAX_INVOICE: '/view?contract=1&period=2026-09',
};
/** 재난 경보 — 실제 발효 중인 경보는 기상청 실시간 값으로 만든다(src/lib/weather-warning.ts). 아래 샘플은 시나리오를 보여 주는 데모 문구로,
 *  그 종류의 실제 경보가 발효 중일 때는 숨긴다(2026-11-23 사용자: 재난 시나리오 알림은 있어야 한다) */
const WEATHER_KEYS = new Set(['TYPHOON_WARNING', 'HEAVY_RAIN_WARNING']);
const NOTIFICATIONS = NOTIFICATION_CATALOG.map((e, i) => {
  // 항목표 순서대로 최근 것부터 — 2026-11-16 10:00 에서 3시간씩 앞으로
  const at = new Date(Date.UTC(2026, 10, 16, 10, 0, 0) - i * 3 * 3_600_000).toISOString().slice(0, 19);
  return { id: i + 1, type: e.key, title: e.name, message: NOTIFICATION_MESSAGE[e.key] ?? '', link: NOTIFICATION_TARGET[e.key], isRead: i >= 5, createdAt: at };
});
/**
 * 해소 알림 — 통합관제 알림은 풀리면 '○○ 해소'가 온다(웹 알림만, 2026-11-23 사용자: 경고도 보냄). 같은 항목 설정을 따른다.
 * 샘플은 전체 상태가 '정상'인 사업장(한길 · 한일튜브)으로 — 해소됐다는데 그 사업장이 이상감지로 보이면 안 된다(2026-11-23 사용자). 전기안전지수 · 센서는 DX 센서가 있는 한일튜브
 */
const RESOLVE_MESSAGE: Record<string, string> = {
  RTU_POWER_OFF: '한길 — RTU 켜짐',
  ANOMALY_RTU_COMM: '한일튜브 — RTU 통신 정상',
  ANOMALY_INVERTER_COMM: '한길 인버터 #1 — 통신 정상',
  SAFETY_DANGER: '한일튜브 인버터 #2 — 전기안전지수 91.5',
  SAFETY_WARNING: '한일튜브 인버터 #4 — 전기안전지수 93.0',
  PREDICTIVE_SENSOR_STOP: '한일튜브 인버터 #1 — 센서 수신 정상',
};
const RESOLVE_NOTIFICATIONS = NOTIFICATION_CATALOG.filter((e) => RESOLVE_MESSAGE[e.key]).map((e, i) => {
  const at = new Date(Date.UTC(2026, 10, 16, 11, 0, 0) - i * 3 * 3_600_000).toISOString().slice(0, 19);
  return { id: 500 + i, type: e.key, title: notifResolveNameOf(e.key) ?? e.name, message: RESOLVE_MESSAGE[e.key]!, link: undefined as string | undefined, isRead: true, createdAt: at, resolved: true };
});
// 알림은 종류마다 하나씩 — 발생 1개 + 해소 1개(2026-11-23 사용자). 해소된 건의 발생 알림을 따로 더 만들지 않는다(그 이력은 이상 감지 목록의 줄로)
/** 데모 건에서 만드는 RE100 알림 종류 — 거래 · 변경 · 해지 · 청구서(발행 예정 · 발행) · 세금계산서 등록 */
const GENERATED_KEYS = new Set(NOTIFICATION_CATALOG.filter((e) => /^(TRADING_|PPA_CONTRACT_|SELF_CONTRACT_|TAX_INVOICE$|INVOICE$|INVOICE_DUE$)/.test(e.key)).map((e) => e.key));
const RE100_KEYS = new Set(NOTIFICATION_CATALOG.filter((e) => e.domain === 'RE100').map((e) => e.key));
/** 관리 알림 — 가입 신청 · 기업 정보 변경 요청. 샘플 문구가 아니라 기업 관리 · 회원 관리의 지금 대기 건에서 만든다(새로 가입하면 알림이 생기고, 승인 · 반려하면 사라진다) */
const ADMIN_GENERATED_KEYS = new Set(['SIGNUP_COMPANY', 'SIGNUP_MEMBER', 'COMPANY_CHANGE']);
const hashId = (base: number, text: string) => base + [...text].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 90_000, 0);
function buildAdminNotifications(): { id: number; type: string; message: string; createdAt: string }[] {
  const out: { id: number; type: string; message: string; createdAt: string }[] = [];
  const kindLabel = (t: string) => (t === 'COMPANY_ADMIN' ? '기업 관리자' : '기업 회원');
  for (const u of USERS) {
    if (u.status !== 'PENDING') continue;
    const company = COMPANIES.find((x) => x.id === u.companyId);
    // 기업도 승인 전이면 '기업 가입 신청'(기업과 첫 계정이 함께), 기업은 승인됐으면 '회원 가입 신청'
    const type = company?.status === 'PENDING' ? 'SIGNUP_COMPANY' : 'SIGNUP_MEMBER';
    out.push({ id: hashId(700_000, type + u.email), type, message: `${u.companyName} ${u.name} — ${kindLabel(u.accountType)}`, createdAt: u.createdAt });
  }
  for (const r of useCompanyChangeStore.getState().requests) {
    if (r.status !== 'PENDING') continue;
    const what = r.changes.map((x) => FIELD_LABEL[x.key as keyof typeof FIELD_LABEL] ?? x.key).join(', ');
    out.push({ id: hashId(800_000, 'COMPANY_CHANGE' + r.id), type: 'COMPANY_CHANGE', message: `${r.companyName} — ${what} 변경, 새 사업자등록증 첨부`, createdAt: r.requestedAt });
  }
  return out;
}
/** 만든 알림의 읽음 표시 — 다시 만들어도 남게 id 로 */
const READ_GENERATED = new Set<number>();
/** 발전사업자 계정이 받는 정산 쪽 알림(한일튜브) */
const GENERATOR_BILLING: Record<string, { message: string; link: string }> = {
};
/** 지금 계정이 받는 알림 — 그 계정에 갈 화면이 있는 것만 */
const myNotifications = () => {
  const persona = getPersona(useAuthStore.getState().user);
  const account: NotifAccount = persona === 'admin' ? 'admin' : persona === 'generator' ? 'generator' : 'consumer';
  const roles = useAuthStore.getState().user?.roles ?? [];
  // 관리자 쪽은 메뉴 권한 기준 — 관리자 소속이어도 그 화면의 메뉴 권한이 없는 회원은 받지 않는다(2026-11-16 사용자)
  // 기업 계정은 자기 기업 건만 — 로그인한 계정의 기업으로 본다(전에는 한길 · 한일튜브로 고정이라 다른 기업 계정에 한길 알림이 뜨고 자기 알림은 오지 않았다, 2026-11-30)
  const myCompanyId = useAuthStore.getState().user?.companyId;
  const me = account === 'admin' ? '관리자' : (COMPANIES.find((x) => x.id === myCompanyId)?.name ?? '');
  // 계약 전 기업 — 계약 전에 열리는 화면의 알림만(lib/pre-contract). 발전소가 없으니 통합관제 · 재난 경보 · 데이터 마켓 알림은 받지 않는다
  const preContract = account !== 'admin' && !hasEverContracted(useTradingPocStore.getState().contracts, myCompanyId);
  const allowed = (type: string) => {
    if (preContract) {
      const p = notifPathOf(type, account);
      return !WEATHER_KEYS.has(type) && typeof p === 'string' && isPreContractPath(p.split('?')[0]!);
    }
    if (WEATHER_KEYS.has(type)) return true; // 재난 경보는 이동할 화면이 없어도 발전소를 보는 회원 전체가 받는다
    const path = notifPathOf(type, account);
    if (path === null) return false;
    return account !== 'admin' || canReadMenuPath(roles, path);
  };
  // 1. 항목표 샘플 — 거래 · 변경 · 해지는 빼고(아래 2에서 데모 건마다), 발전사업자는 한일튜브 정산 쪽만.
  //    종류별 샘플 알림은 화면설계서용에만 — 운영용은 실제 데이터에서 생긴 알림(2 · 3)만 받는다(lib/demo-mode)
  const sample = (isDocMode() ? [...NOTIFICATIONS, ...RESOLVE_NOTIFICATIONS] : []).filter((n) => !GENERATED_KEYS.has(n.type) && !ADMIN_GENERATED_KEYS.has(n.type) && allowed(n.type))
    .filter((n) => account !== 'generator' || !RE100_KEYS.has(n.type) || !!GENERATOR_BILLING[n.type])
    .map((n) => (account === 'generator' && GENERATOR_BILLING[n.type] ? { ...n, ...GENERATOR_BILLING[n.type] } : n));
  // 2. 거래 · 변경 · 해지 — 데모 건마다 하나씩(목록의 줄과 1:1). 받는 쪽에만 — 내가 보낸 일은 내 알림에 오지 않는다(2026-11-19 사용자, 메일도 같음)
  const generated = buildRe100Notifications()
    .filter((g) => allowed(g.type) && (account === 'admin' || g.companyId === myCompanyId))
    .filter((g) => {
      // 관리자만 받는 알림(청구서 발행 예정)은 보낸 쪽이 없다 — 관리자 계정에만
      if (NOTIFICATION_CATALOG.find((e) => e.key === g.type)?.adminOnly) return account === 'admin';
      const head = g.message.split(' : ')[0] ?? '';
      // 승인은 양쪽 모두('기업 · 관리자'), 나머지는 화살표 뒤(받는 쪽)만
      // 받는 쪽이 관리자인 알림은 관리자에게, 기업인 알림은 그 기업에게(기업은 위에서 자기 건만 남겼다)
      return head.includes(' → ') ? (head.split(' → ')[1] === '관리자') === (account === 'admin') : true;
    })
    .map((g) => ({
      id: g.id,
      type: g.type,
      title: g.title ?? [g.titlePrefix, NOTIFICATION_CATALOG.find((e) => e.key === g.type)?.name ?? g.type].filter(Boolean).join(' '),
      message: g.message,
      link: g.link,
      isRead: READ_GENERATED.has(g.id),
      createdAt: g.createdAt,
    }));
  // 2-1. 가입 신청 · 기업 정보 변경 요청 — 관리자에게만, 지금 대기 중인 건마다
  const adminGenerated =
    account === 'admin'
      ? buildAdminNotifications()
          .filter((g) => allowed(g.type))
          .map((g) => ({
            id: g.id,
            type: g.type,
            title: NOTIFICATION_CATALOG.find((e) => e.key === g.type)?.name ?? g.type,
            message: g.message,
            link: undefined as string | undefined,
            isRead: READ_GENERATED.has(g.id),
            createdAt: g.createdAt,
          }))
      : [];
  // 3. 기상특보 — 기상청 실시간. 울산동부 · 울산서부에 지금 발효 중인 태풍 · 호우 경보만(없으면 0건)
  // 재난 경보는 이동할 화면이 없어(notifPathOf null) allowed 로 거르지 않는다 — 발전소를 보는 회원 전체가 받는다
  const weather = (preContract ? [] : activeWeatherWarnings())
    .map((w) => {
      const id = 900_000 + [...(w.type + w.since)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 90_000, 0);
      const title = NOTIFICATION_CATALOG.find((e) => e.key === w.type)?.name ?? w.type;
      return { id, type: w.type, title, message: w.zones.join(', ') + ' — ' + w.wrn + '경보 발효', link: undefined as string | undefined, isRead: READ_GENERATED.has(id), createdAt: w.since };
    });
  // 재난 경보는 해제 알림이 없다 — 발효를 알려 주는 것까지(2026-11-23 사용자)
  // 항목표 순서(묶음)대로, 같은 종류 안에서는 최근 것부터
  const order = new Map(NOTIFICATION_CATALOG.map((e, i) => [e.key, i]));
  const liveTypes = new Set(weather.map((w) => w.type));
  return [...sample.filter((n) => !(WEATHER_KEYS.has(n.type) && liveTypes.has(n.type))), ...generated, ...adminGenerated, ...weather]
    // 알림 설정에서 웹 알림을 꺼 둔 종류는 받지 않는다(전에는 꺼도 왔다)
    .filter((n) => !inAppOff(n.type))
    // 항목표 샘플도 같은 규칙 — '보낸 → 받는' 이면 받는 쪽에만, '기업 · 관리자'(청구서 발행처럼 양측)면 그 둘에만(2026-11-19, 11-20)
    .filter((n) => {
      // '기업 — 내용'(통합관제 샘플: RTU 꺼짐 등) — 기업 계정은 자기 기업 것만. 계약 없는 기업에 남의 발전소 알림이 뜨지 않게(2026-11-30)
      const owner = n.message.includes(' — ') ? n.message.split(' — ')[0] : undefined;
      if (account !== 'admin' && owner && !owner.startsWith(me || ' ') && COMPANIES.some((x) => owner.startsWith(x.name))) return false;
      if (!n.message.includes(' : ')) return true; // 보낸 쪽 없는 알림(발행 예정 등)은 위에서 계정으로 걸렀다
      const head = n.message.split(' : ')[0] ?? '';
      if (head.includes(' → ')) return head.split(' → ')[1] === me;
      if (head.includes(' · ')) return head.split(' · ').includes(me);
      return true;
    })
    // 같은 종류 안에서는 발생(꺼짐) 다음에 해소 — 한 쌍으로 읽히게(2026-11-23 사용자)
    .sort((x, y) => {
      const rx = 'resolved' in x && x.resolved ? 1 : 0;
      const ry = 'resolved' in y && y.resolved ? 1 : 0;
      return (order.get(x.type) ?? 0) - (order.get(y.type) ?? 0) || rx - ry || y.createdAt.localeCompare(x.createdAt);
    });
};
registerMock(/^\/notifications\/unread-count$/, () => myNotifications().filter((n) => !n.isRead).length);
registerMock(/^\/notifications\/read-all$/, () => {
  const ids = new Set(myNotifications().map((n) => n.id));
  NOTIFICATIONS.forEach((n) => ids.has(n.id) && (n.isRead = true));
  ids.forEach((id) => id >= 100_000 && READ_GENERATED.add(id));
  return {};
});
registerMock(/^\/notifications\/(\d+)\/read$/, ({ match }) => {
  const id = Number(match[1]);
  const n = NOTIFICATIONS.find((x) => x.id === id);
  if (n) n.isRead = true;
  if (id >= 100_000) READ_GENERATED.add(id);
  return {};
});
registerMock(/^\/notifications$/, () => pageOf(myNotifications(), 200));

// 에너지 설정 — 관리 › 시스템 › 에너지 설정에서 관리. 대시보드·RE100·PPA 보고서·무료진단이 같은 값을 읽는다.
// 새로고침해도 남게 브라우저에 저장 (POC)
const ENERGY_KEY = 'ulsan-energy-settings-v2'; // v2 — 예전 배출계수 0.4594 가 저장된 브라우저도 0.4173 기본값으로 다시 시작
let ENERGY: Record<string, string> = { ...ENERGY_SETTINGS_SEED };
if (typeof window !== 'undefined') {
  try {
    const saved = JSON.parse(demoStorage.get(ENERGY_KEY) ?? 'null');
    if (saved && typeof saved === 'object') ENERGY = { ...ENERGY, ...saved };
    if (ENERGY.PPA_ON_TIME === '06:00') ENERGY.PPA_ON_TIME = '10:00'; // 2026-10-13 ON 시각 06 → 10
    if (ENERGY.PPA_OFF_START === '18:00') ENERGY.PPA_OFF_START = '17:00'; // 2026-10-14 OFF 시각 18 → 17
  } catch {
    /* 저장본이 깨졌으면 기본값으로 시작 */
  }
}
registerMock(/^\/settings\/public\/energy$/, () => ENERGY, 'GET');
registerMock(/^\/settings\/public\/energy$/, ({ body }) => {
  const patch = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  ENERGY = { ...ENERGY, ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, String(v)])) };
  try {
    demoStorage.set(ENERGY_KEY, JSON.stringify(ENERGY));
  } catch {
    /* 저장 실패는 무시 — 메모리에는 남는다 */
  }
  return ENERGY;
}, 'PUT');

// 산업용 평균판매단가 연도별 실적 — 관리 › 에너지 설정. 새로고침해도 남게 브라우저에 저장 (POC)
const TARIFF_KEY = 'ulsan-industrial-tariff-v2'; // v2 — 2019~2025 공개 실적 7개로 시드 교체
let TARIFF_YEARS: TariffYear[] = TARIFF_YEAR_SEED.map((r) => ({ ...r }));
if (typeof window !== 'undefined') {
  try {
    const saved = JSON.parse(demoStorage.get(TARIFF_KEY) ?? 'null');
    if (Array.isArray(saved)) TARIFF_YEARS = saved;
  } catch {
    /* 저장본이 깨졌으면 시드로 시작 */
  }
}
registerMock(/^\/settings\/public\/industrial-tariff$/, () => TARIFF_YEARS, 'GET');
registerMock(/^\/settings\/public\/industrial-tariff$/, ({ body }) => {
  TARIFF_YEARS = (Array.isArray(body) ? (body as TariffYear[]) : []).map((r) => ({ year: Number(r.year), price: Number(r.price) })).sort((a, b) => a.year - b.year);
  try {
    demoStorage.set(TARIFF_KEY, JSON.stringify(TARIFF_YEARS));
  } catch {
    /* 저장 실패는 무시 — 메모리에는 남는다 */
  }
  return TARIFF_YEARS;
}, 'PUT');

// 연도별 한전 요금표 — 관리 › 에너지 설정. 새로고침해도 남게 브라우저에 저장 (POC)
const KEPCO_KEY = 'ulsan-kepco-tariff-v6'; // v6 — 2026 개편 참고값 추가 · v5 — 2019~2025 원문 요금표 · v4 — 연도별(이름 없음) · 경부하 · 시간대 경부하 10h · 최대 2h · 중간 12h
let KEPCO_TABLE: TariffYearTable[] = cleanBook(null);
if (typeof window !== 'undefined') {
  try {
    const saved = JSON.parse(demoStorage.get(KEPCO_KEY) ?? 'null');
    if (saved) KEPCO_TABLE = cleanBook(saved);
  } catch {
    /* 저장본이 깨졌으면 원본 값으로 시작 */
  }
}
registerMock(/^\/settings\/public\/kepco-tariff$/, () => KEPCO_TABLE, 'GET');
// 공휴일 — 특일 정보 API 응답을 날짜 · 이름으로(목업은 받아 둔 해만). 사람이 더하고 뺀 목록은 브라우저에 저장
const HOLIDAY_KEY = 'ulsan-holidays-v1';
let HOLIDAYS: Record<number, Holiday[]> = {};
if (typeof window !== 'undefined') {
  try {
    HOLIDAYS = JSON.parse(demoStorage.get(HOLIDAY_KEY) ?? '{}') ?? {};
  } catch {
    /* 깨졌으면 API 값으로 */
  }
}
registerMock(/^\/settings\/public\/holidays$/, ({ query }) => {
  const y = Number(query.get('year'));
  // origin=1 — 초기화: 사람이 고친 목록 말고 특일 정보 원본
  if (query.get('origin')) return HOLIDAYS_SEED[y] ?? [];
  return HOLIDAYS[y] ?? HOLIDAYS_SEED[y] ?? [];
}, 'GET');
registerMock(/^\/settings\/public\/holidays$/, ({ query, body }) => {
  const y = Number(query.get('year'));
  const list = (Array.isArray(body) ? (body as Holiday[]) : [])
    .filter((h) => typeof h?.date === 'string' && h.date.startsWith(`${y}-`) && typeof h?.name === 'string')
    .sort((a, b) => a.date.localeCompare(b.date));
  HOLIDAYS = { ...HOLIDAYS, [y]: list };
  try {
    demoStorage.set(HOLIDAY_KEY, JSON.stringify(HOLIDAYS));
  } catch {
    /* 저장 실패는 무시 — 메모리에는 남는다 */
  }
  return list;
}, 'PUT');
registerMock(/^\/settings\/public\/kepco-tariff$/, ({ body }) => {
  KEPCO_TABLE = cleanBook(body);
  try {
    demoStorage.set(KEPCO_KEY, JSON.stringify(KEPCO_TABLE));
  } catch {
    /* 저장 실패는 무시 — 메모리에는 남는다 */
  }
  return KEPCO_TABLE;
}, 'PUT');

/* ── RE100 월별 이행률 (관제 HUD·RE100 화면) ─────────────────────── */
registerMock(/^\/re100\/monthly-progress$/, ({ query }) => {
  const year = Number(query.get('year') ?? 2026);
  const nowMonth = 9;
  return Array.from({ length: nowMonth }, (_, i) => {
    const month = i + 1;
    const actualPct = Math.round((12 + i * 0.9 + Math.sin(i / 1.5) * 1.2) * 10) / 10;
    return { year, month, period: `${year}-${String(month).padStart(2, '0')}`, targetPct: 30, actualPct, achievedPct: actualPct };
  });
});

/* ── 이상감지 (최근 7일) — 단계별로 섞어 둔다: 감지 → 확인 → 조치중 → 완료 ─────
 * 상태 변경(확인/조치중/완료/오탐)과 조치 등록은 메모리에서 반영되어 화면 흐름을 그대로 볼 수 있다. */
function daysAgo(days: number, hour = 9, minute = 0): string {
  const d = new Date(NOW);
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString().slice(0, 19);
}
interface MockAction {
  id: number;
  type: string;
  content: string;
  assignee: string;
  status: string;
  expectedResolution?: string;
  createdAt: string;
  updatedAt: string;
}
interface MockAnomaly {
  id: number;
  plantId: number;
  /** 이상이 속한 계약 — 인버터 단위 이상은 계약을 특정할 수 있다. 없으면 발전소 전체(RTU 등) */
  contractKind?: PlantContractKind;
  plantName: string;
  detectionType: string;
  title: string;
  description: string;
  severity: string;
  status: string;
  detectedAt: string;
  resolvedAt: string | null;
  affectedConsumers: string[];
  actions: MockAction[];
  createdAt: string;
  updatedAt: string;
}
function anomaly(
  id: number, plantId: number, title: string, description: string, severity: string, status: string,
  detectedAt: string, actions: MockAction[], resolvedAt: string | null = null, contractKind?: PlantContractKind,
): MockAnomaly {
  const plant = allPlants().find((p) => p.plantId === plantId);
  // 이상 하나는 계약 하나에 속한다 — 계약이 하나뿐인 발전소는 그 계약, 혼합 계약은 호출부에서 지정
  const kind = contractKind ?? (plant?.contractTypes?.length === 1 ? plant.contractTypes[0] : plant?.contractType);
  return {
    id, plantId, contractKind: kind, plantName: plant?.name ?? '', detectionType: plant?.type ?? 'SOLAR', title, description, severity, status,
    detectedAt, resolvedAt, affectedConsumers: [], actions, createdAt: detectedAt, updatedAt: resolvedAt ?? detectedAt,
  };
}
/**
 * 이상 목록 — 근거: ITS_울산_에자자_수집데이터_API_명세서_v1.2
 * severity = DX riskLevel(danger/warning/caution/watch/normal — 이상은 위험 · 경고만) · status = S-Energy 상태(NORMAL 정상 / COMM_ERROR 통신오류 / POWER_OFF 전원 Off — 전원 꺼짐은 통신오류가 아니다)
 * actions·resolvedAt 은 원본 프론트의 처리 워크플로 잔재 — 스펙에 없으며 목록 화면에서는 쓰지 않는다.
 * 수집 항목에 없는 이상(스택 온도 · 일사량 편차 · 통신 지연 · 출력 저하)은 넣지 않는다. 남은 건 통신 상태(COMM_ERROR) · RTU 전원뿐 — 2026-11-09 사용자가 지운 뒤 금지.
 */
export const ANOMALY_ROWS: MockAnomaly[] = [
  // 경고 · 통신오류 진행 중 — 건호이엔씨
  // 통신 끊김은 S-Energy 가 통신오류(1)로 준 값 그대로 — 시간 기준 없음, 문구는 짧게
  anomaly(4, 17513, '인버터 #1 통신 끊김', '통신 끊김', 'warning', 'COMM_ERROR', daysAgo(0, 8, 40), []),
  // 등급은 정상인데 통신만 오류 — 태성산업 (등급·통신은 별개 소스라 이런 건도 이상 목록에 뜬다)
  anomaly(8, 17511, 'RTU 전원 꺼짐', 'RTU 꺼짐', 'warning', 'POWER_OFF', daysAgo(0, 7, 20), []),
  anomaly(6, 17512, 'RTU 통신 끊김', '통신 끊김', 'normal', 'COMM_ERROR', daysAgo(0, 9, 55), []),
  // 전기안전지수 위험 · 경고 — 임시 데모(2026-11-23 사용자). 안전 화면 데모(dxFixtures PROFILE 용인금속01 · 태성산업) · 알림 문구와 같은 건. 한 사업장에 이상이 여럿일 수 있다(용인금속: RTU 전원 꺼짐 + 위험 + 수신 끊김)
  anomaly(9, 17511, '인버터 #1 전기안전지수 위험', '전기안전지수 48.0, 누설', 'danger', 'NORMAL', daysAgo(0, 11, 5), []),
  anomaly(10, 17512, '인버터 #1 전기안전지수 경고', '전기안전지수 56.5, 전류', 'warning', 'NORMAL', daysAgo(0, 10, 30), []),
  // 해소된 이상 — 줄은 남고 해소 시간이 찍힌다(2026-11-23 사용자). 해소 알림 샘플(한길 · 한일튜브)과 같은 건
  anomaly(11, 17515, 'RTU 전원 꺼짐', 'RTU 꺼짐', 'normal', 'POWER_OFF', daysAgo(1, 14, 10), [], daysAgo(1, 15, 40)),
  anomaly(12, 17514, 'RTU 통신 끊김', '통신 끊김', 'normal', 'COMM_ERROR', daysAgo(1, 9, 20), [], daysAgo(1, 9, 50), 'SELF_CONSUMPTION'),
  anomaly(13, 17515, '인버터 #1 통신 끊김', '통신 끊김', 'normal', 'COMM_ERROR', daysAgo(2, 16, 5), [], daysAgo(2, 16, 30)),
  anomaly(14, 17514, '인버터 #2 전기안전지수 위험', '전기안전지수 46.0, 전압', 'danger', 'NORMAL', daysAgo(2, 11, 0), [], daysAgo(2, 13, 25), 'SELF_CONSUMPTION'),
  anomaly(15, 17514, '인버터 #4 전기안전지수 경고', '전기안전지수 57.0, 전류', 'warning', 'NORMAL', daysAgo(3, 10, 15), [], daysAgo(3, 11, 0), 'SELF_CONSUMPTION'),
  anomaly(16, 17514, '인버터 #1 센서 수신 끊김', '센서 수신 끊김', 'normal', 'SENSOR_STOP', daysAgo(3, 8, 0), [], daysAgo(3, 8, 35), 'SELF_CONSUMPTION'),
];

// 발전소 상세 — 이상감지 요약 포함
registerMock(/^\/monitoring\/plants\/(\d+)$/, ({ match }) => {
  const id = Number(match[1]);
  const plant = allPlants().find((p) => p.plantId === id) ?? PLANTS[0]!;
  // 발전소 상세의 이상 요약은 진행 중인 것만(해소된 줄은 이상감지 관리 목록에 이력으로)
  const anomalies: PlantAnomalySummary[] = ANOMALY_ROWS.filter((a) => a.plantId === plant.plantId && !a.resolvedAt).map((a) => ({
    id: a.id, title: a.title, severity: a.severity, detectedAt: a.detectedAt, status: a.status,
  }));
  return { ...plant, anomalies };
});
// 이상감지 관리 목록 — 상세·상태 변경·조치 등록은 스펙에 없어 제공하지 않는다
registerMock(/^\/anomalies$/, () => pageOf(ANOMALY_ROWS, 100));

