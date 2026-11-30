import type { StateStorage } from 'zustand/middleware';
import { modeKey } from '@/lib/demo-mode';

/**
 * 브라우저 저장 — 화면에서 넣은 데이터(가입 · 계약 · 설정 · 올린 문서 등)는 **세션**에 둔다(2026-11-30 사용자).
 *  · 새로 고침 · 로그아웃 · 다른 계정으로 다시 로그인해도 남는다 — 관리자로 계약을 만들고 기업 계정으로 바꿔 확인하는 시연이 된다.
 *  · 탭이나 브라우저를 닫으면 없어진다. Alt + 0 을 누르면 바로 처음 상태로(lib/demo-shortcuts).
 *  · 탭마다 따로다 — 한 탭에서 넣은 것이 다른 탭에는 안 보인다.
 * 로그인 상태만 로컬에 둔다(브라우저를 닫았다 열어도 다시 로그인하지 않게) — localSafeStorage.
 */
const safe = (pick: () => Storage, key: (name: string) => string = (n) => n): StateStorage => ({
  getItem: (name) => (typeof window !== 'undefined' ? pick().getItem(key(name)) : null),
  // 저장 공간(약 5MB)을 넘으면 브라우저가 예외를 던진다 — 업로드한 PDF(최대 3MB)를 담으면 넘을 수 있다.
  // 예외가 화면까지 올라가 문서 관리가 깨지던 문제(2026-11-25) — 저장만 건너뛰고 이번 화면에서는 그대로 쓴다
  setItem: (name, value) => {
    if (typeof window === 'undefined') return;
    try {
      pick().setItem(key(name), value);
    } catch (e) {
      console.warn(`[storage] ${name} 저장 건너뜀 — 브라우저 저장 공간 초과`, e);
    }
  },
  removeItem: (name) => {
    if (typeof window !== 'undefined') pick().removeItem(key(name));
  },
});

/** 데이터 — 세션(탭을 닫으면 없어진다). 스토어 대부분이 이것을 쓴다. 데이터 모드마다 따로 저장(lib/demo-mode) */
export const ssrSafeStorage: StateStorage = safe(() => window.sessionStorage, modeKey);
/** 로그인 상태 — 로컬(브라우저를 닫아도 남는다) */
export const localSafeStorage: StateStorage = safe(() => window.localStorage);

/** 목업(mocks/poc)이 직접 쓰는 저장 — 스토어와 같은 세션 */
export const demoStorage = {
  get: (key: string): string | null => {
    if (typeof window === 'undefined') return null;
    try {
      return window.sessionStorage.getItem(modeKey(key));
    } catch {
      return null;
    }
  },
  /** 저장 못 하면 예외를 그대로 던진다 — 부르는 쪽이 파일을 빼고 다시 저장하는 등 처리 */
  set: (key: string, value: string) => {
    if (typeof window !== 'undefined') window.sessionStorage.setItem(modeKey(key), value);
  },
};

/** 로컬에 남겨 두는 키 — 로그인 상태, 온보딩 · 자산 등록 안내를 봤는지 */
const KEEP_LOCAL = (key: string) => key === 'ulsan-poc-auth' || key.startsWith('onboarding') || key.startsWith('asset');

/** 예전에 로컬에 저장하던 데이터 — 세션으로 옮긴 뒤에는 쓰지 않으니 지운다(용량만 차지하고 옛 값이 섞일 수 있다) */
function clearLegacyLocal() {
  try {
    const keys = Array.from({ length: window.localStorage.length }, (_, i) => window.localStorage.key(i)).filter((k): k is string => !!k);
    for (const k of keys) {
      if (KEEP_LOCAL(k)) continue;
      if (k.startsWith('ulsan-') || k.startsWith('carbon-') || k === 'energy-tabs' || k === 'contract-requests' || k === 'lease-equipments') window.localStorage.removeItem(k);
    }
  } catch {
    /* 무시 */
  }
}
if (typeof window !== 'undefined') clearLegacyLocal();

/** 처음 상태로 — 화면에서 넣은 데이터를 전부 지운다. 로그인 상태는 그대로. 부른 뒤 새로 고침해야 시드가 다시 올라온다 */
export function resetDemoData() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.clear();
  } catch {
    /* 무시 */
  }
  clearLegacyLocal();
}
