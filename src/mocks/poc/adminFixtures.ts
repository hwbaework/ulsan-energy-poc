/**
 * 관리(ADMIN) 축 목업 — 기업/회원/역할·권한/승인/감사로그.
 * POC 기준: 운영사 1 · 발전사업자 1 · 전기사용자 다수.
 * 상태 변경(승인·정지 등)과 저장은 메모리에 반영되어 화면 흐름을 그대로 볼 수 있다.
 */
import { registerMock, pageOf } from './registry';
import { demoCompany } from '@/constants/demo-companies';

const NOW = '2026-09-18T09:00:00';
function daysAgo(days: number): string {
  const d = new Date(NOW);
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 19);
}

/* ── 기업 ─────────────────────────────────────────────── */
interface MockCompany {
  id: number;
  name: string;
  businessNumber: string;
  representativeName: string;
  bizType?: string;
  bizCategory?: string;
  /** 설립일 — 사업자등록증 '개업연월일'. 데모 기업은 실제 값을 받기 전이라 비어 있다 */
  foundedAt?: string;
  address: string;
  phone: string;
  email: string;
  status: string;
  businessTypes: string[];
  employeeCount: number;
  createdAt: string;
  updatedAt: string;
  /** 가입 때 올린 사업자등록증 — 이름 · 파일(data URL). POC 는 브라우저에, 실서비스는 파일 저장소 */
  licenseFileName?: string;
  licenseFileUrl?: string;
}
export const COMPANIES: MockCompany[] = [
  { id: 1, name: '울산 에너지 플랫폼', businessNumber: '610-88-00001', representativeName: '김운영', bizType: '전기업', bizCategory: '태양광 발전', address: '울산 남구 처용로 1', phone: '052-100-1000', email: 'admin@test.com', status: 'ACTIVE', businessTypes: ['SPC', '운영사'], employeeCount: 24, createdAt: daysAgo(400), updatedAt: daysAgo(10) },
  { id: 2, name: demoCompany(2).name, businessNumber: '610-81-30003', representativeName: '이수용', bizType: '제조업', bizCategory: '플라스틱 제품', address: demoCompany(2).address, phone: '052-300-3000', email: 'consumer@test.com', status: 'ACTIVE', businessTypes: ['전기사용자'], employeeCount: 58, createdAt: daysAgo(300), updatedAt: daysAgo(4) },
  { id: 4, name: demoCompany(4).name, businessNumber: '610-81-40004', representativeName: '최한일', bizType: '제조업, 전기업', bizCategory: '강관, 태양광 발전', address: demoCompany(4).address, phone: '052-400-4000', email: 'kim@hanil.co.kr', status: 'ACTIVE', businessTypes: ['전기사용자', '발전사업자'], employeeCount: 140, createdAt: daysAgo(320), updatedAt: daysAgo(2) },
  { id: 5, name: demoCompany(5).name, businessNumber: '610-81-50005', representativeName: '정용인', bizType: '제조업', bizCategory: '금속 가공', address: demoCompany(5).address, phone: '052-500-5000', email: 'park@yongin.co.kr', status: 'ACTIVE', businessTypes: ['전기사용자'], employeeCount: 72, createdAt: daysAgo(290), updatedAt: daysAgo(1) },
  // 실제 대상 기업 나머지 둘 — 전력거래 데모(CO.TAESUNG · CO.GUNHO)와 같은 번호, 주소는 통합관제 발전소 주소
  { id: 6, name: demoCompany(6).name, businessNumber: '610-81-60006', representativeName: '강태성', bizType: '제조업', bizCategory: '산업용 기계 부품', address: demoCompany(6).address, phone: '052-600-6000', email: 'info@taesung.co.kr', status: 'ACTIVE', businessTypes: ['전기사용자'], employeeCount: 45, createdAt: daysAgo(280), updatedAt: daysAgo(6) },
  { id: 7, name: demoCompany(7).name, businessNumber: '610-81-70007', representativeName: '윤건호', bizType: '건설업', bizCategory: '전기공사', address: demoCompany(7).address, phone: '052-700-7000', email: 'info@gunho.co.kr', status: 'ACTIVE', businessTypes: ['전기사용자'], employeeCount: 36, createdAt: daysAgo(260), updatedAt: daysAgo(5) },
  // 가입만 한 기업 — 계약 없음. 거래 신청의 기업 선택(CO.TEST)과 같은 번호(2026-11-24 사용자)
  { id: 8, name: '테스트 기업', businessNumber: '610-81-80008', representativeName: '김테스트', bizType: '제조업', bizCategory: '테스트', address: '울산 남구 처용로 8', phone: '052-800-8000', email: 'test@test.com', status: 'ACTIVE', businessTypes: ['전기사용자'], employeeCount: 10, createdAt: daysAgo(3), updatedAt: daysAgo(3) },
  // PPA 계약만 있는 기업 — 거래 계약 CT-2026-0016(CO.MIPO)과 같은 번호(데모 기업, 2026-11-24 사용자)
  { id: 9, name: demoCompany(9).name, businessNumber: '610-81-90009', representativeName: '오세진', bizType: '제조업', bizCategory: '금속 가공', address: demoCompany(9).address, phone: '052-900-9000', email: 'info@mipotech.co.kr', status: 'ACTIVE', businessTypes: ['발전사업자'], employeeCount: 48, createdAt: daysAgo(170), updatedAt: daysAgo(6) },
];

/* ── 회원 ─────────────────────────────────────────────── */
interface MockUser {
  id: number;
  email: string;
  name: string;
  phone: string;
  status: string;
  companyId: number;
  companyName: string;
  roles: string[];
  isActive: boolean;
  department: string;
  position: string;
  /** 기업 관리자 = 기업의 첫 계정(가입 시 기업 정보 함께 등록) · 기업 회원 = 이미 있는 기업에 합류한 계정 */
  /** 계정 유형 셋 — 관리자(관리자 소속) · 기업 관리자 · 기업 회원(2026-11-25 사용자: 관리자는 기업 관리자가 아니다) */
  accountType: 'ADMIN' | 'COMPANY_ADMIN' | 'COMPANY_MEMBER';
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}
export const USERS: MockUser[] = [
  { id: 1, email: 'admin@test.com', name: '김관리', phone: '010-1000-0001', status: 'ACTIVE', companyId: 1, companyName: '울산 에너지 플랫폼', roles: ['SYSTEM_ADMIN'], isActive: true, department: '운영팀', position: '팀장', accountType: 'ADMIN', lastLoginAt: daysAgo(0), createdAt: daysAgo(400), updatedAt: daysAgo(0) },
  { id: 3, email: 'operator@test.com', name: '박발전', phone: '010-2000-0002', status: 'ACTIVE', companyId: 4, companyName: demoCompany(4).name, roles: ['COMPANY'], isActive: true, department: '발전운영팀', position: '과장', accountType: 'COMPANY_ADMIN', lastLoginAt: daysAgo(1), createdAt: daysAgo(320), updatedAt: daysAgo(1) },
  { id: 2, email: 'consumer@test.com', name: '이수용', phone: '010-3000-0003', status: 'ACTIVE', companyId: 2, companyName: demoCompany(2).name, roles: ['COMPANY'], isActive: true, department: '시설관리팀', position: '대리', accountType: 'COMPANY_ADMIN', lastLoginAt: daysAgo(2), createdAt: daysAgo(300), updatedAt: daysAgo(2) },
  { id: 4, email: 'kim@hanil.co.kr', name: '김한일', phone: '010-4000-0004', status: 'ACTIVE', companyId: 4, companyName: demoCompany(4).name, roles: ['COMPANY'], isActive: true, department: '설비팀', position: '차장', accountType: 'COMPANY_MEMBER', lastLoginAt: daysAgo(3), createdAt: daysAgo(90), updatedAt: daysAgo(3) },
  // 관리자 소속 회원 — 관리자는 역할 하나(최고 관리자 따로 없음, 2026-11-24)
  { id: 7, email: 'manager@test.com', name: '정관리', phone: '010-1000-0007', status: 'ACTIVE', companyId: 1, companyName: '울산 에너지 플랫폼', roles: ['TEST_ROLE'], isActive: true, department: '운영팀', position: '대리', accountType: 'ADMIN', lastLoginAt: daysAgo(1), createdAt: daysAgo(200), updatedAt: daysAgo(1) },
  // 한길 기업 회원 — 기업 관리자(이수용)와 달리 운전 일정 · 결제 수단 · 정산 계좌는 보기만(2026-11-24)
  { id: 8, email: 'choi@hangil.co.kr', name: '최한길', phone: '010-3000-0008', status: 'ACTIVE', companyId: 2, companyName: demoCompany(2).name, roles: ['COMPANY'], isActive: true, department: '시설관리팀', position: '사원', accountType: 'COMPANY_MEMBER', lastLoginAt: daysAgo(4), createdAt: daysAgo(60), updatedAt: daysAgo(4) },
  // 테스트 기업의 기업 관리자 — 가입 승인까지 끝났고 계약은 없다
  { id: 9, email: 'test@test.com', name: '김테스트', phone: '010-8000-0009', status: 'ACTIVE', companyId: 8, companyName: '테스트 기업', roles: ['COMPANY'], isActive: true, department: '관리부', position: '과장', accountType: 'COMPANY_ADMIN', lastLoginAt: null, createdAt: daysAgo(3), updatedAt: daysAgo(3) },
  // 미포테크의 기업 관리자 — PPA 계약만 있는 기업
  { id: 10, email: 'ppa@test.com', name: '오세진', phone: '010-9000-0010', status: 'ACTIVE', companyId: 9, companyName: demoCompany(9).name, roles: ['COMPANY'], isActive: true, department: '설비팀', position: '부장', accountType: 'COMPANY_ADMIN', lastLoginAt: daysAgo(1), createdAt: daysAgo(170), updatedAt: daysAgo(6) },
  // 승인 대기 — 기업 관리자(용인금속 첫 가입) · 기업 회원(한일튜브 소속 추가 가입)
  { id: 5, email: 'park@yongin.co.kr', name: '박용인', phone: '010-5000-0005', status: 'PENDING', companyId: 5, companyName: demoCompany(5).name, roles: ['COMPANY'], isActive: false, department: '관리부', position: '과장', accountType: 'COMPANY_ADMIN', lastLoginAt: null, createdAt: daysAgo(1), updatedAt: daysAgo(1) },
  { id: 6, email: 'lee@hanil.co.kr', name: '이설비', phone: '010-6000-0006', status: 'PENDING', companyId: 4, companyName: demoCompany(4).name, roles: ['COMPANY'], isActive: false, department: '설비팀', position: '사원', accountType: 'COMPANY_MEMBER', lastLoginAt: null, createdAt: daysAgo(0), updatedAt: daysAgo(0) },
];

/* ── 역할 ─────────────────────────────────────────────── */
interface MockRole {
  id: number;
  name: string;
  code: string;
  description: string;
  defaultPath: string;
  system: boolean;
}
export const ROLES: MockRole[] = [
  // 기본 역할 둘 — 운영(관리자 계정의 기본) · 일반(기업 계정의 기본). 계정 유형(관리자 · 기업 관리자 · 기업 회원)과 글자가 겹치지 않게 지은 이름이고, 어느 화면에서나 같은 글자로 쓴다(2026-11-25 사용자)
  { id: 1, name: '운영', code: 'SYSTEM_ADMIN', description: '관리자 계정의 기본 역할 · 모든 메뉴', defaultPath: '/dashboard', system: true },
  // 기업 계정의 기본 역할은 '기업' 하나 — 발전사업자 · 전기사용자는 역할이 아니다(계정 유형도 아니다). 메뉴 차이는 계약 유형에서 나온다(2026-11-25 사용자)
  { id: 2, name: '일반', code: 'COMPANY', description: '기업 계정의 기본 역할 · 관리 메뉴를 뺀 메뉴', defaultPath: '/dashboard', system: true },
  // 추가한 역할 예시 — 수정·삭제 가능. 통합관제 메뉴만 보는 관리자 소속 회원(정관리)에게 배정해 둔다
  { id: 4, name: '관제 담당', code: 'TEST_ROLE', description: '통합관제 메뉴만', defaultPath: '/dashboard', system: false },
];

/* ── 메뉴 (역할·권한 트리) ─────────────────────────────── */
// 메뉴 트리 — app/(main)/layout.tsx 의 GNB/LNB(관리자 페르소나)와 같은 구조. depth 0 = GNB, 1 = LNB, 2 = LNB 하위
interface MockMenu {
  id: number;
  parentId: number | null;
  menuCode: string;
  name: string;
  path: string | null;
  icon: null;
  depth: number;
  sortOrder: number;
  isVisible: boolean;
}
export const MENUS: MockMenu[] = [];
let menuSeq = 0;
function addMenu(name: string, menuCode: string, path: string | null, parentId: number | null, depth: number): number {
  const id = ++menuSeq;
  MENUS.push({ id, parentId, menuCode, name, path, icon: null, depth, sortOrder: id, isVisible: true });
  return id;
}
// 통합관제
const M_CONTROL = addMenu('통합관제', 'CONTROL', '/dashboard', null, 0);
addMenu('대시보드', 'CONTROL_DASHBOARD', '/dashboard', M_CONTROL, 1);
const M_MAP = addMenu('관제 홈(지도)', 'CONTROL_MAP', '/monitoring', M_CONTROL, 1);
addMenu('발전소 상세', 'CONTROL_PLANT', '/monitoring/plant', M_CONTROL, 1);
addMenu('이상감지 관리', 'CONTROL_ANOMALY', '/monitoring/anomalies', M_CONTROL, 1);
// 안전운영 — 예지보전 · 안전은 통합관제 바로 아래(DiSOP 묶음 없음, 2026-11-23 사용자)
addMenu('예지보전', 'CONTROL_PREDICTIVE', '/control/predictive', M_CONTROL, 1);
addMenu('안전', 'CONTROL_SAFETY', '/control/safety', M_CONTROL, 1);
addMenu('AI통합 모니터링', 'CONTROL_DT', 'https://terrawatt.pairworks.net/', M_CONTROL, 1);
addMenu('보고서', 'CONTROL_REPORT', '/monitoring/reports', M_CONTROL, 1);
// RE100
const M_RE100 = addMenu('RE100', 'RE100', '/platform/trading', null, 0);
addMenu('거래 신청', 'RE100_TRADING', '/platform/trading', M_RE100, 1);
addMenu('거래 이력', 'RE100_HISTORY', '/platform/trading/history', M_RE100, 1);
addMenu('거래 승인', 'RE100_APPROVALS', '/platform/trading/approvals', M_RE100, 1);
addMenu('계약 현황', 'RE100_DASHBOARD', '/platform/ppa/dashboard', M_RE100, 1);
addMenu('내 계약', 'RE100_CONTRACTS', '/platform/ppa/contracts', M_RE100, 1);
addMenu('변경·해지', 'RE100_CONTRACT_CHANGES', '/platform/trading/changes', M_RE100, 1);
const M_BILLING = addMenu('수익·정산', 'RE100_BILLING', null, M_RE100, 1);
addMenu('세금계산서', 'RE100_BILLING_TAX', '/platform/ppa/billing/tax-invoice', M_BILLING, 2);
addMenu('청구서', 'RE100_BILLING_INVOICE', '/platform/ppa/billing/invoices', M_BILLING, 2);
addMenu('문서 관리', 'RE100_DOCUMENTS', '/platform/ppa/documents', M_RE100, 1);
// E-데이터마켓
const M_EDATA = addMenu('E-데이터마켓', 'EDATA', '/e-data/inventory', null, 0);
const M_GHG = addMenu('온실가스 인벤토리', 'EDATA_GHG', null, M_EDATA, 1);
addMenu('배출시설 정보', 'EDATA_GHG_FACILITY', '/e-data/inventory', M_GHG, 2);
addMenu('배출원 현황', 'EDATA_GHG_SOURCES', '/e-data/inventory/sources', M_GHG, 2);
addMenu('배출계수 관리', 'EDATA_GHG_FACTORS', '/e-data/inventory/factors', M_GHG, 2);
addMenu('배출량 산정', 'EDATA_GHG_CALC', '/e-data/inventory/calculation', M_GHG, 2);
addMenu('명세서', 'EDATA_GHG_STATEMENT', '/e-data/inventory/statement', M_GHG, 2);
addMenu('보고서', 'EDATA_GHG_REPORT', '/e-data/inventory/disclosure', M_GHG, 2);
const M_CARBON = addMenu('카본 마켓플레이스', 'EDATA_CARBON', null, M_EDATA, 1);
addMenu('탄소배출권 정보', 'EDATA_CARBON_INFO', '/carbon', M_CARBON, 2);
addMenu('탄소배출권 KRX 거래', 'EDATA_CARBON_KRX', '/carbon/krx', M_CARBON, 2);
addMenu('탄소배출권 장외거래', 'EDATA_CARBON_OTC', '/carbon/otc', M_CARBON, 2);
addMenu('탄소배출권 계약관리', 'EDATA_CARBON_ETRS', '/carbon/etrs', M_CARBON, 2);
addMenu('외부감축사업 정보', 'EDATA_CARBON_OFFSET', '/carbon/offset', M_CARBON, 2);
addMenu('외부감축사업 보고서', 'EDATA_CARBON_VOLUNTARY', '/carbon/voluntary', M_CARBON, 2);
const M_DATA = addMenu('데이터 마켓플레이스', 'EDATA_MARKET', null, M_EDATA, 1);
addMenu('데이터 등록/신청', 'EDATA_MARKET_CATALOG', '/e-data/catalog', M_DATA, 2);
addMenu('거래 현황', 'EDATA_MARKET_TRADING', '/e-data/trading', M_DATA, 2);
addMenu('정산', 'EDATA_MARKET_SETTLEMENT', '/e-data/trading/settlement', M_DATA, 2);
addMenu('API 허브', 'EDATA_MARKET_API', '/e-data/api-hub', M_DATA, 2);
// 관리
const M_ADMIN = addMenu('관리', 'ADMIN', '/platform/companies', null, 0);
addMenu('기업 정보', 'ADMIN_ORG', '/org', M_ADMIN, 1);
addMenu('설정', 'ADMIN_ORG_SETTINGS', '/org/settings', M_ADMIN, 1);
addMenu('내 계정', 'ADMIN_PROFILE', '/org/profile', M_ADMIN, 1);
addMenu('기업 관리', 'ADMIN_COMPANIES', '/platform/companies', M_ADMIN, 1);
addMenu('회원 관리', 'ADMIN_USERS', '/platform/users', M_ADMIN, 1);
addMenu('역할·권한', 'ADMIN_ROLES', '/platform/roles', M_ADMIN, 1);
// 승인 관리 · 거래 승인(운영)은 2026-11-09 제거 — 거래 승인은 RE100 › 거래 승인 하나, 가입 · 기업 정보 변경 검토는 기업 관리 · 회원 관리에서
addMenu('알림 설정', 'ADMIN_NOTIFICATIONS', '/platform/notification-settings', M_ADMIN, 1);
addMenu('에너지 설정', 'ADMIN_ENERGY_SETTINGS', '/platform/energy-settings', M_ADMIN, 1);

function isUnder(menu: MockMenu, rootId: number): boolean {
  let cur: MockMenu | undefined = menu;
  while (cur) {
    if (cur.id === rootId) return true;
    cur = MENUS.find((m) => m.id === cur!.parentId);
  }
  return false;
}
// 역할별 메뉴 권한 — 관리자=전체 쓰기 · 기업=관리 트리와 관제 홈(지도) 제외 조회. 화면에서 저장하면 여기에 반영된다
interface MenuPerm { canRead: boolean; canWrite: boolean }
const ROLE_MENU_PERMS: Record<number, Record<number, MenuPerm>> = { 1: {}, 2: {}, 4: {} };
for (const m of MENUS) {
  ROLE_MENU_PERMS[1]![m.id] = { canRead: true, canWrite: true };
  if (!isUnder(m, M_ADMIN) && m.id !== M_MAP) {
    ROLE_MENU_PERMS[2]![m.id] = { canRead: true, canWrite: false };
  }
  // 관제 담당(추가한 역할 예시): 통합관제만 접근
  if (isUnder(m, M_CONTROL)) ROLE_MENU_PERMS[4]![m.id] = { canRead: true, canWrite: false };
}
/**
 * 이 역할들로 그 화면에 들어갈 수 있는가 — 역할 · 권한에 저장된 메뉴 권한(조회) 기준. 역할 가운데 하나라도 되면 된다.
 * 메뉴 표에 없는 주소, 역할 표에 없는 역할(데모 전환 계정)은 막지 않는다
 */
export function canReadMenuPath(roleCodes: string[], path: string): boolean {
  // 같은 주소를 가진 메뉴가 둘이면(RE100 과 거래 신청) 아래쪽 메뉴가 기준
  const menu = MENUS.filter((m) => m.path === path).sort((x, y) => y.depth - x.depth)[0];
  if (!menu) return true;
  // 로그인 계정은 안쪽에서 아직 발전사업자 · 전기사용자 코드로 화면을 가른다(계약 유형 판정으로 옮기기 전) — 권한은 둘 다 '기업' 역할의 것
  const codes = roleCodes.map((c) => (c === 'POWER_OPERATOR' || c === 'CONSUMER_MANAGER' ? 'COMPANY' : c));
  const roleIds = ROLES.filter((r) => codes.includes(r.code)).map((r) => r.id);
  if (roleIds.length === 0) return true;
  return roleIds.some((id) => !!ROLE_MENU_PERMS[id]?.[menu.id]?.canRead);
}
function roleMenusOf(roleId: number) {
  return Object.entries(ROLE_MENU_PERMS[roleId] ?? {}).map(([menuIdStr, p]) => {
    const menuId = Number(menuIdStr);
    const m = MENUS.find((x) => x.id === menuId)!;
    return { id: roleId * 100 + menuId, roleId, menuId, menuName: m.name, canRead: p.canRead, canWrite: p.canWrite, canDelete: p.canWrite };
  });
}

/* ── 감사 로그 ─────────────────────────────────────────── */
export const AUDIT_LOGS = [
  { id: 1, userId: 1, userName: '김관리', action: 'LOGIN', entityType: 'AUTH', detail: '김관리 로그인', ipAddress: '10.0.0.12', createdAt: daysAgo(0) },
  { id: 2, userId: 1, userName: '김관리', action: 'APPROVE', entityType: 'COMPANY', entityId: 4, detail: '한일튜브 가입 승인', ipAddress: '10.0.0.12', createdAt: daysAgo(2) },
  { id: 3, userId: 3, userName: '박발전', action: 'CREATE', entityType: 'TRADE', entityId: 101, detail: '거래 신청 등록', ipAddress: '10.0.1.33', createdAt: daysAgo(2) },
  { id: 4, userId: 1, userName: '김관리', action: 'UPDATE', entityType: 'ROLE', entityId: 3, detail: '전기사용자 메뉴 권한 변경', ipAddress: '10.0.0.12', createdAt: daysAgo(5) },
  { id: 5, userId: 2, userName: '이수용', action: 'LOGIN', entityType: 'AUTH', detail: '이수용 로그인', ipAddress: '10.0.2.51', createdAt: daysAgo(6) },
];

/* ── helpers ───────────────────────────────────────────── */
function byStatus<T extends { status: string }>(rows: T[], status: string | null): T[] {
  return status ? rows.filter((r) => r.status === status) : rows;
}
function setCompanyStatus(id: number, status: string) {
  const c = COMPANIES.find((x) => x.id === id);
  if (c) { c.status = status; c.updatedAt = new Date().toISOString().slice(0, 19); }
  persistAll();
  return {};
}
/* ── 저장 — 가입 · 승인 · 기업 정보 변경이 새로고침해도 남게(브라우저 localStorage). 시드가 바뀌면 키 버전을 올린다 ── */
const ADMIN_KEY = 'ulsan-admin-poc-v5'; // v5 — 2026-11-30 용인금속은 활성 기업(계약 · 카드 · 정산 계좌가 있다), 가입 대기는 박용인만. v4 — 2026-11-30 한길 기업 id 2 · 이수용 2 · 박발전 3(로그인 · 전력거래 시드와 같게). // v3 — 역할 운영 · 일반 · 관제 담당(정관리). // v2 — 2026-11-25 계정 유형에 관리자 추가 · 역할 관리자/기업 둘 · 미포테크(저장본에 옛 값이 남아 있어 다시 시작)
function persistAll() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ADMIN_KEY, JSON.stringify({ companies: COMPANIES, users: USERS }));
  } catch {
    // 등록증 파일이 커서 저장 공간을 넘으면 파일만 빼고 저장
    try {
      window.localStorage.setItem(ADMIN_KEY, JSON.stringify({ companies: COMPANIES.map((c) => ({ ...c, licenseFileUrl: undefined })), users: USERS }));
    } catch {
      /* 저장 못 하면 이번 화면에서만 */
    }
  }
}
if (typeof window !== 'undefined') {
  try {
    const saved = JSON.parse(window.localStorage.getItem(ADMIN_KEY) ?? 'null') as { companies?: MockCompany[]; users?: MockUser[] } | null;
    if (saved?.companies && saved.users) {
      // 저장본에 없는 시드 기업(나중에 추가한 태성산업 · 건호이엔씨 등)은 붙인다
      const seeds = COMPANIES.filter((c) => !saved.companies!.some((x) => x.id === c.id));
      // 필수 칸(업태 · 종목 · 주소)이 빈 저장본은 시드 값으로 채운다 — 필수로 바꾸기 전에 저장된 데이터(2026-11-06)
      for (const c of saved.companies) {
        const seed = COMPANIES.find((x) => x.id === c.id);
        if (!seed) continue;
        if (!c.bizType) c.bizType = seed.bizType;
        if (!c.bizCategory) c.bizCategory = seed.bizCategory;
        if (!c.address) c.address = seed.address;
      }
      COMPANIES.splice(0, COMPANIES.length, ...saved.companies, ...seeds);
      USERS.splice(0, USERS.length, ...saved.users);
    }
  } catch {
    /* 깨졌으면 시드로 */
  }
}

function setUserStatus(id: number, status: string) {
  const u = USERS.find((x) => x.id === id);
  if (u) { u.status = status; u.isActive = status === 'ACTIVE'; u.updatedAt = new Date().toISOString().slice(0, 19); }
  persistAll();
  return {};
}
function updateCompanyFixture(id: number, body: unknown) {
  const c = COMPANIES.find((x) => x.id === id);
  if (c && body && typeof body === 'object') {
    const d = body as Record<string, unknown>;
    if (typeof d.name === 'string') c.name = d.name;
    if (typeof d.representativeName === 'string') c.representativeName = d.representativeName;
    if (typeof d.phone === 'string') c.phone = d.phone;
    if (typeof d.address === 'string') c.address = d.address;
    if (typeof d.businessNumber === 'string') c.businessNumber = d.businessNumber;
    if (typeof d.bizType === 'string') c.bizType = d.bizType;
    if (typeof d.bizCategory === 'string') c.bizCategory = d.bizCategory;
    if (typeof d.foundedAt === 'string') c.foundedAt = d.foundedAt;
    c.updatedAt = new Date().toISOString().slice(0, 19);
  }
  persistAll();
  return c ?? COMPANIES[0];
}

/* ── 라우트 등록 ───────────────────────────────────────── */
// 회원
registerMock(/^\/users$/, ({ query }) => {
  const status = query.get('status');
  const kw = query.get('keyword');
  let rows = byStatus(USERS, status);
  if (kw) rows = rows.filter((u) => u.name.includes(kw) || u.email.includes(kw) || u.companyName.includes(kw));
  return pageOf(rows, 100);
}, 'GET');
// 회원 등록 — 초기 비밀번호는 화면에서 a123456789 고정. 역할·연락처·부서는 등록 직후 별도 API 로 붙는다
registerMock(/^\/users$/, ({ body }) => {
  const b = (body ?? {}) as { email?: string; name?: string; companyId?: number; phone?: string; department?: string; accountType?: 'ADMIN' | 'COMPANY_ADMIN' | 'COMPANY_MEMBER' };
  const company = COMPANIES.find((c) => c.id === Number(b.companyId));
  const now = new Date().toISOString().slice(0, 19);
  const u: MockUser = {
    id: Math.max(0, ...USERS.map((x) => x.id)) + 1,
    email: b.email ?? '',
    name: b.name ?? '',
    phone: b.phone ?? '',
    status: 'ACTIVE',
    companyId: company?.id ?? 0,
    companyName: company?.name ?? '',
    roles: [],
    isActive: true,
    department: b.department ?? '',
    position: '',
    accountType: company?.id === 1 ? 'ADMIN' : b.accountType === 'COMPANY_ADMIN' ? 'COMPANY_ADMIN' : 'COMPANY_MEMBER',
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  };
  USERS.unshift(u);
  persistAll();
  return u;
}, 'POST');
registerMock(/^\/users\/(\d+)$/, ({ match }) => USERS.find((u) => u.id === Number(match[1])) ?? USERS[0]);
registerMock(/^\/users\/(\d+)\/activate$/, ({ match }) => setUserStatus(Number(match[1]), 'ACTIVE'), 'PATCH');
registerMock(/^\/users\/(\d+)\/suspend$/, ({ match }) => setUserStatus(Number(match[1]), 'SUSPENDED'), 'PATCH');
// 비밀번호 초기화 — 관리자가 초기화하면 a123456789 로 바뀐다(목업은 응답만)
registerMock(/^\/users\/(\d+)\/reset-password$/, () => ({}), 'PATCH');

// 회원가입 — 기업 회원. 신규 기업이면 기업(대기)도 함께 만든다. 둘 다 승인 관리에서 검토 뒤 활성
registerMock(/^\/auth\/signup$/, ({ body }) => {
  const b = (body ?? {}) as Record<string, string | number | undefined>;
  const now = new Date().toISOString().slice(0, 19);
  let company = b.existingCompanyId ? COMPANIES.find((c) => c.id === Number(b.existingCompanyId)) : undefined;
  const isNew = !company;
  if (!company) {
    const role = String(b.enterpriseRole ?? '');
    company = {
      id: Math.max(0, ...COMPANIES.map((x) => x.id)) + 1,
      name: String(b.companyName ?? ''),
      businessNumber: String(b.businessNumber ?? ''),
      representativeName: String(b.representative ?? ''),
      bizType: String(b.bizType ?? ''),
      bizCategory: String(b.bizCategory ?? ''),
      foundedAt: String(b.foundedAt ?? ''),
      address: String(b.companyAddress ?? ''),
      phone: String(b.companyPhone ?? ''),
      email: String(b.email ?? ''),
      status: 'PENDING',
      businessTypes: [role === 'POWER_OPERATOR' ? '발전사업자' : '전기사용자'],
      employeeCount: 0,
      createdAt: now,
      updatedAt: now,
      licenseFileName: b.licenseFileName ? String(b.licenseFileName) : undefined,
      licenseFileUrl: b.licenseFileUrl ? String(b.licenseFileUrl) : undefined,
    };
    COMPANIES.push(company);
  }
  const u: MockUser = {
    id: Math.max(0, ...USERS.map((x) => x.id)) + 1,
    email: String(b.email ?? ''),
    name: String(b.name ?? ''),
    phone: String(b.phone ?? ''),
    status: 'PENDING',
    companyId: company.id,
    companyName: company.name,
    roles: [],
    isActive: false,
    department: String(b.department ?? ''),
    position: '',
    accountType: isNew ? 'COMPANY_ADMIN' : 'COMPANY_MEMBER',
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  };
  USERS.unshift(u);
  persistAll();
  return {};
}, 'POST');

// 기업
registerMock(/^\/companies$/, ({ query }) => {
  const q = query.get('q');
  let rows = COMPANIES.slice();
  if (q) rows = rows.filter((c) => c.name.includes(q) || c.businessNumber.includes(q));
  return pageOf(rows, 100);
});
// 전력거래 데모의 한길은 2번(CO.CONSUMER_LOGIN), 기업 관리의 한길은 3번 — 같은 기업으로 본다.
// 없는 번호는 첫 기업(울산 에너지 플랫폼)으로 돌리지 않는다(다른 기업 정보가 섞여 보이지 않게)
const COMPANY_ALIAS: Record<number, number> = { 2: 3 };
registerMock(
  /^\/companies\/(\d+)$/,
  ({ match }) => {
    const id = COMPANY_ALIAS[Number(match[1])] ?? Number(match[1]);
    const c = COMPANIES.find((x) => x.id === id);
    if (!c) throw new Error('기업을 찾을 수 없습니다');
    return c;
  },
  'GET',
);
registerMock(/^\/companies\/(\d+)$/, ({ match, body }) => updateCompanyFixture(Number(match[1]), body), 'PUT');
registerMock(/^\/companies\/(\d+)\/activate$/, ({ match }) => setCompanyStatus(Number(match[1]), 'ACTIVE'), 'PATCH');
registerMock(/^\/companies\/(\d+)\/suspend$/, ({ match }) => setCompanyStatus(Number(match[1]), 'SUSPENDED'), 'PATCH');
registerMock(/^\/companies\/(\d+)\/contacts$/, () => []);

// 역할·권한 — 역할 추가·수정·삭제, 메뉴 권한 부여·회수, 회원 역할 배정 전부 메모리에 반영
registerMock(/^\/roles$/, () => ROLES, 'GET');
registerMock(/^\/roles$/, ({ body }) => {
  const b = (body ?? {}) as { code?: string; name?: string; description?: string };
  const id = Math.max(0, ...ROLES.map((x) => x.id)) + 1;
  const r: MockRole = {
    id,
    name: b.name ?? '',
    // 코드는 자동 부여 — 화면에서 입력받지 않는다
    code: b.code ? b.code.toUpperCase() : `ROLE_${id}`,
    description: b.description ?? '',
    defaultPath: '/dashboard',
    system: false,
  };
  ROLES.push(r);
  // 새 역할은 고정 메뉴(통합관제 › 대시보드 — 로그인하면 처음 가는 화면)를 가진 채로 만들어진다
  ROLE_MENU_PERMS[r.id] = Object.fromEntries(MENUS.filter((m) => m.id === M_CONTROL || m.menuCode === 'CONTROL_DASHBOARD').map((m) => [m.id, { canRead: true, canWrite: false }]));
  return r;
}, 'POST');
registerMock(/^\/roles\/(\d+)$/, ({ match, body }) => {
  const r = ROLES.find((x) => x.id === Number(match[1]));
  const b = (body ?? {}) as { name?: string; description?: string };
  if (r) {
    if (typeof b.name === 'string') r.name = b.name;
    if (typeof b.description === 'string') r.description = b.description;
  }
  return r ?? ROLES[0];
}, 'PUT');
registerMock(/^\/roles\/(\d+)$/, ({ match }) => {
  const idx = ROLES.findIndex((x) => x.id === Number(match[1]) && !x.system);
  if (idx >= 0) {
    delete ROLE_MENU_PERMS[ROLES[idx]!.id];
    ROLES.splice(idx, 1);
  }
  return {};
}, 'DELETE');
registerMock(/^\/roles\/assign-by-code$/, ({ body }) => {
  const b = (body ?? {}) as { userId?: number; roleCode?: string };
  const u = USERS.find((x) => x.id === Number(b.userId));
  if (u && b.roleCode) u.roles = [b.roleCode];
  return {};
}, 'POST');
registerMock(/^\/menus$/, () => MENUS);
registerMock(/^\/roles\/(\d+)\/menus$/, ({ match }) => roleMenusOf(Number(match[1])), 'GET');
registerMock(/^\/roles\/(\d+)\/menus$/, ({ match, body }) => {
  const roleId = Number(match[1]);
  const b = (body ?? {}) as { menuId?: number; canRead?: boolean; canWrite?: boolean };
  if (b.menuId) {
    ROLE_MENU_PERMS[roleId] = ROLE_MENU_PERMS[roleId] ?? {};
    ROLE_MENU_PERMS[roleId]![b.menuId] = { canRead: !!b.canRead, canWrite: !!b.canWrite };
  }
  return {};
}, 'POST');
registerMock(/^\/roles\/(\d+)\/menus\/(\d+)$/, ({ match }) => {
  const perms = ROLE_MENU_PERMS[Number(match[1])];
  if (perms) delete perms[Number(match[2])];
  return {};
}, 'DELETE');

// 감사 로그
registerMock(/^\/audit-logs$/, () => pageOf(AUDIT_LOGS, 20));
