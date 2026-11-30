'use client';

import { usePathname } from 'next/navigation';
import { ToastContainer } from '@/components/ui/Toast';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  // 회원가입은 칸이 많아 넓게 — 칸을 옆으로 놓아 스크롤 없이 한 화면에 들어오게 한다(2026-11-24 사용자)
  const wide = usePathname()?.startsWith('/signup');
  return (
    <div className="relative flex min-h-screen overflow-hidden bg-surface-dark">
      {/* 로그인 · 회원가입 배경 — 선 있는 사진(bg.jpg) 대신 번지는 빛만(파랑 · 초록 · 옅은 노랑). 앱 안쪽 배경은 그대로(2026-11-30 사용자) */}
      <div aria-hidden className="pointer-events-none fixed inset-0">
        <div className="absolute inset-0 bg-[linear-gradient(160deg,#000C17_0%,#04162B_55%,#000C17_100%)]" />
        <div className="absolute -left-40 -top-48 h-[620px] w-[620px] rounded-full bg-[#2563EB]/30 blur-[140px]" />
        <div className="absolute -bottom-56 -right-32 h-[680px] w-[680px] rounded-full bg-[#10B981]/20 blur-[150px]" />
        <div className="absolute right-[18%] top-[12%] h-[300px] w-[300px] rounded-full bg-[#F59E0B]/10 blur-[120px]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(0,12,23,0.75)_100%)]" />
      </div>
      <div className="relative flex flex-1 items-center justify-center p-6">
        <div className={`w-full ${wide ? 'max-w-3xl' : 'max-w-md'}`}>{children}</div>
      </div>
      <ToastContainer />
    </div>
  );
}
