/**
 * 입력 검사 규칙 — 같은 칸은 어느 화면이든 같은 규칙 · 같은 문구. **규칙과 문구는 이 파일 한 곳에서 관리한다.**
 * 글자 수 제한은 lib/field-limits.ts(LIMIT), 여기는 형식 · 필수 여부와 그때 보여 주는 문구.
 *
 * | 칸 | 규칙 | 쓰는 화면 |
 * |---|---|---|
 * | 이메일 | 필수, 이메일 형식 | 로그인, 회원가입 |
 * | 비밀번호(로그인) | 필수 | 로그인 |
 * | 비밀번호(새로 정할 때) | 8자 이상 | 회원가입 |
 * | 연락처 | 필수, 숫자 · 하이픈만, 숫자 9 ~ 11자리 | 회원가입, 아이디 · 비밀번호 찾기 |
 * | 이름 | 필수 | 아이디 찾기 |
 * | 인증번호 | 숫자 6자리, 3분 안에 | 아이디 · 비밀번호 찾기 |
 *
 * 로그인이 막히는 경우와 문구는 LOGIN_MESSAGE — 검사는 stores/useAuthStore checkLogin.
 */
import { z } from 'zod';

export const MESSAGE = {
  emailRequired: '이메일을 입력해주세요.',
  emailFormat: '올바른 이메일 형식이 아닙니다.',
  passwordRequired: '비밀번호를 입력해주세요.',
  passwordMin: '비밀번호는 8자 이상이어야 합니다.',
  phoneRequired: '연락처를 입력해주세요.',
  phoneFormat: '올바른 연락처 형식이 아닙니다.',
  nameRequired: '이름을 입력해주세요.',
  passwordConfirm: '비밀번호가 일치하지 않습니다.',
} as const;

/** 아이디 · 비밀번호 찾기 — 휴대폰 인증 문구(화면: app/(auth)/find-account) */
export const FIND_MESSAGE = {
  noMember: '입력한 정보와 일치하는 회원이 없습니다.',
  /** 인증 창이 닫힌 뒤 토스트 — 테스트 연동이라 인증을 끝냈는지 보지 않고 넘어간다는 것을 알린다(2026-12-02 사용자). 실제 연동으로 바꾸면 지운다 */
  verifyTest: '테스트 연동이라 실제 인증 없이 진행합니다.',
  verifyRequired: '본인인증을 진행해주세요.',
  notConnected: '본인인증 서비스가 연결되지 않았습니다.',
  passwordChanged: '비밀번호를 바꿨습니다. 새 비밀번호로 로그인해주세요.',
} as const;
/** 로그인이 막히는 경우 — 없는 계정과 틀린 비밀번호는 같은 문구(어느 쪽이 틀렸는지 알려 주지 않는다) */
export const LOGIN_MESSAGE = {
  wrong: '이메일 또는 비밀번호가 올바르지 않습니다.',
  pending: '가입 승인 대기 중인 계정입니다.',
  suspended: '정지된 계정입니다.',
} as const;

export const PASSWORD_MIN = 8;

/** 이메일 — 필수, 형식 */
export const emailRule = z.string().trim().min(1, MESSAGE.emailRequired).email(MESSAGE.emailFormat);
/** 로그인 비밀번호 — 필수(길이는 보지 않는다, 틀리면 로그인에서 막힌다) */
export const loginPasswordRule = z.string().min(1, MESSAGE.passwordRequired);
/** 새 비밀번호 — 8자 이상 */
export const newPasswordRule = z.string().min(PASSWORD_MIN, MESSAGE.passwordMin);
/**
 * 연락처 입력 — 숫자만 받고 하이픈을 자동으로 넣는다(2026-12-02 사용자). 연락처 칸은 어느 화면이든 onChange 에서 이 함수를 거친다.
 * 02 로 시작하면 02-000-0000 / 02-0000-0000, 그 밖은 010-000-0000 / 010-0000-0000. 숫자는 11자리까지
 */
export function formatPhone(raw: string): string {
  const d = raw.replace(/\D/g, '');
  const seoul = d.startsWith('02');
  const n = d.slice(0, seoul ? 10 : 11);
  const head = seoul ? 2 : 3;
  if (n.length <= head) return n;
  const rest = n.slice(head);
  if (rest.length <= 4) return `${n.slice(0, head)}-${rest}`;
  const mid = rest.length > 7 ? 4 : 3;
  return `${n.slice(0, head)}-${rest.slice(0, mid)}-${rest.slice(mid)}`;
}
/** 연락처 — 필수, 숫자 · 하이픈, 숫자 9 ~ 11자리(인증은 없고 형식만) */
export const phoneRule = z
  .string()
  .trim()
  .min(1, MESSAGE.phoneRequired)
  .refine((v) => /^[0-9-]+$/.test(v) && /^\d{9,11}$/.test(v.replace(/-/g, '')), MESSAGE.phoneFormat);
