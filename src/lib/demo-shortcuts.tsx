'use client';

/**
 * 시연용 단축키 — 화면에는 아무 표시도 없고 키로만 쓴다. **단축키는 이 파일 한 곳에서 관리한다**(화면마다 keydown 을 따로 달지 않는다).
 *
 * | 키 | 어디서 | 하는 일 |
 * |---|---|---|
 * | Alt + 1 | 로그인 | 테스트 계정 구역 보이기 / 숨기기 |
 * | Alt + 1 | 회원가입 | 지금 단계 칸에 샘플 값 채우기 |
 * | Alt + 1 | 아이디 · 비밀번호 찾기 | 지금 탭의 칸에 샘플 회원(한일튜브 기업 회원) 값 채우기 |
 * | Alt + 0 | 모든 화면 | 화면에서 넣은 데이터를 전부 지우고 처음 상태로(새로 고침) |
 */
import { useEffect, useRef } from 'react';
import { resetDemoData } from '@/lib/ssr-storage';
import { useToastStore } from '@/stores/useToastStore';

export const DEMO_SHORTCUTS = {
  /** 화면마다 뜻이 다르다 — 로그인: 테스트 계정, 회원가입: 샘플 채우기 */
  pageAction: { digit: 1, label: 'Alt + 1' },
  /** 처음 상태로 */
  reset: { digit: 0, label: 'Alt + 0' },
} as const;

/** Alt + 숫자 — 위쪽 숫자 줄 · 숫자 패드 둘 다. Ctrl · Cmd 가 같이 눌리면 무시 */
export function useAltDigit(digit: number, handler: () => void) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.code === `Digit${digit}` || e.code === `Numpad${digit}`)) {
        e.preventDefault();
        ref.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [digit]);
}

const RESET_FLAG = 'demo-reset-done';

/** Alt + 0 — 모든 화면에서. 최상위에 한 번만 둔다(providers/QueryProvider) */
export function DemoShortcuts() {
  const toast = useToastStore((s) => s.add);
  useAltDigit(DEMO_SHORTCUTS.reset.digit, () => {
    resetDemoData();
    try {
      window.sessionStorage.setItem(RESET_FLAG, '1');
    } catch {
      /* 표시 못 해도 초기화는 된다 */
    }
    window.location.reload();
  });
  // 초기화하고 다시 뜬 화면에서 한 번 알린다
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(RESET_FLAG) !== '1') return;
      window.sessionStorage.removeItem(RESET_FLAG);
      toast('success', '처음 상태로 되돌렸습니다');
    } catch {
      /* 무시 */
    }
  }, [toast]);
  return null;
}
