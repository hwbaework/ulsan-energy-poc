import type { AccountKind } from '@/lib/account-icon';
import { FACILITY_COMPANIES, JOINED_ONLY_COMPANY, PENDING_SIGNUP_COMPANY } from './companies';

/**
 * 테스트 계정 — 로그인 화면에서 Alt + 1 을 누르면 보이는 계정. **계정의 모든 경우를 하나씩**(2026-11-30 사용자: 최대한 모든 경우의 수를 화면에).
 * 한 줄에 계정 하나 — 왼쪽 굵은 글자는 '무엇을 보는 계정인지', 오른쪽은 기업명(관리자는 보는 데이터). 묶음 제목은 계정 유형.
 * 사람 · 기업 정보는 data/members(회원 목록) · stores/useAuthStore 에 있고 이메일로 짝을 짓는다.
 *
 * | 묶음 | 경우 |
 * |---|---|
 * | 기업 관리자 | 자가소비(한길) · PPA(미포테크) · 자가소비 + PPA(한일튜브) · 계약 없음(여천테크) · 설비만 있는 기업 셋 — 연료전지(롯데SK에너루트) · ORC(울산미포ORC발전) · EV 충전설비(울산테크노파크) |
 * | 기업 회원 | 미포테크 · 한일튜브 · 여천테크에 한 명씩(한길의 기업 회원은 승인 대기라 아래 로그인 불가에) — 기업 관리자와 달리 사업자등록증을 못 보고 운전 일정 · 결제 수단 · 정산 계좌는 보기만 |
 * | 관리자 | 운영용(실제 데이터) · 화면설계서용(모든 경우 · 샘플 알림) |
 * | 로그인 불가 | 가입 승인 대기인 기업 관리자(부곡정밀, 기업도 승인 전) · 승인 대기인 기업 회원(여천테크 · 한길 — 한길은 한길 기업 관리자가 승인하면 들어간다, 2026-12-02) — 누르고 [로그인]하면 막는 알림이 뜬다 |
 */
export type TestAccountGroup = '기업 관리자' | '기업 회원' | '플랫폼 관리자' | '로그인 불가';

export interface TestAccount {
  no: number;
  /** 무엇을 보려는 계정인지 — 왼쪽 굵은 글자 */
  what: string;
  /** 오른쪽 글자 — 기업 계정은 기업명, 관리자는 그 계정이 보는 데이터 */
  company: string;
  group: TestAccountGroup;
  kind: AccountKind;
  email: string;
  /** 색 — 자가소비 초록 · PPA 노랑 · 계약 없음 보라 · 관리자 파랑 · 로그인 불가 빨강 */
  tone: 'emerald' | 'amber' | 'violet' | 'sky' | 'rose';
}

export const TEST_ACCOUNTS: TestAccount[] = [
  { no: 1, what: '자가소비', company: '한길', group: '기업 관리자', kind: 'companyAdmin', email: 'consumer@test.com', tone: 'emerald' },
  { no: 2, what: 'PPA', company: '미포테크', group: '기업 관리자', kind: 'companyAdmin', email: 'ppa@test.com', tone: 'amber' },
  { no: 3, what: '자가소비 + PPA', company: '한일튜브', group: '기업 관리자', kind: 'companyAdmin', email: 'operator@test.com', tone: 'amber' },
  { no: 4, what: '계약 없음', company: JOINED_ONLY_COMPANY.name, group: '기업 관리자', kind: 'companyAdmin', email: JOINED_ONLY_COMPANY.email, tone: 'violet' },
  // 설비만 있는 기업 — 계약 없이 통합관제 설비(연료전지 · ORC · EV 충전설비)를 가진 기업
  ...FACILITY_COMPANIES.map((f, i): TestAccount => ({ no: 13 + i, what: f.what, company: f.name, group: '기업 관리자', kind: 'companyAdmin', email: f.email, tone: 'sky' })),
  { no: 6, what: 'PPA', company: '미포테크', group: '기업 회원', kind: 'companyMember', email: 'jung@mipotech.co.kr', tone: 'amber' },
  { no: 7, what: '자가소비 + PPA', company: '한일튜브', group: '기업 회원', kind: 'companyMember', email: 'kim@hanil.co.kr', tone: 'amber' },
  { no: 8, what: '계약 없음', company: JOINED_ONLY_COMPANY.name, group: '기업 회원', kind: 'companyMember', email: 'yoon@yeocheontech.co.kr', tone: 'violet' },
  { no: 9, what: '운영용', company: '실제 데이터', group: '플랫폼 관리자', kind: 'admin', email: 'admin@test.com', tone: 'sky' },
  { no: 10, what: '화면설계서용', company: '모든 경우 · 샘플 알림', group: '플랫폼 관리자', kind: 'admin', email: 'admin-doc@test.com', tone: 'sky' },
  { no: 11, what: '승인 대기 · 기업 관리자', company: PENDING_SIGNUP_COMPANY.name, group: '로그인 불가', kind: 'companyAdmin', email: PENDING_SIGNUP_COMPANY.email, tone: 'rose' },
  { no: 12, what: '승인 대기 · 기업 회원', company: JOINED_ONLY_COMPANY.name, group: '로그인 불가', kind: 'companyMember', email: JOINED_ONLY_COMPANY.pendingMember.email, tone: 'rose' },
  // 한길 기업 관리자(1번)로 들어가 설정 › 회원 관리에서 가입 검토 · 승인하면 이 계정으로 로그인된다
  { no: 5, what: '승인 대기 · 기업 회원', company: '한길', group: '로그인 불가', kind: 'companyMember', email: 'choi@hangil.co.kr', tone: 'rose' },
];

/** 화면설계서용 관리자 계정인지 — 데이터를 나눌 때 이 값으로 가른다 */
export const DOC_ADMIN_EMAIL = 'admin-doc@test.com';
