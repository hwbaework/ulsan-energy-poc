/**
 * 입력 검사 규칙 — 같은 칸은 어느 화면이든 같은 규칙 · 같은 문구. **규칙과 문구는 이 파일 한 곳에서 관리한다.**
 * 글자 수 제한은 lib/field-limits.ts(LIMIT), 여기는 형식 · 필수 여부와 그때 보여 주는 문구.
 *
 * | 칸 | 규칙 | 쓰는 화면 |
 * |---|---|---|
 * | 이메일 | 필수, 이메일 형식 | 로그인, 회원가입 |
 * | 비밀번호(로그인) | 필수 | 로그인 |
 * | 비밀번호(새로 정할 때) | 8자 이상 | 회원가입 |
 * | 연락처 | 필수, 숫자 · 하이픈만, 숫자 9 ~ 11자리 | 회원가입 |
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
/** 연락처 — 필수, 숫자 · 하이픈, 숫자 9 ~ 11자리(인증은 없고 형식만) */
export const phoneRule = z
  .string()
  .trim()
  .min(1, MESSAGE.phoneRequired)
  .refine((v) => /^[0-9-]+$/.test(v) && /^\d{9,11}$/.test(v.replace(/-/g, '')), MESSAGE.phoneFormat);
