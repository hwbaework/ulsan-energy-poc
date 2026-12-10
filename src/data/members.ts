import type { MockCompany, MockUser } from '@/mocks/poc/adminFixtures';
import { FACILITY_COMPANIES, JOINED_ONLY_COMPANY, PENDING_SIGNUP_COMPANY, demoCompany } from './companies';

/**
 * 기업 · 회원 시드 — 관리 › 기업 관리 · 회원 관리에 보이는 목록.
 * 기업명 · 주소는 data/companies.ts 에서 가져온다(여기서 다시 적지 않는다). 사업자등록번호 · 대표자 · 연락처는 여기 한 곳.
 * 날짜는 기준일(MEMBERS_NOW)에서 며칠 전으로 적는다.
 */
export const MEMBERS_NOW = '2026-09-18T09:00:00';
export function daysAgo(days: number): string {
  const d = new Date(MEMBERS_NOW);
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 19);
}


/** 초기 비밀번호 — 관리자가 회원을 등록할 때 주는 값이고, 시드 회원(테스트 계정)의 비밀번호도 이 값이다. 가입한 사람은 가입 때 정한 비밀번호 */
export const INITIAL_PASSWORD = 'a123456789';

/* ── 기업 ── */
export const COMPANY_SEED: MockCompany[] = [
  { id: 1, name: '울산 에너지 플랫폼', businessNumber: '610-88-00001', representativeName: '김운영', bizType: '전기업', bizCategory: '태양광 발전', address: '울산 남구 처용로 1', phone: '052-100-1000', email: 'admin@test.com', status: 'ACTIVE', businessTypes: ['SPC', '운영사'], employeeCount: 24, createdAt: daysAgo(400), updatedAt: daysAgo(10) },
  { id: 2, name: demoCompany(2).name, businessNumber: '610-81-30003', representativeName: '이수용', bizType: '제조업', bizCategory: '플라스틱 제품', address: demoCompany(2).address, phone: '052-300-3000', email: 'consumer@test.com', status: 'ACTIVE', businessTypes: ['전기사용자'], employeeCount: 58, createdAt: daysAgo(300), updatedAt: daysAgo(4) },
  { id: 4, name: demoCompany(4).name, businessNumber: '610-81-40004', representativeName: '최한일', bizType: '제조업, 전기업', bizCategory: '강관, 태양광 발전', address: demoCompany(4).address, phone: '052-400-4000', email: 'kim@hanil.co.kr', status: 'ACTIVE', businessTypes: ['전기사용자', '발전사업자'], employeeCount: 140, createdAt: daysAgo(320), updatedAt: daysAgo(2) },
  { id: 5, name: demoCompany(5).name, businessNumber: '610-81-50005', representativeName: '정용인', bizType: '제조업', bizCategory: '금속 가공', address: demoCompany(5).address, phone: '052-500-5000', email: 'park@yongin.co.kr', status: 'ACTIVE', businessTypes: ['전기사용자'], employeeCount: 72, createdAt: daysAgo(290), updatedAt: daysAgo(1) },
  // 실제 대상 기업 나머지 둘 — 전력거래 데모(CO.TAESUNG · CO.GUNHO)와 같은 번호, 주소는 통합관제 발전소 주소
  { id: 6, name: demoCompany(6).name, businessNumber: '610-81-60006', representativeName: '강태성', bizType: '제조업', bizCategory: '산업용 기계 부품', address: demoCompany(6).address, phone: '052-600-6000', email: 'info@taesung.co.kr', status: 'ACTIVE', businessTypes: ['전기사용자'], employeeCount: 45, createdAt: daysAgo(280), updatedAt: daysAgo(6) },
  { id: 7, name: demoCompany(7).name, businessNumber: '610-81-70007', representativeName: '윤건호', bizType: '건설업', bizCategory: '전기공사', address: demoCompany(7).address, phone: '052-700-7000', email: 'info@gunho.co.kr', status: 'ACTIVE', businessTypes: ['전기사용자'], employeeCount: 36, createdAt: daysAgo(260), updatedAt: daysAgo(5) },
  // 가입만 한 기업 — 계약 없음. 방금 가입해 아직 신청을 하지 않았다(data/companies JOINED_ONLY_COMPANY)
  { id: JOINED_ONLY_COMPANY.id, name: JOINED_ONLY_COMPANY.name, businessNumber: '610-81-80008', representativeName: JOINED_ONLY_COMPANY.manager, bizType: '제조업', bizCategory: '자동차 부품', address: JOINED_ONLY_COMPANY.address, phone: '052-800-8000', email: JOINED_ONLY_COMPANY.email, status: 'ACTIVE', businessTypes: ['전기사용자'], employeeCount: 10, createdAt: daysAgo(3), updatedAt: daysAgo(3) },
  // 가입 신청 — 아직 승인 전(가입 검토 대기). 사업자등록증을 올리고 기다리는 기업(data/companies PENDING_SIGNUP_COMPANY)
  { id: PENDING_SIGNUP_COMPANY.id, name: PENDING_SIGNUP_COMPANY.name, businessNumber: '610-81-10010', representativeName: PENDING_SIGNUP_COMPANY.manager, bizType: '제조업', bizCategory: '정밀 기계 부품', address: PENDING_SIGNUP_COMPANY.address, phone: '052-110-1010', email: PENDING_SIGNUP_COMPANY.email, status: 'PENDING', businessTypes: ['전기사용자'], employeeCount: 22, createdAt: daysAgo(1), updatedAt: daysAgo(1) },
  // PPA 계약만 있는 기업 — 거래 계약 CT-2026-0016(CO.MIPO)과 같은 번호(데모 기업, 2026-11-24 사용자)
  { id: 9, name: demoCompany(9).name, businessNumber: '610-81-90009', representativeName: '오세진', bizType: '제조업', bizCategory: '금속 가공', address: demoCompany(9).address, phone: '052-900-9000', email: 'info@mipotech.co.kr', status: 'ACTIVE', businessTypes: ['발전사업자'], employeeCount: 48, createdAt: daysAgo(170), updatedAt: daysAgo(6) },
  // 설비만 있는 기업 — 연료전지 · ORC · EV 충전설비(data/companies FACILITY_COMPANIES). 사업자등록번호 · 대표자 · 연락처는 데모 값
  ...FACILITY_COMPANIES.map(
    (f, i): MockCompany => ({
      id: f.id,
      name: f.name,
      businessNumber: `610-81-${f.id}0${f.id}`,
      representativeName: f.manager,
      bizType: f.what === 'EV 충전설비' ? '서비스업' : '전기업',
      bizCategory: f.what === 'EV 충전설비' ? '전기차 충전' : `${f.what} 발전`,
      address: f.address,
      phone: `052-${f.id}0-${f.id}00`,
      email: f.email,
      status: 'ACTIVE',
      businessTypes: f.what === 'EV 충전설비' ? [] : ['발전사업자'],
      employeeCount: [120, 18, 64][i] ?? 10,
      createdAt: daysAgo(150 - i * 10),
      updatedAt: daysAgo(12 - i),
    }),
  ),
];

/* ── 회원 ── */
export const USER_SEED: MockUser[] = [
  { id: 1, email: 'admin@test.com', name: '김관리', phone: '010-1000-0001', status: 'ACTIVE', companyId: 1, companyName: '울산 에너지 플랫폼', roles: ['SYSTEM_ADMIN'], isActive: true, department: '운영팀', position: '팀장', accountType: 'ADMIN', lastLoginAt: daysAgo(0), createdAt: daysAgo(400), updatedAt: daysAgo(0) },
  { id: 3, email: 'operator@test.com', name: '박발전', phone: '010-2000-0002', status: 'ACTIVE', companyId: 4, companyName: demoCompany(4).name, roles: ['COMPANY'], isActive: true, department: '발전운영팀', position: '과장', accountType: 'COMPANY_ADMIN', lastLoginAt: daysAgo(1), createdAt: daysAgo(320), updatedAt: daysAgo(1) },
  { id: 2, email: 'consumer@test.com', name: '이수용', phone: '010-3000-0003', status: 'ACTIVE', companyId: 2, companyName: demoCompany(2).name, roles: ['COMPANY'], isActive: true, department: '시설관리팀', position: '대리', accountType: 'COMPANY_ADMIN', lastLoginAt: daysAgo(2), createdAt: daysAgo(300), updatedAt: daysAgo(2) },
  { id: 4, email: 'kim@hanil.co.kr', name: '김한일', phone: '010-4000-0004', status: 'ACTIVE', companyId: 4, companyName: demoCompany(4).name, roles: ['COMPANY'], isActive: true, department: '설비팀', position: '차장', accountType: 'COMPANY_MEMBER', lastLoginAt: daysAgo(3), createdAt: daysAgo(90), updatedAt: daysAgo(3) },
  // 한일튜브의 승인 대기 기업 회원 — 한일튜브 기업 관리자(박발전)의 설정 › 회원 관리에 [가입 검토]가 보이게(2026-12-10 사용자)
  { id: 17, email: 'lee@hanil.co.kr', name: '이서준', phone: '010-4000-0017', status: 'PENDING', companyId: 4, companyName: demoCompany(4).name, roles: ['COMPANY'], isActive: false, department: '설비팀', position: '사원', accountType: 'COMPANY_MEMBER', lastLoginAt: null, createdAt: daysAgo(0), updatedAt: daysAgo(0) },
  // 관리자 소속 회원 — 관리자는 역할 하나(최고 관리자 따로 없음, 2026-11-24)
  { id: 7, email: 'manager@test.com', name: '정관리', phone: '010-1000-0007', status: 'ACTIVE', companyId: 1, companyName: '울산 에너지 플랫폼', roles: ['SYSTEM_ADMIN'], isActive: true, department: '운영팀', position: '대리', accountType: 'ADMIN', lastLoginAt: daysAgo(1), createdAt: daysAgo(200), updatedAt: daysAgo(1) },
  // 한길 기업 회원 — 기업 관리자(이수용)와 달리 운전 일정 · 결제 수단 · 정산 계좌는 보기만(2026-11-24)
  // 한길의 기업 회원은 가입 승인 대기 — 한길 기업 관리자(이수용)가 설정 › 회원 관리의 가입 검토에서 승인해야 로그인된다(2026-12-02 사용자: 기업 관리자가 자기 기업 회원을 받는 경우)
  { id: 8, email: 'choi@hangil.co.kr', name: '최한길', phone: '010-3000-0008', status: 'PENDING', companyId: 2, companyName: demoCompany(2).name, roles: ['COMPANY'], isActive: false, department: '시설관리팀', position: '사원', accountType: 'COMPANY_MEMBER', lastLoginAt: null, createdAt: daysAgo(1), updatedAt: daysAgo(1) },
  // 계약 없는 기업의 기업 관리자 — 가입 승인까지 끝났고 계약은 없다
  { id: 9, email: JOINED_ONLY_COMPANY.email, name: JOINED_ONLY_COMPANY.manager, phone: '010-8000-0009', status: 'ACTIVE', companyId: JOINED_ONLY_COMPANY.id, companyName: JOINED_ONLY_COMPANY.name, roles: ['COMPANY'], isActive: true, department: '관리부', position: '과장', accountType: 'COMPANY_ADMIN', lastLoginAt: null, createdAt: daysAgo(3), updatedAt: daysAgo(3) },
  // 미포테크의 기업 관리자 — PPA 계약만 있는 기업
  { id: 10, email: 'ppa@test.com', name: '오세진', phone: '010-9000-0010', status: 'ACTIVE', companyId: 9, companyName: demoCompany(9).name, roles: ['COMPANY'], isActive: true, department: '설비팀', position: '부장', accountType: 'COMPANY_ADMIN', lastLoginAt: daysAgo(1), createdAt: daysAgo(170), updatedAt: daysAgo(6) },
  // 용인금속의 기업 관리자 — 결제 카드를 등록한 사람(data/cards)
  { id: 5, email: 'park@yongin.co.kr', name: '박용인', phone: '010-5000-0005', status: 'ACTIVE', companyId: 5, companyName: demoCompany(5).name, roles: ['COMPANY'], isActive: true, department: '관리부', position: '과장', accountType: 'COMPANY_ADMIN', lastLoginAt: daysAgo(5), createdAt: daysAgo(290), updatedAt: daysAgo(5) },
  // 승인 대기 — 기업 관리자(부곡정밀 첫 가입, 기업도 승인 전) · 기업 회원(여천테크 직원의 추가 가입 — 기업은 이미 승인됨)
  { id: 11, email: PENDING_SIGNUP_COMPANY.email, name: PENDING_SIGNUP_COMPANY.manager, phone: '010-1100-0011', status: 'PENDING', companyId: PENDING_SIGNUP_COMPANY.id, companyName: PENDING_SIGNUP_COMPANY.name, roles: ['COMPANY'], isActive: false, department: '관리부', position: '과장', accountType: 'COMPANY_ADMIN', lastLoginAt: null, createdAt: daysAgo(1), updatedAt: daysAgo(1) },
  { id: 6, email: JOINED_ONLY_COMPANY.pendingMember.email, name: JOINED_ONLY_COMPANY.pendingMember.name, phone: '010-6000-0006', status: 'PENDING', companyId: JOINED_ONLY_COMPANY.id, companyName: JOINED_ONLY_COMPANY.name, roles: ['COMPANY'], isActive: false, department: '생산팀', position: '사원', accountType: 'COMPANY_MEMBER', lastLoginAt: null, createdAt: daysAgo(0), updatedAt: daysAgo(0) },
  // 기업 회원 — 계약 유형마다 한 명씩(기업 관리자와 무엇이 다른지: 사업자등록증 보기 · 운전 일정 · 결제 수단 · 정산 계좌 수정). 한길 최한길 · 한일튜브 김한일은 위에
  { id: 12, email: 'jung@mipotech.co.kr', name: '정하윤', phone: '010-9000-0012', status: 'ACTIVE', companyId: 9, companyName: demoCompany(9).name, roles: ['COMPANY'], isActive: true, department: '설비팀', position: '사원', accountType: 'COMPANY_MEMBER', lastLoginAt: daysAgo(3), createdAt: daysAgo(40), updatedAt: daysAgo(3) },
  { id: 13, email: 'yoon@yeocheontech.co.kr', name: '윤서아', phone: '010-8000-0013', status: 'ACTIVE', companyId: JOINED_ONLY_COMPANY.id, companyName: JOINED_ONLY_COMPANY.name, roles: ['COMPANY'], isActive: true, department: '관리부', position: '사원', accountType: 'COMPANY_MEMBER', lastLoginAt: daysAgo(2), createdAt: daysAgo(2), updatedAt: daysAgo(2) },
  // 설비만 있는 기업의 기업 관리자 — 연료전지 · ORC · EV 충전설비
  ...FACILITY_COMPANIES.map(
    (f, i): MockUser => ({
      id: 14 + i,
      email: f.email,
      name: f.manager,
      phone: `010-${f.id}00-00${14 + i}`,
      status: 'ACTIVE',
      companyId: f.id,
      companyName: f.name,
      roles: ['COMPANY'],
      isActive: true,
      department: '설비팀',
      position: '과장',
      accountType: 'COMPANY_ADMIN',
      lastLoginAt: daysAgo(1 + i),
      createdAt: daysAgo(150 - i * 10),
      updatedAt: daysAgo(3 + i),
    }),
  ),
];
