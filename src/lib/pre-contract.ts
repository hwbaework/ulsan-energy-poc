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
 * · 열리는 것은 계약 이력으로 자동이다(역할을 따로 주지 않는다). 특정 기업을 막아야 하면 기업 관리에서 정지.
 * · 메뉴만 숨기지 않고 주소로 직접 들어오는 것도 처음 화면으로 돌려보낸다(app/(main)/layout.tsx).
 * · 관리자는 해당 없음.
 */
import type { Contract } from '@/types/trading-poc';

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
  return contracts.some((c) => c.consumerCompanyId === companyId && (c.status === 'ACTIVE' || c.status === 'TERMINATED'));
}
