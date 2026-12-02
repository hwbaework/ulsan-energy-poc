'use client';

/**
 * 아이디 · 비밀번호 찾기 — 본인인증 뒤에(2026-12-02 사용자: 관리자 초기화가 아니라 본인이 다시 정한다)
 *  · 아이디 찾기: 이름 + 휴대폰 번호 → 본인인증 창 → 아이디(이메일)를 일부 가려 보여 준다
 *  · 비밀번호 찾기: 아이디(이메일) + 휴대폰 번호 → 본인인증 창 → 새 비밀번호로 바꾼다
 * 회원은 회원 목록(관리 › 회원 관리)에서 찾는다. 본인인증은 포트원 인증 창(lib/portone-identity, 테스트 연동) — 인증번호 입력 칸은 없다.
 * 문구 · 규칙은 lib/validation(FIND_MESSAGE · phoneRule · newPasswordRule).
 * Alt + 1 = 지금 탭의 칸에 샘플 회원 값 채우기(lib/demo-shortcuts).
 */
import { Suspense, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Input } from '@/components/ui/Input';
import { PasswordInput } from '@/components/ui/Input/PasswordInput';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { LIMIT } from '@/lib/field-limits';
import { FIND_MESSAGE, MESSAGE, emailRule, formatPhone, newPasswordRule, phoneRule } from '@/lib/validation';
import { findMemberByEmailPhone, findMemberByNamePhone, setMemberPassword } from '@/mocks/poc/adminFixtures';
import { useToastStore } from '@/stores/useToastStore';
import { identityReady, requestIdentity } from '@/lib/portone-identity';
import { DEMO_SHORTCUTS, useAltDigit } from '@/lib/demo-shortcuts';
import { USER_SEED } from '@/data/members';

/** Alt + 1 로 채우는 샘플 회원 — 한일튜브의 기업 회원(테스트 계정 표에 있는, 로그인되는 계정). 값은 회원 시드에서 가져온다 */
const SAMPLE_MEMBER = USER_SEED.find((u) => u.email === 'kim@hanil.co.kr');

type Tab = 'id' | 'password';

/** 아이디 일부 가리기 — 앞 두 글자만 보이고 @ 앞은 *** */
const maskEmail = (email: string) => {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 2)}***@${domain}`;
};

export default function FindAccountPage() {
  return (
    <Suspense>
      <FindAccount />
    </Suspense>
  );
}

function FindAccount() {
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>(params.get('tab') === 'password' ? 'password' : 'id');
  // 아이디를 찾은 화면에는 [로그인] 버튼이 있다 — 같은 곳으로 가는 [돌아가기]를 또 두지 않는다(2026-12-02 사용자)
  const [idFound, setIdFound] = useState(false);
  return (
    <div className="animate-[fadeIn_400ms_ease-out]">
      <div className="mb-10 text-center">
        <Image src="/images/logo.png" alt="ESG 에너지 플랫폼" width={160} height={40} className="mx-auto mb-3" priority />
        <h1 className="text-2xl font-bold text-white">ESG 에너지 플랫폼</h1>
      </div>
      <div className="rounded-2xl bg-[#0d1520]/80 p-8 ring-1 ring-white/[0.08] shadow-elevation-4 backdrop-blur-sm">
        <h2 className="mb-6 text-lg font-semibold text-white">아이디 · 비밀번호 찾기</h2>
        <div className="mb-6 flex gap-1 rounded-xl bg-white/[0.04] p-1.5 ring-1 ring-white/[0.06]">
          {(
            [
              ['id', '아이디 찾기'],
              ['password', '비밀번호 찾기'],
            ] as const
          ).map(([t, label]) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTab(t);
                setIdFound(false);
              }}
              className={cn(
                'flex-1 rounded-lg py-2.5 text-center text-sm font-semibold transition-colors',
                tab === t ? 'bg-primary text-white' : 'text-white hover:bg-white/[0.04]',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {/* 탭을 바꾸면 입력 · 인증을 처음부터 */}
        {tab === 'id' ? <FindId key="id" onFound={() => setIdFound(true)} onGoPassword={() => { setTab('password'); setIdFound(false); }} /> : <ResetPassword key="password" />}
        {/* 회원가입 첫 화면의 [돌아가기]와 같은 버튼 · 같은 글자(2026-12-02 사용자: '로그인으로'는 붙이지 않는다) */}
        {!idFound && (
          <Link href="/login" className="mt-6 block">
            <Button variant="secondary" className="w-full">
              돌아가기
            </Button>
          </Link>
        )}
      </div>
    </div>
  );
}

/**
 * 본인인증 — 포트원 인증 창을 띄우고 닫힐 때까지 기다린다. 창을 띄웠으면 다음으로 넘어간다
 * (2026-12-02 사용자: 테스트 연동이라 창에서 인증을 끝냈는지는 보지 않는다 — 회원가입과 같다). 창을 못 띄우면 화면에 보일 문구를 돌려준다
 */
function useIdentityVerify() {
  const toast = useToastStore((s) => s.add);
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  const start = async (): Promise<string | null> => {
    if (!identityReady()) return FIND_MESSAGE.notConnected;
    setBusy(true);
    try {
      await requestIdentity();
    } catch {
      /* 창을 닫았거나 실패해도 넘어간다 */
    } finally {
      setBusy(false);
    }
    setVerified(true);
    toast('info', FIND_MESSAGE.verifyTest);
    return null;
  };
  return { busy, verified, start };
}

/** 휴대폰 번호 칸 + [본인인증] */
function PhoneField({
  phone,
  setPhone,
  error,
  onSend,
  disabled,
}: {
  phone: string;
  setPhone: (v: string) => void;
  error?: string;
  onSend: () => void;
  disabled: boolean;
}) {
  return (
    <div className="flex items-end gap-2">
      <div className="flex-1">
        <Input label="휴대폰 번호" placeholder="010-0000-0000" inputMode="tel" maxLength={LIMIT.phone} value={phone} disabled={disabled} onChange={(e) => setPhone(formatPhone(e.target.value))} error={error} />
      </div>
      <Button type="button" variant="secondary" onClick={onSend} disabled={disabled} className={error ? 'mb-6' : ''}>
        본인인증
      </Button>
    </div>
  );
}

function FindId({ onGoPassword, onFound }: { onGoPassword: () => void; onFound: () => void }) {
  const router = useRouter();
  const v = useIdentityVerify();
  useEffect(() => {
    if (v.verified) onFound();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.verified]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [errs, setErrs] = useState<{ name?: string; phone?: string; form?: string }>({});
  const [email, setEmail] = useState('');
  // Alt + 1 — 인증 창이 떠 있지 않을 때만 샘플 값을 채운다
  useAltDigit(DEMO_SHORTCUTS.pageAction.digit, () => {
    if (v.busy || !SAMPLE_MEMBER) return;
    setName(SAMPLE_MEMBER.name);
    setPhone(formatPhone(SAMPLE_MEMBER.phone ?? ''));
    setErrs({});
  });

  const send = () => {
    const e: typeof errs = {};
    if (!name.trim()) e.name = MESSAGE.nameRequired;
    const p = phoneRule.safeParse(phone);
    if (!p.success) e.phone = p.error.issues[0]?.message;
    if (!e.name && !e.phone) {
      const m = findMemberByNamePhone(name, phone);
      if (!m) e.form = FIND_MESSAGE.noMember;
      else {
        setEmail(m.email);
        void v.start().then((msg) => msg && setErrs({ form: msg }));
      }
    }
    setErrs(e);
  };

  if (v.verified)
    return (
      <div className="space-y-6">
        <div className="rounded-xl bg-white/[0.04] p-5 text-center ring-1 ring-white/[0.08]">
          <p className="text-sm font-medium text-white">가입한 아이디</p>
          <p className="mt-2 text-xl font-bold text-white">{maskEmail(email)}</p>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" className="flex-1" onClick={onGoPassword}>
            비밀번호 찾기
          </Button>
          <Button type="button" className="flex-1" onClick={() => router.push('/login')}>
            로그인
          </Button>
        </div>
      </div>
    );

  return (
    <div className="space-y-4">
      <Input label="이름" maxLength={LIMIT.personName} value={name} disabled={v.busy} onChange={(e) => setName(e.target.value)} error={errs.name} />
      <PhoneField phone={phone} setPhone={setPhone} error={errs.phone} onSend={send} disabled={v.busy} />
      {errs.form && (
        <p role="alert" className="rounded-lg border border-semantic-red/40 bg-semantic-red/10 px-3 py-2 text-sm font-medium text-semantic-red">
          {errs.form}
        </p>
      )}
    </div>
  );
}

function ResetPassword() {
  const router = useRouter();
  const toast = useToastStore((s) => s.add);
  const v = useIdentityVerify();
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [memberId, setMemberId] = useState<number | null>(null);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [errs, setErrs] = useState<{ email?: string; phone?: string; form?: string; pw?: string; pw2?: string }>({});
  // Alt + 1 — 인증 창이 떠 있지 않을 때만 샘플 값을 채운다
  useAltDigit(DEMO_SHORTCUTS.pageAction.digit, () => {
    if (v.busy || !SAMPLE_MEMBER) return;
    setEmail(SAMPLE_MEMBER.email);
    setPhone(formatPhone(SAMPLE_MEMBER.phone ?? ''));
    setErrs({});
  });

  const send = () => {
    const e: typeof errs = {};
    const em = emailRule.safeParse(email);
    if (!em.success) e.email = em.error.issues[0]?.message;
    const p = phoneRule.safeParse(phone);
    if (!p.success) e.phone = p.error.issues[0]?.message;
    if (!e.email && !e.phone) {
      const m = findMemberByEmailPhone(email, phone);
      if (!m) e.form = FIND_MESSAGE.noMember;
      else {
        setMemberId(m.id);
        void v.start().then((msg) => msg && setErrs({ form: msg }));
      }
    }
    setErrs(e);
  };

  const save = () => {
    const e: typeof errs = {};
    const p = newPasswordRule.safeParse(pw);
    if (!p.success) e.pw = p.error.issues[0]?.message;
    if (pw !== pw2) e.pw2 = MESSAGE.passwordConfirm;
    setErrs(e);
    if (e.pw || e.pw2 || memberId == null) return;
    setMemberPassword(memberId, pw);
    toast('success', FIND_MESSAGE.passwordChanged);
    router.push('/login');
  };

  if (v.verified)
    return (
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-accent">새 비밀번호</label>
          <PasswordInput placeholder="8자 이상" autoComplete="new-password" maxLength={LIMIT.password} value={pw} onChange={(e) => setPw(e.target.value)} error={errs.pw} />
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-accent">새 비밀번호 확인</label>
          <PasswordInput autoComplete="new-password" maxLength={LIMIT.password} value={pw2} onChange={(e) => setPw2(e.target.value)} error={errs.pw2} />
        </div>
        <Button type="button" className="w-full" size="lg" onClick={save}>
          비밀번호 변경
        </Button>
      </div>
    );

  return (
    <div className="space-y-4">
      <Input label="아이디 (이메일)" type="text" placeholder="name@company.com" maxLength={LIMIT.email} value={email} disabled={v.busy} onChange={(e) => setEmail(e.target.value)} error={errs.email} />
      <PhoneField phone={phone} setPhone={setPhone} error={errs.phone} onSend={send} disabled={v.busy} />
      {errs.form && (
        <p role="alert" className="rounded-lg border border-semantic-red/40 bg-semantic-red/10 px-3 py-2 text-sm font-medium text-semantic-red">
          {errs.form}
        </p>
      )}
    </div>
  );
}
