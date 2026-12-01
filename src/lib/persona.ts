import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { User } from '@/types';
import { ssrSafeStorage } from '@/lib/ssr-storage';

/** 화면을 가르는 계정 종류 — 관리자 / 기업(자가소비 = consumer · PPA 보유 = generator). 컨설턴트 · SPC · 현장 운영자 · 용역사는 없다(옛 화면과 함께 지움, 2026-12-01) */
export type Persona = 'generator' | 'consumer' | 'admin';

export const PERSONA_LABELS: Record<Persona, string> = {
  generator: '발전사업자',
  consumer: '전기사용자',
  admin: '관리자',
};

const ROLE_TO_PERSONA: Record<string, Persona> = {
  SYSTEM_ADMIN: 'admin',
  COMPANY_ADMIN: 'admin',
  POWER_OPERATOR: 'generator',
  CONSUMER_MANAGER: 'consumer',
  COMPANY: 'consumer', // '기업' 역할 — 화면을 계약 유형으로 가르기 전까지는 전기사용자 화면이 기본(로그인 데모 계정은 위 두 코드를 그대로 쓴다)
};

interface PersonaOverrideState {
  override: Persona | null;
  setOverride: (p: Persona | null) => void;
}

export const usePersonaOverride = create<PersonaOverrideState>()(
  persist(
    (set) => ({
      override: null,
      setOverride: (override) => set({ override }),
    }),
    { name: 'energy-persona-override', storage: createJSONStorage(() => ssrSafeStorage) },
  ),
);

export function getPersona(user: User | null): Persona {
  const override = usePersonaOverride.getState().override;
  if (override) return override;
  if (!user) return 'generator'; // safe fallback — layout guards redirect to login when user is null
  for (const role of user.roles ?? []) {
    const p = ROLE_TO_PERSONA[role.toUpperCase()];
    if (p) return p;
  }
  // Derive from user roles array when no mapping found — fall back to generator
  // to prevent layout breakage. Auth guards handle actual null-user redirects.
  return 'generator';
}

export const PERSONA_HOME: Record<Persona, string> = {
  generator: '/dashboard',
  consumer: '/dashboard', // 통합관제 대시보드 — 발전사업자와 동일 화면
  admin: '/dashboard', // 통합관제 대시보드 — 발전사업자와 동일 화면
};
