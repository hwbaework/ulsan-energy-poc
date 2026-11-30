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
import { useAuthStore, roleFromEmail, type PocRole } from '@/stores/useAuthStore';
import { DEMO_SHORTCUTS, useAltDigit } from '@/lib/demo-shortcuts';
import { PERSONA_HOME } from '@/lib/persona';
import { cn } from '@/lib/utils';
import { ACCOUNT_ICON } from '@/lib/account-icon';
import { TEST_ACCOUNTS, type TestAccount } from '@/data/test-accounts';
import { DEMO_MODE_LABEL, getDemoMode, modeOfLogin, setDemoMode, type DemoMode } from '@/lib/demo-mode';

const loginSchema = z.object({
  email: z.string().optional(),
  password: z.string().optional(),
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
};
/** 묶음 — 기업 관리자 넷은 두 칸 두 줄, 관리자 둘과 기업 회원 하나는 세 칸 한 줄 */
const ACCOUNT_ROWS: { title: string; cols: string; accounts: TestAccount[] }[] = [
  { title: '기업 관리자', cols: 'grid-cols-2', accounts: TEST_ACCOUNTS.filter((a) => a.group === '기업 관리자') },
  { title: '관리자 · 기업 회원', cols: 'grid-cols-3', accounts: TEST_ACCOUNTS.filter((a) => a.group !== '기업 관리자') },
];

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

  const { register, handleSubmit, setValue, setFocus } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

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
    enter(roleFromEmail(data.email ?? ''), data.email);
  }

  return (
    <div className="animate-[fadeIn_400ms_ease-out]">
      <div className="mb-10 text-center">
        <Image src="/images/logo.png" alt="ESG 에너지 플랫폼" width={160} height={40} className="mx-auto mb-3" priority />
        <h1 className="text-2xl font-bold text-white">ESG 에너지 플랫폼</h1>
      </div>

      <div className="rounded-2xl bg-[#0d1520]/80 ring-1 ring-white/[0.08] backdrop-blur-sm p-8 shadow-elevation-4">
        <h2 className="text-lg font-semibold text-white mb-1">로그인</h2>
        <p className="text-sm text-slate-400 mb-6">계정에 로그인하여 시작하세요</p>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="이메일" type="text" placeholder="name@company.com" autoComplete="email" {...register('email')} />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-accent">비밀번호</label>
            <PasswordInput placeholder="비밀번호를 입력하세요" autoComplete="current-password" {...register('password')} />
          </div>

          <div className="flex items-center justify-between">
            <Checkbox label="로그인 상태 유지" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          </div>

          <Button type="submit" className="w-full" size="lg">
            로그인
          </Button>
        </form>

        {/* 테스트 계정 — Alt + 1 로 숨기고 보인다. 숨기면 구분선까지 같이 사라진다 */}
        <div className={cn('mt-6 flex items-center gap-3', !testOpen && 'hidden')}>
          <div className="flex-1 border-t border-white/[0.06]" />
          <span className="text-sm font-medium text-white">테스트 계정</span>
          <div className="flex-1 border-t border-white/[0.06]" />
        </div>
        {/* 지금 어느 데이터인지 — 관리자 계정으로 들어갈 때 정해지고 기업 계정으로 바꿔도 그대로다 */}
        <p className={cn('mt-3 text-center text-xs font-medium text-white', !testOpen && 'hidden')}>지금 데이터 · {DEMO_MODE_LABEL[mode]}</p>

        <div className={cn('mt-4 space-y-4', !testOpen && 'hidden')}>
          {ACCOUNT_ROWS.map((row) => (
            <div key={row.title}>
              <p className="mb-2 text-xs font-semibold text-white">{row.title}</p>
              <div className={cn('grid gap-2', row.cols)}>
                {row.accounts.map(({ what, company, email, kind, tone }) => {
                  const Icon = ACCOUNT_ICON[kind];
                  return (
                    <button
                      key={email}
                      type="button"
                      onClick={() => {
                        setValue('email', email, { shouldDirty: true });
                        setFocus('password');
                      }}
                      className={cn(
                        'flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-2 text-left transition-all duration-150 active:scale-95',
                        TONE[tone],
                      )}
                    >
                      <Icon size={18} className="shrink-0" />
                      <span className="flex min-w-0 flex-col leading-tight">
                        <span className="truncate text-xs font-semibold text-white">{what}</span>
                        <span className="truncate text-xs font-normal text-white">{company}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        {/* 회원가입 — 흐린 회색 · 어두운 파랑이라 잘 안 보였다. 문장은 흰색, 링크는 밝은 파랑 굵게 + 밑줄(2026-11-24 사용자) */}
        <p className="mt-6 text-center text-sm text-white">
          계정이 없으신가요?{' '}
          <Link href="/signup" className="font-semibold text-sky-300 underline underline-offset-4 hover:text-sky-200 transition-colors">
            회원가입
          </Link>
        </p>
      </div>

      <p className="mt-6 text-center text-xs text-slate-300">&copy; 2025 에너지 플랫폼. All rights reserved.</p>
    </div>
  );
}
