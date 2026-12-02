/**
 * 계약 전 기업이 볼 수 있는 화면 — 가입만 하고 계약한 적이 없는 기업에게는 계약으로 가는 길만 연다(2026-11-30 사용자).
 * 가입만 하면 통합관제 · E-데이터마켓의 화면 구성이 전부 보이던 것을 막는다.
 *
 * | | 계약한 적 없는 기업 | 한 번이라도 계약한 기업 |
 * |---|---|---|
 * | 위 메뉴 | RE100, 설정 | 통합관제, RE100, E-데이터마켓, 설정 |
 * | RE100 | 거래 신청, 거래 이력, 컨설팅 홈, 내 컨설팅, 무료진단, RE100 교육 | 전부 |
 * | 처음 화면 | 컨설팅 홈 | 대시보드 |
 *
 * · '계약한 적'은 승인된 계약(진행 중 · 해지)이 하나라도 있는 것 — 전자서명 대기는 아직 아니다. 해지한 뒤에도 지난 기록을 볼 수 있게 열어 둔다.
 * · 열리는 것은 계약 이력으로 자동이다(역할을 따로 주지 않는다).
 * · 메뉴만 숨기지 않고 주소로 직접 들어오는 것도 처음 화면으로 돌려보낸다(app/(main)/layout.tsx).
 * · 관리자는 해당 없음.
 */
import type { Contract } from '@/types/trading-poc';
import { facilityPlantOf } from '@/data/companies';

/** 계약 전 기업의 처음 화면 — 컨설팅 홈. 가입하고 바로 거래를 신청하지 않을 수도 있어 신청 화면으로 밀지 않는다(2026-11-30 사용자) */
export const PRE_CONTRACT_HOME = '/consulting';

/** 계약 전에도 열리는 메뉴(왼쪽 메뉴의 주소 그대로) */
export const PRE_CONTRACT_MENU = new Set<string>([
  '/generator/trading', // 거래 신청
  '/generator/trading/history', // 거래 이력
  '/consulting', // 컨설팅 홈
  '/consulting/status', // 내 컨설팅
  '/consulting/diagnosis', // 무료진단
  '/re100/education', // RE100 교육
  '/org', // 기업 정보
  '/org/settings', // 설정
  '/org/profile', // 내 계정
  '/platform/users', // 회원 관리 — 기업 관리자만(메뉴에서 거른다). 계약 전에도 직원 가입을 검토해야 한다
  '/platform/notification-settings', // 알림 설정
]);

/** 계약 뒤에만 열리는 화면 — 계약 전에 열리는 주소 아래에 있지만 막아야 하는 것 */
const PRE_CONTRACT_BLOCKED = ['/generator/trading/approvals', '/generator/trading/changes', '/consulting/documents'];

/** 그 주소가 계약 전 기업에게 열려 있는지 — 열린 메뉴의 주소이거나 그 아래 화면(상세 · 작성) */
export function isPreContractPath(pathname: string): boolean {
  if (PRE_CONTRACT_BLOCKED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return false;
  return [...PRE_CONTRACT_MENU].some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** 한 번이라도 계약한 기업인지 — 승인된 계약(진행 중 · 해지)이 있는지 */
export function hasEverContracted(contracts: Contract[], companyId: number | null | undefined): boolean {
  if (companyId == null) return false;
  // 계약은 없어도 통합관제 설비(연료전지 · ORC · EV 충전설비)를 가진 기업은 볼 화면이 있다 — 열어 둔다(data/companies FACILITY_COMPANIES)
  if (facilityPlantOf(companyId) !== undefined) return true;
  return contracts.some((c) => c.consumerCompanyId === companyId && (c.status === 'ACTIVE' || c.status === 'TERMINATED'));
}

/**
 * 설비만 있는 기업 — 태양광 계약 없이 통합관제 설비(연료전지 · ORC · EV 충전설비)만 가진 기업(data/companies FACILITY_COMPANIES).
 * 자기 설비 상세만 본다(2026-12-01 사용자). 대시보드는 계약 설비의 화면이라 닫는다 — 관리자 대시보드에도 이 설비들은 없다(관제 홈 · 발전소 상세에서 본다).
 * 예지보전 · 안전 · 보고서는 DX 센서 · 태양광 식으로 그리는 화면이라 이 설비들에는 맞지 않아 닫는다. 통합관제의 처음 화면은 자기 설비 상세.
 * 태양광 계약이 생기면(승인) 다른 기업과 같이 전부 열린다.
 */
export const FACILITY_ONLY_HOME = '/monitoring/plant';
const FACILITY_ONLY_BLOCKED = [
  '/dashboard',
  '/control/predictive',
  '/control/safety',
  '/monitoring/reports',
  // RE100 — 계약이 있어야 내용이 생기는 화면은 계약 전 기업처럼 닫는다. 거래 신청 · 거래 이력 · 컨설팅 · 무료진단 · 교육은 연다(2026-12-02 사용자)
  ...PRE_CONTRACT_BLOCKED,
  '/generator/ppa/contracts', // 내 계약
  '/generator/ppa/direct', // 수익·정산
  '/generator/ppa/documents', // 문서 관리(전력거래)
];
export const isFacilityOnlyBlocked = (pathname: string) => FACILITY_ONLY_BLOCKED.some((p) => pathname === p || pathname.startsWith(`${p}/`));
/**
 * 수익·정산(세금계산서 · 청구서)은 PPA 계약이 있는 기업만 — 자가소비는 매달 내는 돈이 없다(2026-12-02 사용자).
 * PPA 계약(진행 중 · 해지)이 한 번도 없으면 메뉴에서 빼고, 주소로 들어와도 처음 화면으로 돌려보낸다(app/(main)/layout.tsx).
 */
export const PPA_ONLY_PATH = '/generator/ppa/direct';
export const isPpaOnlyPath = (pathname: string) => pathname === PPA_ONLY_PATH || pathname.startsWith(`${PPA_ONLY_PATH}/`);
export function hasEverPpa(contracts: Contract[], companyId: number | null | undefined): boolean {
  if (companyId == null) return false;
  return contracts.some((c) => c.consumerCompanyId === companyId && c.kind === 'ONSITE' && (c.status === 'ACTIVE' || c.status === 'TERMINATED'));
}

export function isFacilityOnly(contracts: Contract[], companyId: number | null | undefined): boolean {
  if (facilityPlantOf(companyId) === undefined) return false;
  return !contracts.some((c) => c.consumerCompanyId === companyId && (c.status === 'ACTIVE' || c.status === 'TERMINATED'));
}
