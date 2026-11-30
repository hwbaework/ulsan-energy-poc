import type { AccountKind } from '@/lib/account-icon';
import { JOINED_ONLY_COMPANY } from './companies';

/**
 * 테스트 계정 — 로그인 화면에서 Alt + 1 을 누르면 보이는 계정 일곱 개(2026-11-30 사용자가 정리).
 * 무엇을 보려는 계정인지가 먼저 보이게 — 버튼의 큰 글자는 '무엇'(자가소비 · PPA …), 작은 글자는 기업명.
 * 계정의 사람 · 기업 정보는 stores/useAuthStore(POC_USERS · POC_EXTRA_ACCOUNTS)에 있고 이메일로 짝을 짓는다.
 *
 * | 번호 | 무엇 | 기업 | 계정 유형 |
 * |---|---|---|---|
 * | 1 | 자가소비 계약만 | 한길 | 기업 관리자 |
 * | 2 | PPA 계약만 | 미포테크 | 기업 관리자 |
 * | 3 | 자가소비 + PPA | 한일튜브 | 기업 관리자 |
 * | 4 | 계약 없음(가입만) | 여천테크 | 기업 관리자 |
 * | 5 | 운영용 관리자 | 울산 에너지 플랫폼 | 관리자 |
 * | 6 | 화면설계서용 관리자 — 모든 경우 · 알림까지 | 울산 에너지 플랫폼 | 관리자 |
 * | 7 | 기업 회원 — 기업 관리자와 무엇이 다른지 | 한일튜브 | 기업 회원 |
 */
export type TestAccountGroup = '기업 관리자' | '기업 회원' | '관리자';

export interface TestAccount {
  no: number;
  /** 무엇을 보려는 계정인지 — 버튼의 큰 글자 */
  what: string;
  /** 기업명 — 버튼의 작은 글자 */
  company: string;
  group: TestAccountGroup;
  kind: AccountKind;
  email: string;
  /** 버튼 색 — 자가소비 초록 · PPA 노랑 · 계약 없음 보라 · 관리자 파랑 */
  tone: 'emerald' | 'amber' | 'violet' | 'sky';
}

export const TEST_ACCOUNTS: TestAccount[] = [
  { no: 1, what: '자가소비', company: '한길', group: '기업 관리자', kind: 'companyAdmin', email: 'consumer@test.com', tone: 'emerald' },
  { no: 2, what: 'PPA', company: '미포테크', group: '기업 관리자', kind: 'companyAdmin', email: 'ppa@test.com', tone: 'amber' },
  { no: 3, what: '자가소비 + PPA', company: '한일튜브', group: '기업 관리자', kind: 'companyAdmin', email: 'operator@test.com', tone: 'amber' },
  { no: 4, what: '계약 없음', company: JOINED_ONLY_COMPANY.name, group: '기업 관리자', kind: 'companyAdmin', email: JOINED_ONLY_COMPANY.email, tone: 'violet' },
  { no: 5, what: '운영용', company: '관리자', group: '관리자', kind: 'admin', email: 'admin@test.com', tone: 'sky' },
  { no: 6, what: '화면설계서용', company: '관리자', group: '관리자', kind: 'admin', email: 'admin-doc@test.com', tone: 'sky' },
  { no: 7, what: '기업 회원', company: '한일튜브', group: '기업 회원', kind: 'companyMember', email: 'kim@hanil.co.kr', tone: 'amber' },
];

/** 화면설계서용 관리자 계정인지 — 데이터를 나눌 때 이 값으로 가른다 */
export const DOC_ADMIN_EMAIL = 'admin-doc@test.com';
