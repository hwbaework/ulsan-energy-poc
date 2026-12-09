import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { User } from '@/types';
import type { Persona } from '@/lib/persona';
import { localSafeStorage } from '@/lib/ssr-storage';
import { DEMO_COMPANIES, JOINED_ONLY_COMPANY, demoCompany } from '@/data/companies';
import { COMPANIES, USERS } from '@/mocks/poc/adminFixtures';
import { INITIAL_PASSWORD } from '@/data/members';
import { LOGIN_MESSAGE } from '@/lib/validation';
import { DOC_ADMIN_EMAIL } from '@/data/test-accounts';

/**
 * POC 인증 스토어 — 서버·쿠키 없이 역할 선택만으로 로그인 처리.
 * 선택된 역할의 목업 사용자(User)를 localStorage 에 보관한다.
 */
export type PocRole = Extract<Persona, 'admin' | 'consumer' | 'generator'>;

export const POC_USERS: Record<PocRole, User> = {
  admin: {
    id: 1,
    email: 'admin@test.com',
    name: '김관리',
    phone: '010-1000-0001',
    department: '운영팀',
    status: 'ACTIVE',
    companyId: 1,
    companyName: '울산 에너지 플랫폼',
    companyAddress: '울산 남구 산업로 100',
    roles: ['SYSTEM_ADMIN'],
    createdAt: '2026-01-01T00:00:00',
    updatedAt: '2026-01-01T00:00:00',
  } as User,
  consumer: {
    id: 2,
    email: 'consumer@test.com',
    name: '이수용',
    phone: '010-3000-0003',
    department: '시설관리팀',
    status: 'ACTIVE',
    companyId: 2,
    companyName: demoCompany(2).name,
    companyAddress: demoCompany(2).address,
    roles: ['CONSUMER_MANAGER'],
    createdAt: '2026-01-01T00:00:00',
    updatedAt: '2026-01-01T00:00:00',
  } as User,
  generator: {
    id: 3,
    email: 'operator@test.com',
    name: '박발전',
    phone: '010-2000-0002',
    department: '발전운영팀',
    status: 'ACTIVE',
    companyId: 4,
    companyName: demoCompany(4).name, // 박발전 = 한일튜브 (전력거래 · 데이터 마켓 시드의 한일튜브 id 4)
    companyAddress: demoCompany(4).address,
    roles: ['POWER_OPERATOR'],
    createdAt: '2026-01-01T00:00:00',
    updatedAt: '2026-01-01T00:00:00',
  } as User,
};

/**
 * 계정 유형이 다른 데모 계정 — 기업 회원(관리자는 하나라 따로 없음). 회원 목록(adminFixtures USERS)의 같은 이메일과 짝(2026-11-24)
 * 기업 회원 — 한길 최한길, 한일튜브 김한일
 * 계약 없는 기업(data/companies JOINED_ONLY_COMPANY) — 가입만 하고 계약이 없는 기업의 기업 관리자. 새로 가입한 기업이 보는 화면 확인용
 */
export const POC_EXTRA_ACCOUNTS: { role: PocRole; user: User }[] = [
  // 화면설계서용 관리자 — 모든 경우 · 알림까지 있는 데이터를 보는 관리자(2026-11-30 사용자). 사람은 운영용 관리자와 같다
  { role: 'admin', user: { ...POC_USERS.admin, email: DOC_ADMIN_EMAIL } as User },
  {
    role: 'consumer',
    user: { ...POC_USERS.consumer, id: 8, email: 'choi@hangil.co.kr', name: '최한길', phone: '010-3000-0008' } as User,
  },
  {
    role: 'generator',
    user: { ...POC_USERS.generator, id: 4, email: 'kim@hanil.co.kr', name: '김한일', phone: '010-4000-0004', department: '설비팀' } as User,
  },
  {
    role: 'consumer',
    user: {
      ...POC_USERS.consumer,
      id: 9,
      email: JOINED_ONLY_COMPANY.email,
      name: JOINED_ONLY_COMPANY.manager,
      phone: '010-8000-0009',
      department: '관리부',
      companyId: JOINED_ONLY_COMPANY.id,
      companyName: JOINED_ONLY_COMPANY.name,
      companyAddress: JOINED_ONLY_COMPANY.address,
    } as User,
  },
  // 미포테크 — PPA 계약만 있는 기업의 기업 관리자(오세진). 계약이 하나(PPA)뿐인 기업이 보는 화면 확인용(2026-11-24 사용자)
  {
    role: 'generator',
    user: {
      ...POC_USERS.generator,
      id: 10,
      email: 'ppa@test.com',
      name: '오세진',
      phone: '010-9000-0010',
      department: '설비팀',
      companyId: 9,
      companyName: demoCompany(9).name,
      companyAddress: demoCompany(9).address,
    } as User,
  },
];

/** 회원 목록(관리 › 회원 관리)의 그 이메일 — 가입 · 승인 · 정지가 반영된 지금 값 */
const memberOf = (email: string) => USERS.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
/** 그 기업에 PPA 계약 설비가 있는지 — 화면 구분(PPA 가 있으면 청구서 · 운전 일정 쪽 화면) */
const hasPpaUnit = (companyId: number) => DEMO_COMPANIES.some((c) => c.id === companyId && c.units.some((u) => u.kind === 'ONSITE'));

/** 테스트 계정 · 역할 기본 계정의 이메일인지(회원 목록에 없어도 들어가는 계정 — 화면설계서용 관리자 등) */
const isBuiltInEmail = (e: string) =>
  POC_EXTRA_ACCOUNTS.some((a) => a.user.email === e) || (Object.keys(POC_USERS) as PocRole[]).some((r) => POC_USERS[r].email === e);

/**
 * 로그인 검사 — 들어갈 수 있으면 null, 아니면 보여 줄 문구(lib/validation LOGIN_MESSAGE).
 *  1. 없는 계정 · 틀린 비밀번호 → 같은 문구(어느 쪽이 틀렸는지 알려 주지 않는다)
 *  2. 가입 승인 대기(회원 또는 소속 기업)
 *  3. 정지(회원 또는 소속 기업)
 * 비밀번호 — 가입한 사람은 가입 때 정한 값, 그 밖(시드 회원 · 관리자가 등록한 회원 · 테스트 계정)은 초기 비밀번호
 */
export function checkLogin(email: string, password: string): string | null {
  const e = email.trim().toLowerCase();
  const m = memberOf(e);
  if (!m && !isBuiltInEmail(e)) return LOGIN_MESSAGE.wrong;
  if (password !== (m?.password || INITIAL_PASSWORD)) return LOGIN_MESSAGE.wrong;
  if (!m) return null;
  const company = COMPANIES.find((c) => c.id === m.companyId);
  if (m.status === 'PENDING' || company?.status === 'PENDING') return LOGIN_MESSAGE.pending;
  if (m.status !== 'ACTIVE' || (company && company.status !== 'ACTIVE')) return LOGIN_MESSAGE.suspended;
  return null;
}

/**
 * 이미 로그인해 있는 계정이 지금도 들어올 수 있는지 — 가입 승인 대기 · 정지(회원 또는 소속 기업)면 false.
 * 로그인 상태는 브라우저에 남아서, 로그인한 뒤에 상태가 바뀐 계정(승인 대기로 돌아간 시드 회원 등)이 그대로 들어와 있을 수 있다 — 화면에 들어올 때마다 다시 본다
 */
export function canStayLoggedIn(email: string): boolean {
  const m = memberOf(email);
  if (!m) return true;
  const company = COMPANIES.find((c) => c.id === m.companyId);
  return m.status === 'ACTIVE' && (!company || company.status === 'ACTIVE');
}

/** 회원 목록의 사람으로 로그인 계정을 만든다 — 테스트 계정에 없는 회원(새로 가입해 승인된 사람 포함)도 자기 기업으로 들어가게 */
function accountOfMember(email: string): { role: PocRole; user: User } | undefined {
  const m = memberOf(email);
  if (!m) return undefined;
  const role: PocRole = m.accountType === 'ADMIN' ? 'admin' : hasPpaUnit(m.companyId) ? 'generator' : 'consumer';
  const company = COMPANIES.find((c) => c.id === m.companyId);
  return {
    role,
    user: {
      ...POC_USERS[role],
      id: m.id,
      email: m.email,
      name: m.name,
      phone: m.phone,
      department: m.department,
      companyId: m.companyId,
      companyName: m.companyName,
      companyAddress: company?.address ?? '',
    } as User,
  };
}

/** 이메일로 로그인 계정 — ① 테스트 계정 ② 역할 기본 계정의 이메일 ③ 회원 목록의 사람 ④ 모르는 이메일은 역할 기본 계정 */
export function accountFromEmail(email: string): { role: PocRole; user: User } {
  const e = email.trim().toLowerCase();
  const extra = POC_EXTRA_ACCOUNTS.find((a) => a.user.email === e);
  if (extra) return extra;
  const base = (Object.keys(POC_USERS) as PocRole[]).find((r) => POC_USERS[r].email === e);
  if (base) return { role: base, user: POC_USERS[base] };
  const member = accountOfMember(e);
  if (member) return member;
  const role = roleFromEmail(e);
  return { role, user: POC_USERS[role] };
}

/** 로그인 폼에 입력한 이메일을 역할로 해석 (모르는 이메일은 전기사용자) */
export function roleFromEmail(email: string): PocRole {
  const e = email.trim().toLowerCase();
  const extra = POC_EXTRA_ACCOUNTS.find((a) => a.user.email === e);
  if (extra) return extra.role;
  const base = (Object.keys(POC_USERS) as PocRole[]).find((r) => POC_USERS[r].email === e);
  if (base) return base;
  const member = accountOfMember(e);
  if (member) return member.role;
  if (e.startsWith('admin')) return 'admin';
  if (e.startsWith('operator') || e.startsWith('generator')) return 'generator';
  return 'consumer';
}

interface AuthState {
  user: User | null;
  role: PocRole | null;
  isAuthenticated: boolean;
  hydrated: boolean;
  loginAs: (role: PocRole, email?: string) => void;
  setUser: (user: User) => void;
  markAuthenticated: () => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      role: null,
      isAuthenticated: false,
      hydrated: false,
      loginAs: (role, email) => set({ role, user: email ? accountFromEmail(email).user : POC_USERS[role], isAuthenticated: true }),
      setUser: (user) => set({ user }),
      markAuthenticated: () => set({ isAuthenticated: true }),
      logout: () => set({ user: null, role: null, isAuthenticated: false }),
    }),
    {
      name: 'ulsan-poc-auth',
      storage: createJSONStorage(() => localSafeStorage), // 로그인 상태만 로컬 — 브라우저를 닫았다 열어도 남는다(데이터는 세션)
      partialize: (s) => ({ user: s.user, role: s.role, isAuthenticated: s.isAuthenticated }),
      // 데모 계정의 기업명·기업 주소는 코드 값으로 맞춘다 — 저장본이 예전 값(울산 전기사용자(주) 등)이어도 다시 로그인 없이 바뀐다
      merge: (persisted, current) => {
        const p = persisted as Partial<AuthState> | undefined;
        if (!p) return current;
        // 그 이메일의 지금 계정 — 테스트 계정 · 역할 기본 계정 · 회원 목록 순. 어디에도 없으면 저장본 그대로 둔다.
        // 전에는 테스트 계정 표에 없으면 역할 기본 계정(전기사용자 = 한길)의 기업으로 덮어써서, 회원 목록으로 들어온 계정(새로 가입해 승인된 회원 · 설비만 있는 기업)이 새로 고침하면 한길로 바뀌었다(2026-12-01)
        const email = p.user?.email?.toLowerCase() ?? '';
        const fresh =
          POC_EXTRA_ACCOUNTS.find((a) => a.user.email === email)?.user ??
          (Object.values(POC_USERS) as User[]).find((u) => u.email === email) ??
          accountOfMember(email)?.user;
        const user = p.user && fresh ? { ...p.user, companyId: fresh.companyId, companyName: fresh.companyName, companyAddress: fresh.companyAddress } : (p.user ?? null);
        return { ...current, ...p, user };
      },
    },
  ),
);

// localStorage 복원이 끝나면 hydrated 플래그를 올린다 (레이아웃 가드가 이 값을 기다림).
useAuthStore.persist.onFinishHydration(() => useAuthStore.setState({ hydrated: true }));
if (typeof window !== 'undefined' && useAuthStore.persist.hasHydrated()) {
  useAuthStore.setState({ hydrated: true });
}
