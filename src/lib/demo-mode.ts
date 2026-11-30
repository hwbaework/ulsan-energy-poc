/**
 * 데이터 모드 — 어느 관리자로 들어갔느냐가 데이터를 정한다(2026-11-30 사용자).
 *
 * | 모드 | 들어가는 계정 | 보이는 것 |
 * |---|---|---|
 * | ops(운영용) | 관리자 › 운영용 | 실제로 있는 것만 — 가입한 기업(미포테크 · 계약 없는 여천테크 포함), 승인된 계약, 거기서 나오는 청구서 · 감축량 · 알림. 화면에서 새로 넣은 것은 여기에도 다 나온다 |
 * | doc(화면설계서용) | 관리자 › 화면설계서용 | 모든 경우 — 운영용에 있는 것 + 상태별 샘플 건(신청 · 미팅 · 전자서명 · 반려 · 변경 · 해지 · 가입 대기 · 기업 정보 변경), 종류별 샘플 알림 |
 *
 * · 기업 계정으로 바꿔 들어가도 모드는 그대로다 — 화면설계서용으로 한 번 들어간 뒤 한일튜브로 바꾸면 기업 쪽 모든 경우를 본다.
 * · 처음과 Alt + 0 뒤에는 운영용.
 * · 저장도 모드마다 따로(lib/ssr-storage 가 키 뒤에 모드를 붙인다) — 운영용에서 넣은 것이 화면설계서용에 섞이지 않는다.
 * · 모드가 바뀌면 화면을 통째로 다시 읽는다(시드 · 목업이 모듈이 올라올 때 모드를 보고 만들어지므로).
 * · 발전량 · 전기안전지수 같은 값은 두 모드가 같다 — 실제 API 가 붙기 전까지 계산값(lib/generation 등).
 */
import { DOC_ADMIN_EMAIL } from '@/data/test-accounts';

export type DemoMode = 'ops' | 'doc';
export const DEMO_MODE_LABEL: Record<DemoMode, string> = { ops: '운영용', doc: '화면설계서용' };

const KEY = 'demo-mode';

export function getDemoMode(): DemoMode {
  if (typeof window === 'undefined') return 'ops';
  try {
    return window.sessionStorage.getItem(KEY) === 'doc' ? 'doc' : 'ops';
  } catch {
    return 'ops';
  }
}
export const isDocMode = () => getDemoMode() === 'doc';

/** 로그인하는 계정이 정하는 모드 — 관리자 계정만 정한다. 기업 계정은 지금 모드 그대로(undefined) */
export function modeOfLogin(email: string): DemoMode | undefined {
  const e = email.trim().toLowerCase();
  if (e === DOC_ADMIN_EMAIL) return 'doc';
  if (e.startsWith('admin')) return 'ops';
  return undefined;
}

/** 모드를 바꾼다 — 바뀌었으면 true(부른 쪽이 화면을 통째로 다시 읽는다) */
export function setDemoMode(mode: DemoMode): boolean {
  if (typeof window === 'undefined') return false;
  const before = getDemoMode();
  try {
    window.sessionStorage.setItem(KEY, mode);
  } catch {
    return false;
  }
  return before !== mode;
}

/** 저장 키 — 모드마다 따로. 운영용은 이름 그대로, 화면설계서용은 뒤에 ::doc */
export const modeKey = (name: string) => (getDemoMode() === 'doc' ? `${name}::doc` : name);

/** 모드에 따라 값을 고른다 — 시드에서 `byMode(실제 것만, 모든 경우)` */
export const byMode = <T,>(ops: T, doc: T): T => (getDemoMode() === 'doc' ? doc : ops);
