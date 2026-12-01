import type { PlantContractKind } from '@/types/monitoring';

/**
 * 데모 기업 기준표 — 기업명 · 주소 · 좌표 · 발전소 · 계약 유형 · 설비 용량은 **여기 한 곳**에서만 고친다.
 * 통합관제 발전소(PLANT_SPECS · LASEE_PLANTS) · 전력거래 계약 시드 · 데이터 마켓 판매 기업 · 온실가스 기업 목록 ·
 * 예지보전 센서 정격 · 기업 관리 · 로그인 계정이 모두 이 표에서 값을 가져간다(2026-11-30 사용자: 한 곳을 바꾸면 같이 바뀌게).
 *
 * 실제 대상 기업 5곳 + 데모 기업 미포테크(PPA 만, demo: true). 용량은 CLAUDE.md '작업 방식'의 값과 같아야 한다.
 */
export interface DemoCompanyUnit {
  kind: PlantContractKind;
  capacityKw: number;
}
export interface DemoCompany {
  /** 기업 번호 — 전력거래 · 기업 관리 · 데이터 마켓 · 로그인이 같은 번호 */
  id: number;
  name: string;
  address: string;
  /** 통합관제 발전소 번호(LASEE) */
  plantId: number;
  latitude: number;
  longitude: number;
  /** 계약 유형별 설비 — 자가소비와 PPA 가 모두 있으면 둘 */
  units: DemoCompanyUnit[];
  /** 실제 대상 5곳이 아닌 데모 기업(미포테크) — PPA 화면을 보려고 넣었다. 계약이 있으니 온실가스 배출원 목록에도 다른 기업처럼 뜬다(2026-11-30 사용자: 미포테크까지 한다) */
  demo?: boolean;
}

export const DEMO_COMPANIES: DemoCompany[] = [
  { id: 2, name: '한길', address: '울산 남구 용연동 490-11', plantId: 17515, latitude: 35.475747, longitude: 129.360551, units: [{ kind: 'SELF_CONSUMPTION', capacityKw: 90.88 }] },
  { id: 4, name: '한일튜브', address: '울산 남구 부곡동 273-6', plantId: 17514, latitude: 35.5062, longitude: 129.3321, units: [{ kind: 'SELF_CONSUMPTION', capacityKw: 99.84 }, { kind: 'ONSITE', capacityKw: 329.6 }] },
  // 자가소비 계약 2건을 합친 값(2026-11-30 사용자). 304.64 kW — 26년도 연차평가 발표자료 p.25 구축 현황 표(전에는 304, 2026-12-01 사용자)
  { id: 5, name: '용인금속', address: '울산 남구 여천동 887-18', plantId: 17511, latitude: 35.515211, longitude: 129.347216, units: [{ kind: 'SELF_CONSUMPTION', capacityKw: 304.64 }] },
  { id: 6, name: '태성산업', address: '울산 남구 여천동 358-8', plantId: 17512, latitude: 35.5135, longitude: 129.3458, units: [{ kind: 'SELF_CONSUMPTION', capacityKw: 46.08 }] },
  { id: 7, name: '건호이엔씨', address: '울산 남구 부곡동 22-5', plantId: 17513, latitude: 35.505049, longitude: 129.330609, units: [{ kind: 'SELF_CONSUMPTION', capacityKw: 33.92 }] },
  { id: 9, name: '미포테크', address: '울산 남구 여천로 120', plantId: 17516, latitude: 35.5108, longitude: 129.3415, units: [{ kind: 'ONSITE', capacityKw: 100 }], demo: true },
];

/**
 * 계약이 없는 기업 — 울산미포 산업단지에 있고 방금 가입해서 아직 신청을 하지 않은 기업. 새로 가입한 기업이 처음 보는 화면을 확인한다.
 * 가입에서 계약까지의 단계가 기업 셋으로 차례대로 보인다 — 부곡정밀(가입 신청 · 승인 전) → 여천테크(승인됨 · 직원 가입 신청 중 · 계약 없음) → 미포테크 등(계약 있음).
 * 발전소 · 계약이 없어 위 기준표(DEMO_COMPANIES)에는 넣지 않는다. 미포테크와 함께 운영용 · 화면설계서용 모두에 '있는 기업'으로 나온다(2026-11-30 사용자).
 */
export const JOINED_ONLY_COMPANY = {
  id: 8,
  name: '여천테크',
  address: '울산 남구 처용로 8',
  email: 'info@yeocheontech.co.kr',
  manager: '서지훈',
  /** 가입을 신청하고 승인을 기다리는 직원(기업 회원) — 기업은 승인됐고 직원이 추가로 신청하는 중 */
  pendingMember: { name: '문지호', email: 'moon@yeocheontech.co.kr' },
} as const;

/**
 * 가입을 신청하고 아직 승인되지 않은 기업 — 기업 관리 › 가입 검토에 뜨는 기업과 그 기업 관리자(승인 대기).
 * 승인 전이라 로그인 · 거래 신청은 할 수 없다. 계정 유형 · 상태의 모든 경우를 갖추려고 둔다(2026-11-30 사용자)
 */
export const PENDING_SIGNUP_COMPANY = { id: 10, name: '부곡정밀', address: '울산 남구 부곡로 45', email: 'han@bugokpm.co.kr', manager: '한승우' } as const;

/** 실제 대상 기업 5곳(데모 기업 빼고) */
export const REAL_COMPANIES = DEMO_COMPANIES.filter((c) => !c.demo);

const must = (c: DemoCompany | undefined, key: string | number): DemoCompany => {
  if (!c) throw new Error(`data/companies: 없는 기업 ${key}`);
  return c;
};
export const demoCompany = (id: number): DemoCompany => must(DEMO_COMPANIES.find((c) => c.id === id), id);
export const demoCompanyByName = (name: string): DemoCompany | undefined => DEMO_COMPANIES.find((c) => c.name === name);
export const demoCompanyByPlant = (plantId: number): DemoCompany | undefined => DEMO_COMPANIES.find((c) => c.plantId === plantId);

const round2 = (v: number) => Math.round(v * 100) / 100;
/** 기업의 설비 용량(kW) — 계약 유형을 주면 그 설비만, 안 주면 기업 전체 */
export const demoCapacityKw = (id: number, kind?: PlantContractKind): number => {
  const units = demoCompany(id).units.filter((u) => !kind || u.kind === kind);
  return round2(units.reduce((s, u) => s + u.capacityKw, 0));
};
/** 전체 계약(자가소비 + PPA) 설비 용량 합 */
export const DEMO_TOTAL_CAPACITY_KW = round2(DEMO_COMPANIES.reduce((s, c) => s + c.units.reduce((a, u) => a + u.capacityKw, 0), 0));

/** 자주 쓰는 용량 — 시드에서 숫자를 다시 적지 않게 */
export const KW = {
  HANGIL: demoCapacityKw(2),
  HANIL_SELF: demoCapacityKw(4, 'SELF_CONSUMPTION'),
  HANIL_PPA: demoCapacityKw(4, 'ONSITE'),
  HANIL: demoCapacityKw(4),
  YONGIN: demoCapacityKw(5),
  TAESUNG: demoCapacityKw(6),
  GUNHO: demoCapacityKw(7),
  MIPO: demoCapacityKw(9),
} as const;

/**
 * 설비만 있는 기업 — 태양광 계약(자가소비 · PPA) 없이 통합관제 설비를 가진 기업(2026-12-01 사용자: 연료전지 · ORC · EV 충전설비로 가입한 기업이 어떻게 보이는지).
 * 기업명은 26년도 연차평가 발표자료 그대로 — 연료전지 = 롯데SK에너루트(p.12 수행기관. 2026-12-01 사용자 — 전에는 p.25 구축 현황 표의 부지 업체명 롯데케미칼을 썼다),
 * ORC = 울산미포ORC발전(p.12 수행기관), EV 충전설비 = 울산테크노파크(p.12 수행기관, 설치 예정지는 통합안전관리센터 p.29).
 * 계약이 없어 위 기준표(DEMO_COMPANIES)에는 넣지 않는다 — 전력거래 · 청구서 · 온실가스 감축량에는 나오지 않고, 통합관제에서 자기 설비만 본다.
 * 담당자 이름 · 이메일은 데모 값이다(자료에 없다).
 */
export const FACILITY_COMPANIES = [
  { id: 12, name: '롯데SK에너루트', address: '울산 남구 상개동 427-5', plantId: 17601, what: '연료전지', email: 'fuelcell@test.com', manager: '신재현' },
  { id: 13, name: '울산미포ORC발전', address: '울산 남구 사평로 119', plantId: 17602, what: 'ORC', email: 'orc@test.com', manager: '유민호' },
  { id: 14, name: '울산테크노파크', address: '울산국가산단 통합안전관리센터', plantId: 17603, what: 'EV 충전설비', email: 'ev@test.com', manager: '배지수' },
] as const;
/** 그 기업이 계약 없이 가진 설비 번호(없으면 undefined) */
export const facilityPlantOf = (companyId: number | null | undefined) => FACILITY_COMPANIES.find((c) => c.id === companyId)?.plantId;
