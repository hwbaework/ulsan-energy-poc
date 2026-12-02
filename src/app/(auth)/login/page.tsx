'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Input } from '@/components/ui/Input';
import { PasswordInput } from '@/components/ui/Input/PasswordInput';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { useAuthStore, checkLogin, roleFromEmail, type PocRole } from '@/stores/useAuthStore';
import { DEMO_SHORTCUTS, useAltDigit } from '@/lib/demo-shortcuts';
import { PERSONA_HOME } from '@/lib/persona';
import { cn } from '@/lib/utils';
import { ACCOUNT_ICON } from '@/lib/account-icon';
import { TEST_ACCOUNTS, type TestAccount } from '@/data/test-accounts';
import { INITIAL_PASSWORD } from '@/data/members';
import { emailRule, loginPasswordRule } from '@/lib/validation';
import { LIMIT } from '@/lib/field-limits';
import { DEMO_MODE_LABEL, getDemoMode, modeOfLogin, setDemoMode, type DemoMode } from '@/lib/demo-mode';

/** 입력 검사 — 규칙 · 문구는 lib/validation 한 곳 */
const loginSchema = z.object({
  email: emailRule,
  password: loginPasswordRule,
});

type LoginFormData = z.infer<typeof loginSchema>;

/**
 * 테스트 계정 버튼 — 누르면 그 계정의 이메일이 이메일 칸에 들어간다. 들어가는 것은 [로그인]을 눌러야(2026-11-16 사용자). 이메일 글자는 버튼에 보이지 않는다.
 * 계정 목록은 data/test-accounts 한 곳(2026-11-30 사용자: 딱 보면 뭐가 뭔지 알게) — 큰 글자 = 무엇을 보는 계정인지, 작은 글자 = 기업명, 묶음 = 계정 유형.
 * 아이콘은 들어간 뒤 오른쪽 위 내 계정에도 같은 것(lib/account-icon)
 */
const TONE: Record<TestAccount['tone'], string> = {
  emerald: 'hover:border-emerald-400/60 hover:bg-emerald-500/10 text-emerald-300',
  amber: 'hover:border-amber-400/60 hover:bg-amber-500/10 text-amber-300',
  sky: 'hover:border-sky-400/60 hover:bg-sky-500/10 text-sky-300',
  violet: 'hover:border-violet-400/60 hover:bg-violet-500/10 text-violet-300',
  rose: 'hover:border-rose-400/60 hover:bg-rose-500/10 text-rose-300',
};
/** 묶음 — 계정 유형마다. 한 줄에 계정 하나(글자가 잘리지 않게, 2026-11-30 사용자: 잘 보이게 나열) */
const ACCOUNT_ROWS: { title: string; accounts: TestAccount[] }[] = (
  ['기업 관리자', '기업 회원', '플랫폼 관리자', '로그인 불가'] as const
).map((title) => ({
  title,
  accounts: TEST_ACCOUNTS.filter((a) => a.group === title),
}));

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const loginAs = useAuthStore((s) => s.loginAs);
  const [remember, setRemember] = useState(true);
  // 테스트 계정 구역 — 들어올 때마다 숨김, Alt + 1 로 보이고 숨긴다(나중에 뺄 구역, 2026-11-24). 숨기면 화면에 아무 흔적도 남지 않는다.
  // 펼친 상태를 기억하지 않는다 — 처음 들어온 사람에게 관리자 · 기업 계정이 보이지 않게(2026-11-30 사용자)
  const [testOpen, setTestOpen] = useState(false);
  const toggleTest = () => setTestOpen((v) => !v);
  // 지금 데이터 모드 — 브라우저에서만 읽는다(서버에서 그릴 때는 운영용)
  const [mode, setMode] = useState<DemoMode>('ops');
  useEffect(() => setMode(getDemoMode()), []);
  useAltDigit(DEMO_SHORTCUTS.pageAction.digit, toggleTest);

  const {
    register,
    handleSubmit,
    setValue,
    setFocus,
    clearErrors,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  // 로그인이 막힌 이유 — 없는 계정 · 틀린 비밀번호 · 승인 대기 · 정지. 입력 칸 아래 [로그인] 위에 보여 준다(오른쪽 위 알림이 아니라 누른 자리에서 보이게, 2026-11-30 사용자)
  const [loginError, setLoginError] = useState('');

  function enter(role: PocRole, email?: string) {
    loginAs(role, email);
    const redirect = searchParams.get('redirect');
    const target = redirect || PERSONA_HOME[role];
    // 관리자 계정이 데이터 모드를 정한다(운영용 / 화면설계서용). 모드가 바뀌면 화면을 통째로 다시 읽어 그 모드의 데이터로 시작한다(lib/demo-mode)
    const mode = modeOfLogin(email ?? '');
    if (mode && setDemoMode(mode)) {
      window.location.replace(target);
      return;
    }
    router.replace(target);
  }

  function onSubmit(data: LoginFormData) {
    // 없는 계정 · 틀린 비밀번호 · 가입 승인 대기 · 정지 — 회원 목록의 지금 상태로 본다
    const block = checkLogin(data.email, data.password);
    if (block) {
      setLoginError(block);
      return;
    }
    setLoginError('');
    enter(roleFromEmail(data.email), data.email);
  }

  return (
    <div className="animate-[fadeIn_400ms_ease-out]">
      <div className="mb-10 text-center">
        <Image
          src="/images/logo.png"
          alt="ESG 에너지 플랫폼"
          width={160}
          height={40}
          className="mx-auto mb-3"
          priority
        />
        <h1 className="text-2xl font-bold text-white">ESG 에너지 플랫폼</h1>
      </div>

      {/* 로그인 카드와 테스트 계정 — 넓은 화면에서는 테스트 계정이 카드 오른쪽에 나란히(화면을 내리지 않아도 보이게, 2026-11-30 사용자), 좁으면 카드 아래.
          펼치면 둘을 한 줄로 놓고 가운데로 맞춘다(카드 28rem + 간격 1rem + 계정 36rem = 65rem). 계정 칸 안은 묶음을 두 줄로 */}
      <div className={cn(testOpen && 'xl:flex xl:w-[65rem] xl:-translate-x-[18.5rem] xl:items-start xl:gap-4')}>
        <div className="rounded-2xl bg-[#0d1520]/80 ring-1 ring-white/[0.08] backdrop-blur-sm p-8 shadow-elevation-4 xl:w-[28rem] xl:shrink-0">
          <h2 className="text-lg font-semibold text-white mb-1">로그인</h2>
          <p className="text-sm text-slate-400 mb-6">계정에 로그인하여 시작하세요</p>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <Input
              label="이메일"
              type="text"
              placeholder="name@company.com"
              autoComplete="email"
              maxLength={LIMIT.email}
              error={errors.email?.message}
              {...register('email', { onChange: () => setLoginError('') })}
            />
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-accent">비밀번호</label>
              <PasswordInput
                placeholder="비밀번호를 입력하세요"
                autoComplete="current-password"
                maxLength={LIMIT.password}
                error={errors.password?.message}
                {...register('password', { onChange: () => setLoginError('') })}
              />
            </div>

            <div className="flex items-center justify-between">
              <Checkbox label="로그인 상태 유지" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            </div>

            {/* 로그인이 막힌 이유 — 없는 계정 · 틀린 비밀번호 · 승인 대기 · 정지 */}
            {loginError && (
              <p
                role="alert"
                className="rounded-lg border border-semantic-red/40 bg-semantic-red/10 px-3 py-2 text-sm font-medium text-semantic-red"
              >
                {loginError}
              </p>
            )}

            <Button type="submit" className="w-full" size="lg">
              로그인
            </Button>
          </form>

          {/* 아이디 · 비밀번호 찾기 — 휴대폰 번호 인증(2026-12-02 사용자) */}
          <p className="mt-4 text-center text-sm text-white">
            <Link href="/find-account" className="font-medium hover:text-sky-200 transition-colors">
              아이디 찾기
            </Link>
            <span className="mx-2 text-white">·</span>
            <Link href="/find-account?tab=password" className="font-medium hover:text-sky-200 transition-colors">
              비밀번호 찾기
            </Link>
          </p>

          {/* 회원가입 — 흐린 회색 · 어두운 파랑이라 잘 안 보였다. 문장은 흰색, 링크는 밝은 파랑 굵게 + 밑줄(2026-11-24 사용자) */}
          <p className="mt-6 text-center text-sm text-white">
            계정이 없으신가요?{' '}
            <Link
              href="/signup"
              className="font-semibold text-sky-300 underline underline-offset-4 hover:text-sky-200 transition-colors"
            >
              회원가입
            </Link>
          </p>
        </div>

        {/* 테스트 계정 — Alt + 1 로 숨기고 보인다. 숨기면 화면에 아무 흔적도 남지 않는다 */}
        <div
          className={cn(
            'mt-4 rounded-2xl bg-[#0d1520]/80 p-6 ring-1 ring-white/[0.08] backdrop-blur-sm shadow-elevation-4 xl:mt-0 xl:w-[36rem]',
            !testOpen && 'hidden',
          )}
        >
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-semibold text-white">테스트 계정</h2>
            {/* 지금 어느 데이터인지 — 관리자 계정으로 들어갈 때 정해지고 기업 계정으로 바꿔도 그대로다 */}
            <p className="text-xs font-medium text-white">지금 데이터 · {DEMO_MODE_LABEL[mode]}</p>
          </div>
          <div className="mt-4 space-y-4 xl:columns-2 xl:gap-5 xl:space-y-0">
            {ACCOUNT_ROWS.map((row) => (
              <div key={row.title} className="break-inside-avoid xl:mb-4">
                <p className="mb-2 text-xs font-semibold text-white">{row.title}</p>
                <div className="space-y-1.5">
                  {row.accounts.map(({ what, company, email, kind, tone }) => {
                    const Icon = ACCOUNT_ICON[kind];
                    return (
                      <button
                        key={email}
                        type="button"
                        onClick={() => {
                          // 테스트 계정 — 이메일과 초기 비밀번호를 채운다. 들어가는 것은 [로그인]을 눌러야
                          setValue('email', email, { shouldDirty: true });
                          setValue('password', INITIAL_PASSWORD, { shouldDirty: true });
                          clearErrors();
                          setLoginError('');
                          setFocus('password');
                        }}
                        className={cn(
                          'flex w-full items-center gap-2.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-left transition-all duration-150 active:scale-[0.98]',
                          TONE[tone],
                        )}
                      >
                        <Icon size={18} className="shrink-0" />
                        <span className="text-sm font-semibold text-white">{what}</span>
                        <span className="ml-auto text-xs font-normal text-white">{company}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <p className="mt-6 text-center text-xs text-slate-300">&copy; 2025 에너지 플랫폼. All rights reserved.</p>
    </div>
  );
}
