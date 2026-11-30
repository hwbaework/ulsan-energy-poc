import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { User } from '@/types';
import type { Persona } from '@/lib/persona';
import { localSafeStorage } from '@/lib/ssr-storage';
import { JOINED_ONLY_COMPANY, demoCompany } from '@/data/companies';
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

/** 이메일이 데모 계정과 정확히 같으면 그 계정, 아니면 역할의 기본 계정 */
export function accountFromEmail(email: string): { role: PocRole; user: User } {
  const e = email.trim().toLowerCase();
  const extra = POC_EXTRA_ACCOUNTS.find((a) => a.user.email === e);
  if (extra) return extra;
  const role = roleFromEmail(e);
  return { role, user: POC_USERS[role] };
}

/** 로그인 폼에 입력한 이메일을 역할로 해석 (모르는 이메일은 전기사용자) */
export function roleFromEmail(email: string): PocRole {
  const e = email.trim().toLowerCase();
  const extra = POC_EXTRA_ACCOUNTS.find((a) => a.user.email === e);
  if (extra) return extra.role;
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
        const fresh = POC_EXTRA_ACCOUNTS.find((a) => a.user.email === p.user?.email)?.user ?? (p.role ? POC_USERS[p.role] : undefined);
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
