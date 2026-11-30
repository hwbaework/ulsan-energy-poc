'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import {
  Bell,
  LogOut,
  User,
  AlertTriangle,
  BarChart3,
  Building2,
  Handshake,
  CreditCard,
  Receipt,
  Leaf,
  Users,
  ShieldCheck,
  KeyRound,
  Wallet,
  TrendingUp,
  Zap,
  FileText,
  ClipboardCheck,
  ClipboardList,
  ChevronDown,
  LayoutDashboard,
  Monitor,
  ArrowRightLeft,
  Settings,
  Factory,
  History,
  BookOpen,
  Calculator,
  GraduationCap,
  Cpu,
  Database,
  Globe,
  ExternalLink,
} from 'lucide-react';
import { ToastContainer } from '@/components/ui/Toast';
import { useAuthStore } from '@/stores/useAuthStore';
import { useTradingPocStore } from '@/stores/useTradingPocStore';
import { PRE_CONTRACT_HOME, PRE_CONTRACT_MENU, hasEverContracted, isPreContractPath } from '@/lib/pre-contract';
import { useMyAccount } from '@/hooks/org/useCompanyRole';
import { canReadMenuPath } from '@/mocks/poc/adminFixtures';
import { getPersona, usePersonaOverride, PERSONA_HOME, type Persona } from '@/lib/persona';
import { cn } from '@/lib/utils';
import { useMe, useMyMenus, useSignOut } from '@/hooks/auth/useAuth';
import { useUnreadCount, useNotifications, useMarkRead, useMarkAllRead } from '@/hooks/platform/useNotifications';
import { useWebSocketNotifications } from '@/hooks/platform/useWebSocketNotifications';
import { NOTIFICATION_CATALOG, notifLabelOf, notifPathOf } from '@/lib/notification-catalog';
import { useConsultations } from '@/hooks/consulting/useConsultations';
import { usePpaContracts, useAllContractChanges } from '@/hooks/ppa/usePpa';
import { useVolumeContracts } from '@/hooks/lease/useLease';
import { useMyPlantIds } from '@/hooks/monitoring/useMyPlantFilter';
import { useOnboardingStore } from '@/stores/useOnboardingStore';
import { useAssetStore } from '@/stores/useAssetStore';
import type { LucideIcon } from 'lucide-react';

/* ────────────────────────────────────────────────────────────────── */
/*  GNB menu data                                                    */
/* ────────────────────────────────────────────────────────────────── */

interface GnbChild {
  to: string;
  icon: LucideIcon;
  label: string;
  end?: boolean;
  /** 하위 경로 중 이 메뉴로 치지 않을 경로 — 형제 메뉴가 가진 경로 */
  exclude?: string[];
  subChildren?: GnbChild[];
  section?: string;
  badge?: number;
  menuCode?: string;
  /** 외부 사이트 링크 (새 탭) */
  external?: boolean;
}

interface GnbItem {
  to: string;
  label: string;
  end?: boolean;
  icon?: LucideIcon;
  gnbIcon?: string;
  children?: GnbChild[];
  childrenByPersona?: Partial<Record<Persona, GnbChild[]>>;
  toByPersona?: Partial<Record<Persona, string>>;
  personas?: Persona[];
  external?: boolean;
  menuCode?: string;
}

/*
 * GNB·LNB 메뉴 — 근거: RMS_울산에자자 플랫폼 기능_사업계획서 3차년도 기준_v2.1_컨펌전 (3. WBS 시트)
 * 페르소나 3종: 전기사용자(consumer) · 발전사업자(generator) · 관리자(admin)
 * WBS 번호를 각 항목 주석에 표기. 라우트는 energy-v2-frontend 기존 화면에 매핑.
 */

// WBS 2.2 컨설팅 — 3개 페르소나 공통
const RE100_CONSULTING_CHILDREN: GnbChild[] = [
  { to: '/consulting', icon: Zap, label: '컨설팅 홈', section: '컨설팅', end: true }, // 2.2.1
  { to: '/consulting/status', icon: ClipboardList, label: '내 컨설팅', section: '컨설팅' }, // 2.2.2
  { to: '/consulting/diagnosis', icon: ClipboardCheck, label: '무료진단', section: '컨설팅', end: true }, // 2.2.3
  { to: '/consulting/documents', icon: FileText, label: '문서 관리', section: '컨설팅' }, // 2.2.4 (내 계약 문서 보관함)
];
// 2.2.5 RE100 교육 — 관리자: 교육 자료(수집·작성, 문항은 자료 안에서) · 참여 현황(누가 하고 있는지 · 몇 건 끝냈는지)
//                    발전사업자·전기사용자: 한 메뉴 — 자료 열람 · 쪽지시험
const RE100_EDU = (admin: boolean): GnbChild =>
  admin
    ? {
        to: '/re100/education',
        icon: GraduationCap,
        label: 'RE100 교육',
        section: '컨설팅',
        subChildren: [
          { to: '/re100/education', icon: BookOpen, label: '교육 자료', exclude: ['/re100/education/participants'] }, // 자료 상세·작성·쪽지시험도 교육 자료
          { to: '/re100/education/participants', icon: Users, label: '참여 현황' },
        ],
      }
    : { to: '/re100/education', icon: GraduationCap, label: 'RE100 교육', section: '컨설팅' };

// WBS 3.x E-데이터마켓 — 3개 페르소나 공통
const EDATA_CHILDREN: GnbChild[] = [
  // 3.1 온실가스 인벤토리
  { to: '/e-data/inventory', icon: Factory, label: '배출시설 정보', section: '온실가스 인벤토리', end: true }, // 3.1.1
  { to: '/e-data/inventory/sources', icon: Database, label: '배출원 현황', section: '온실가스 인벤토리' }, // 3.1.2
  { to: '/e-data/inventory/factors', icon: Calculator, label: '배출계수 관리', section: '온실가스 인벤토리' }, // 3.1.3
  { to: '/e-data/inventory/calculation', icon: BarChart3, label: '배출량 산정', section: '온실가스 인벤토리' }, // 3.1.4
  { to: '/e-data/inventory/statement', icon: FileText, label: '명세서', section: '온실가스 인벤토리' }, // 3.1.5
  { to: '/e-data/inventory/disclosure', icon: ClipboardList, label: '보고서', section: '온실가스 인벤토리' }, // 3.1.6
  // 3.2 카본 마켓플레이스
  { to: '/carbon', icon: Leaf, label: '탄소배출권 정보', section: '카본 마켓플레이스', end: true }, // 3.2.1
  { to: '/carbon/krx', icon: TrendingUp, label: '탄소배출권 KRX 거래', section: '카본 마켓플레이스' }, // 3.2.2
  { to: '/carbon/otc', icon: ArrowRightLeft, label: '탄소배출권 장외거래', section: '카본 마켓플레이스' }, // 3.2.3
  { to: '/carbon/etrs', icon: Handshake, label: '탄소배출권 계약관리', section: '카본 마켓플레이스' }, // 3.2.4
  { to: '/carbon/offset', icon: Globe, label: '외부감축사업 정보', section: '카본 마켓플레이스' }, // 3.2.5
  { to: '/carbon/voluntary', icon: ClipboardCheck, label: '외부감축사업 보고서', section: '카본 마켓플레이스' }, // 3.2.6
  // 3.3 데이터 마켓플레이스
  { to: '/e-data/catalog', icon: Database, label: '데이터 등록/신청', section: '데이터 마켓플레이스' }, // 3.3.1
  // 거래 현황 상세(/e-data/trading/view)도 이 메뉴 — 정산만 따로
  { to: '/e-data/trading', icon: Receipt, label: '거래 현황', section: '데이터 마켓플레이스', exclude: ['/e-data/trading/settlement'] }, // 3.3.2
  { to: '/e-data/trading/settlement', icon: Wallet, label: '정산', section: '데이터 마켓플레이스' }, // 3.3.3
  { to: '/e-data/api-hub', icon: KeyRound, label: 'API 허브', section: '데이터 마켓플레이스' }, // 3.3.4
];

// WBS 2.x RE100 — 기업 계정(기업 관리자 · 기업 회원) 공통. 전력거래는 모든 기업 계정에 연다 —
// 새로 가입한 기업이 가장 먼저 할 일이 거래 신청인데 전기사용자 역할에는 메뉴가 없었다(2026-11-24 사용자)
const RE100_COMPANY_CHILDREN: GnbChild[] = [
  // 2.1 전력거래 — 흐름 순서: 거래 신청 · 거래 이력 · 거래 승인 · 계약 현황 · 내 계약 · 변경·해지 · 수익·정산(세금계산서·청구서) · 문서 관리
  { to: '/generator/trading', icon: ArrowRightLeft, label: '거래 신청', section: '전력거래', end: true }, // 2.1.1
  { to: '/generator/trading/history', icon: History, label: '거래 이력', section: '전력거래' }, // 2.1.4
  { to: '/generator/trading/approvals', icon: ShieldCheck, label: '거래 승인', section: '전력거래' }, // 2.1.7
  { to: '/generator/ppa/contracts', icon: Handshake, label: '내 계약', section: '전력거래' }, // 2.1.2
  { to: '/generator/trading/changes', icon: ClipboardList, label: '변경·해지', section: '전력거래' }, // 2.1.3
  {
    to: '/generator/ppa/direct/revenue/tax-invoice',
    icon: Receipt,
    label: '수익·정산',
    section: '전력거래',
    subChildren: [
      { to: '/generator/ppa/direct/revenue/tax-invoice', icon: FileText, label: '세금계산서' },
      { to: '/generator/ppa/direct/revenue/invoices', icon: CreditCard, label: '청구서' },
    ],
  }, // 2.1.5
  { to: '/generator/ppa/documents', icon: FileText, label: '문서 관리', section: '전력거래' }, // 2.1.8
  // 2.2 컨설팅 — 순서: 전력거래 → 컨설팅 (2026-10-13 다시)
  ...RE100_CONSULTING_CHILDREN,
  RE100_EDU(false),
];

const GNB_ITEMS: GnbItem[] = [
  /* ══ ① 통합관제 CONTROL — WBS 1.x ══ */
  {
    to: '/dashboard',
    label: '통합관제',
    icon: Monitor,
    menuCode: 'CONTROL',
    personas: ['generator', 'consumer', 'admin'],
    toByPersona: { generator: '/dashboard', consumer: '/dashboard', admin: '/dashboard' },
    childrenByPersona: {
      consumer: [
        { to: '/dashboard', icon: LayoutDashboard, label: '대시보드', section: '실시간', end: true }, // 1.1.1 (발전사업자와 동일)
        { to: '/monitoring/plant', icon: Zap, label: '발전소 상세', section: '실시간' }, // 1.1.4
        { to: '/monitoring/anomalies', icon: AlertTriangle, label: '이상감지 관리', section: '실시간' }, // 1.1.5
        // 안전운영 — 예지보전 · 안전을 DiSOP 아래가 아니라 바로 둔다(2026-11-23 사용자)
        { to: '/control/predictive', icon: Cpu, label: '예지보전', section: '안전운영' }, // 1.2.2
        { to: '/control/safety', icon: ShieldCheck, label: '안전', section: '안전운영' }, // 1.2.3
        { to: 'https://terrawatt.pairworks.net/', icon: Globe, label: 'AI통합 모니터링', section: 'AI', external: true }, // 1.3.1 (외부 TerraWatt)
        { to: '/monitoring/reports', icon: BarChart3, label: '보고서', section: '보고' }, // 1.4.1
      ],
      generator: [
        { to: '/dashboard', icon: LayoutDashboard, label: '대시보드', section: '실시간', end: true }, // 1.1.1
        { to: '/monitoring/plant', icon: Zap, label: '발전소 상세', section: '실시간' }, // 1.1.4
        { to: '/monitoring/anomalies', icon: AlertTriangle, label: '이상감지 관리', section: '실시간' }, // 1.1.5
        // 안전운영 — 예지보전 · 안전을 DiSOP 아래가 아니라 바로 둔다(2026-11-23 사용자)
        { to: '/control/predictive', icon: Cpu, label: '예지보전', section: '안전운영' }, // 1.2.2
        { to: '/control/safety', icon: ShieldCheck, label: '안전', section: '안전운영' }, // 1.2.3
        { to: 'https://terrawatt.pairworks.net/', icon: Globe, label: 'AI통합 모니터링', section: 'AI', external: true }, // 1.3.1 (외부 TerraWatt)
        { to: '/monitoring/reports', icon: BarChart3, label: '보고서', section: '보고' }, // 1.4.1
      ],
      admin: [
        { to: '/dashboard', icon: LayoutDashboard, label: '대시보드', section: '실시간', end: true }, // 1.1.1 (발전사업자와 동일)
        { to: '/monitoring', icon: Monitor, label: '관제 홈(지도)', section: '실시간', end: true }, // 1.1.2
        { to: '/monitoring/plant', icon: Zap, label: '발전소 상세', section: '실시간' }, // 1.1.4
        { to: '/monitoring/anomalies', icon: AlertTriangle, label: '이상감지 관리', section: '실시간' }, // 1.1.5
        // 안전운영 — 예지보전 · 안전을 DiSOP 아래가 아니라 바로 둔다(2026-11-23 사용자)
        { to: '/control/predictive', icon: Cpu, label: '예지보전', section: '안전운영' }, // 1.2.2
        { to: '/control/safety', icon: ShieldCheck, label: '안전', section: '안전운영' }, // 1.2.3
        { to: 'https://terrawatt.pairworks.net/', icon: Globe, label: 'AI통합 모니터링', section: 'AI', external: true }, // 1.3.1 (외부 TerraWatt)
        { to: '/monitoring/reports', icon: BarChart3, label: '보고서', section: '보고' }, // 1.4.1
      ],
    },
  },
  /* ══ ② RE100 — WBS 2.x ══ */
  {
    to: '/re100',
    label: 'RE100',
    icon: Leaf,
    menuCode: 'RE100',
    personas: ['generator', 'consumer', 'admin'],
    toByPersona: { consumer: '/consulting', generator: '/consulting', admin: '/consulting' },
    childrenByPersona: {
      consumer: RE100_COMPANY_CHILDREN,
      generator: RE100_COMPANY_CHILDREN,
      admin: [
        // 2.1 전력거래 — 흐름 순서: 거래 신청 · 거래 이력 · 거래 승인 · 계약 현황 · 내 계약 · 변경·해지 · 수익·정산(세금계산서·청구서) · 문서 관리
        { to: '/platform/trading', icon: ArrowRightLeft, label: '거래 신청', section: '전력거래', end: true }, // 2.1.1
        { to: '/platform/trading/history', icon: History, label: '거래 이력', section: '전력거래' }, // 2.1.4
        { to: '/platform/trading/approvals', icon: ShieldCheck, label: '거래 승인', section: '전력거래' }, // 2.1.7
        { to: '/platform/ppa/dashboard', icon: BarChart3, label: '계약 현황', section: '전력거래' }, // 2.1.6
        { to: '/platform/ppa/contracts', icon: Handshake, label: '내 계약', section: '전력거래' }, // 2.1.2
        { to: '/platform/trading/changes', icon: ClipboardList, label: '변경·해지', section: '전력거래' }, // 2.1.3
        {
          to: '/platform/ppa/billing/tax-invoice',
          icon: Receipt,
          label: '수익·정산',
          section: '전력거래',
          subChildren: [
            { to: '/platform/ppa/billing/tax-invoice', icon: FileText, label: '세금계산서' },
            { to: '/platform/ppa/billing/invoices', icon: CreditCard, label: '청구서' },
          ],
        }, // 2.1.5
        { to: '/platform/ppa/documents', icon: FileText, label: '문서 관리', section: '전력거래' }, // 2.1.8
        // 2.2 컨설팅 — 순서: 전력거래 → 컨설팅 (2026-10-13 다시)
        ...RE100_CONSULTING_CHILDREN,
        RE100_EDU(true),
      ],
    },
  },
  /* ══ ③ E-데이터마켓 플랫폼 — WBS 3.x ══ */
  {
    to: '/e-data/inventory',
    label: 'E-데이터마켓',
    icon: Database,
    menuCode: 'EDATA',
    personas: ['generator', 'consumer', 'admin'],
    children: EDATA_CHILDREN,
  },
  /* ══ 설정 (비관리자 공통) — WBS 5.0 ══ */
  {
    to: '/org',
    label: '설정',
    icon: Settings,
    menuCode: 'SETTINGS',
    personas: ['generator', 'consumer'],
    children: [
      { to: '/org', icon: Building2, label: '기업 정보', section: '설정', end: true },
      { to: '/org/settings', icon: Settings, label: '설정', section: '설정' },
      { to: '/org/profile', icon: User, label: '내 계정', section: '설정' },
      { to: '/platform/notification-settings', icon: Bell, label: '알림 설정', section: '시스템' }, // 계정마다 받을 알림(2026-11-09)
    ],
  },
  /* ══ ⑤ 관리 ADMIN — WBS 4.x (설정은 공통, 회원·운영·시스템은 관리자) ══ */
  {
    to: '/platform/companies',
    label: '관리',
    icon: Settings,
    menuCode: 'ADMIN',
    personas: ['admin'],
    children: [
        { to: '/org', icon: Building2, label: '기업 정보', section: '설정', end: true }, // 5.0
        { to: '/org/settings', icon: Settings, label: '설정', section: '설정' },
        { to: '/org/profile', icon: User, label: '내 계정', section: '설정' },
        { to: '/platform/companies', icon: Building2, label: '기업 관리', section: '회원' }, // 4.2.1
        { to: '/platform/users', icon: Users, label: '회원 관리', section: '회원' }, // 4.2.2
        { to: '/platform/roles', icon: ShieldCheck, label: '역할·권한', section: '회원' }, // 4.2.3
        { to: '/platform/notification-settings', icon: Bell, label: '알림 설정', section: '시스템' }, // 4.4.1
        { to: '/platform/energy-settings', icon: Calculator, label: '에너지 설정', section: '시스템' }, // 한전 요금표 · 배출계수 → 무료진단
    ],
  },
];

function filterByPersona(items: GnbItem[], persona: Persona): GnbItem[] {
  return items.filter((item) => !item.personas || item.personas.includes(persona));
}

function filterByMenuPermission(items: GnbItem[], allowedCodes: Set<string> | null): GnbItem[] {
  if (!allowedCodes || allowedCodes.size === 0) return items;
  return items.filter((item) => !item.menuCode || allowedCodes.has(item.menuCode));
}

/* ────────────────────────────────────────────────────────────────── */
/*  Helpers                                                          */
/* ────────────────────────────────────────────────────────────────── */

const INDEPENDENT_ONLY_PATHS = [
  '/consultant/earnings',
  '/consultant/proposals',
  '/consultant/tax-invoices',
  '/consultant/referral',
];

function resolveChildren(
  item: GnbItem,
  persona: Persona,
  opts?: { isAgencyAffiliated?: boolean },
): GnbChild[] | undefined {
  const children = item.childrenByPersona?.[persona] ?? item.children;
  if (!children || !opts?.isAgencyAffiliated) return children;
  return children.filter((c) => !INDEPENDENT_ONLY_PATHS.includes(c.to));
}

function findActiveGnbItem(pathname: string, items: GnbItem[], persona: Persona): GnbItem | null {
  // Pass 0: exact toByPersona match (highest priority — resolves ambiguity
  // when multiple GNB items share children paths for the same persona)
  for (const item of items) {
    if (item.toByPersona?.[persona] && pathname === item.toByPersona[persona]) {
      return item;
    }
  }

  const sorted = [...items].sort((a, b) => b.to.length - a.to.length);

  // Pass 1a: 자식 정확 매치 — 동일 URL을 가진 자식 있으면 그 부모 GNB가 우선
  // (예: /consultant/proposals가 "컨설팅" 자식이면 "대시보드" 자식 /consultant보다 우선)
  for (const item of sorted) {
    const itemChildren = resolveChildren(item, persona);
    if (itemChildren?.some((c) => pathname === c.to || c.subChildren?.some((sc) => pathname === sc.to))) return item;
  }

  // Pass 1b: 자식 prefix 매치 — end:true 자식은 startsWith로 매치 안 함
  // (예: /consultant에 end:true → /consultant/proposals와는 매치 안 됨)
  for (const item of sorted) {
    const itemChildren = resolveChildren(item, persona);
    if (
      itemChildren?.some(
        (c) =>
          (!c.end && pathname.startsWith(c.to + '/')) ||
          c.subChildren?.some((sc) => !sc.end && pathname.startsWith(sc.to + '/')),
      )
    )
      return item;
  }

  // Pass 2: GNB 자체 to 매치 (자식에서 못 잡힌 경우 폴백)
  for (const item of sorted) {
    if (item.end && pathname === item.to) return item;
    if (!item.end && (pathname === item.to || pathname.startsWith(item.to + '/'))) return item;
  }

  return null;
}

/* ────────────────────────────────────────────────────────────────── */
/*  GNB Top Bar                                                      */
/* ────────────────────────────────────────────────────────────────── */

function GnbBar({
  activeGnbTo,
  items,
  persona,
  isMapMode = false,
}: {
  activeGnbTo: string | null;
  items: GnbItem[];
  persona: Persona;
  isMapMode?: boolean;
}) {
  const user = useAuthStore((s) => s.user);
  const router = useRouter();
  const signOut = useSignOut();
  const { line: accountLine, Icon: AccountIcon } = useMyAccount();

  const [gnbVisible, setGnbVisible] = useState(!isMapMode);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isMapMode) {
      setGnbVisible(true);
      return;
    }
    setGnbVisible(true);
    const initialTimer = setTimeout(() => setGnbVisible(false), 4000);

    const handleMouseMove = (e: MouseEvent) => {
      if (e.clientY <= 20) {
        clearHideTimer();
        setGnbVisible(true);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => {
      clearTimeout(initialTimer);
      window.removeEventListener('mousemove', handleMouseMove);
      clearHideTimer();
    };
  }, [isMapMode, clearHideTimer]);

  const handleHeaderMouseLeave = useCallback(() => {
    if (!isMapMode) return;
    clearHideTimer();
    hideTimerRef.current = setTimeout(() => setGnbVisible(false), 300);
  }, [isMapMode, clearHideTimer]);

  const handleHeaderMouseEnter = useCallback(() => {
    if (!isMapMode) return;
    clearHideTimer();
    setGnbVisible(true);
  }, [isMapMode, clearHideTimer]);

  return (
    <header
      className={cn(
        'fixed top-0 left-0 right-0 z-50 flex h-[100px] bg-[#000C17] border-b border-white/[0.08] shadow-[0_6px_16px_0_rgba(0,0,0,0.35)] transition-transform duration-700 ease-in-out',
        isMapMode && !gnbVisible && '-translate-y-full',
      )}
      onMouseEnter={handleHeaderMouseEnter}
      onMouseLeave={handleHeaderMouseLeave}
    >
      {/* Logo */}
      <button onClick={() => router.push(PERSONA_HOME[persona])} className="flex items-center justify-center shrink-0 px-5">
        {/* 로고 — 100 → 140(2026-11-30 사용자: 왼쪽 로고를 크게, 120~150 사이). 높이 35 — 오른쪽 계정 아이콘과 비슷한 키, 왼쪽 메뉴 칸(208) 안에 들어온다 */}
        <Image src="/images/logo.png" alt="에너지 플랫폼" width={140} height={35} className="h-auto w-[140px]" priority />
      </button>

      {/* Center: Nav */}
      <nav className="flex h-full flex-1 items-stretch justify-center" aria-label="메인 메뉴">
        {items.map((item) => {
          const isActive = activeGnbTo === item.to;
          const href = item.toByPersona?.[persona] ?? item.to;
          return (
            <Link
              key={item.to}
              href={href}
              className={cn(
                // 상단 메뉴(통합관제 · RE100 · E-데이터마켓 · 관리) 글자는 11px 그대로 — 14px 로 올렸더니 커 보여 되돌림(2026-11-16 사용자)
                'flex flex-col items-center justify-center gap-2 min-w-[90px] px-4 text-[11px] tracking-wide font-medium transition-all duration-150 border-b-2 active:scale-95',
                isActive
                  ? 'bg-[#005DBD]/80 text-white font-bold border-[#4DA3FF]'
                  : 'text-white/60 hover:bg-[#00458C]/60 hover:text-white border-transparent',
              )}
            >
              <span
                className={cn('transition-all duration-300', isActive && 'drop-shadow-[0_0_6px_rgba(77,163,255,0.6)]')}
              >
                {item.gnbIcon ? (
                  <Image src={item.gnbIcon} alt="" width={28} height={28} />
                ) : (
                  item.icon && <item.icon size={28} className={item.external ? 'opacity-60' : ''} />
                )}
              </span>
              <span className="flex items-center gap-1">
                {item.label}
                {item.external && <ExternalLink size={9} className="opacity-40" />}
              </span>
            </Link>
          );
        })}
      </nav>

      {/* Right: User controls */}
      <div className="flex items-center gap-3 px-5 shrink-0">
        <NotificationBell />

        <button
          onClick={() => router.push('/org/profile')}
          className="flex items-center gap-2.5 rounded-lg px-1.5 py-1 hover:bg-white/[0.06] transition-colors"
          aria-label="내 계정"
          title="내 계정"
        >
          {/* 이름 첫 글자 대신 계정 아이콘(동그라미) — 로그인 화면의 그 계정 버튼과 같은 아이콘(2026-11-24 사용자) */}
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white">
            <AccountIcon size={16} />
          </div>
          {/* 두 줄 — 이름 + 아랫줄(계정 유형 · 역할 이름). 아랫줄은 같은 헤더의 상단 메뉴 글자와 같은 11px(14px 는 이름만큼 커 보였고, 옆 테두리 칸은 버튼처럼 보였다, 2026-11-24 사용자) */}
          <span className="hidden flex-col items-start gap-1 lg:flex">
            <span className="text-sm font-medium leading-none text-white">{user?.name ?? '회원'}</span>
            {accountLine && <span className="text-[11px] font-normal leading-none tracking-wide text-white/80">{accountLine}</span>}
          </span>
        </button>

        <button
          onClick={() => {
            signOut.mutate(undefined, {
              onSettled: () => {
                window.location.href = '/login';
              },
            });
          }}
          className="rounded-lg p-2.5 text-white/50 hover:bg-red-500/10 hover:text-red-400 transition-all duration-150 active:scale-90"
          aria-label="로그아웃"
        >
          <LogOut size={18} />
        </button>
      </div>
    </header>
  );
}

/* ────────────────────────────────────────────────────────────────── */
/*  Sub-menu Sidebar                                                 */
/* ────────────────────────────────────────────────────────────────── */

function SidebarLink({ item, indent = false }: { item: GnbChild; indent?: boolean }) {
  const pathname = usePathname();
  const isActive =
    (item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(item.to + '/')) &&
    !item.exclude?.some((p) => pathname === p || pathname.startsWith(p + '/'));
  if (item.external) {
    return (
      <a
        href={item.to}
        target="_blank"
        rel="noreferrer"
        className={cn(
          'relative flex items-center gap-3 rounded-lg py-2.5 text-sm transition-all duration-150 active:scale-[0.98] text-slate-400 hover:text-white hover:bg-white/[0.06]',
          indent ? 'pl-9 pr-3' : 'px-3',
        )}
      >
        <item.icon size={16} className="shrink-0" />
        <span className="truncate">{item.label}</span>
        <ExternalLink size={11} className="ml-auto shrink-0 opacity-40" />
      </a>
    );
  }
  return (
    <Link
      href={item.to}
      className={cn(
        'relative flex items-center gap-3 rounded-lg py-2.5 text-sm transition-all duration-150 active:scale-[0.98]',
        indent ? 'pl-9 pr-3' : 'px-3',
        isActive ? 'bg-primary/10 text-primary font-medium' : 'text-slate-400 hover:text-white hover:bg-white/[0.06]',
      )}
    >
      {isActive && (
        <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-r-full bg-primary animate-slideUp" />
      )}
      <item.icon size={16} className="shrink-0" />
      <span className="truncate">{item.label}</span>
      {item.badge ? (
        <span className="ml-auto flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1.5 text-xs font-bold text-white shrink-0">
          {item.badge}
        </span>
      ) : null}
    </Link>
  );
}

function ExpandableSidebarLink({
  item,
  expanded,
  onToggle,
}: {
  item: GnbChild;
  expanded: boolean;
  onToggle: () => void;
}) {
  const pathname = usePathname();
  const isActive =
    pathname === item.to ||
    pathname.startsWith(item.to + '/') ||
    !!item.subChildren?.some((sc) => pathname === sc.to || pathname.startsWith(sc.to + '/'));
  return (
    <div
      className={cn(
        'relative flex items-center rounded-lg text-sm transition-all duration-150 group active:scale-[0.98]',
        isActive ? 'bg-primary/10 text-primary font-medium' : 'text-slate-400 hover:bg-white/[0.06]',
      )}
    >
      {isActive && (
        <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-r-full bg-primary animate-slideUp" />
      )}
      <Link
        href={item.to}
        className={cn('flex-1 flex items-center gap-3 px-3 py-2.5 min-w-0', !isActive && 'group-hover:text-white')}
      >
        <item.icon size={16} className="shrink-0" />
        <span className="truncate">{item.label}</span>
      </Link>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          onToggle();
        }}
        aria-label={expanded ? '접기' : '펼치기'}
        aria-expanded={expanded}
        className={cn(
          'flex h-9 w-7 shrink-0 items-center justify-center rounded-r-lg transition-colors',
          isActive ? 'text-primary' : 'text-slate-500 hover:text-white',
        )}
      >
        <ChevronDown size={14} className={cn('transition-transform duration-200', !expanded && '-rotate-90')} />
      </button>
    </div>
  );
}

function computeAutoExpanded(items: GnbChild[], pathname: string): Set<string> {
  const set = new Set<string>();
  for (const item of items) {
    if (item.subChildren?.length) {
      const matches =
        pathname === item.to ||
        pathname.startsWith(item.to + '/') ||
        item.subChildren.some((sc) => pathname === sc.to || pathname.startsWith(sc.to + '/'));
      if (matches) set.add(item.to);
    }
  }
  return set;
}

function SubSidebar({ children: items }: { children: GnbChild[] }) {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState<Set<string>>(() => computeAutoExpanded(items, pathname));

  useEffect(() => {
    const auto = computeAutoExpanded(items, pathname);
    setExpanded((prev) => {
      const next = new Set(prev);
      let changed = false;
      for (const k of auto) {
        if (!next.has(k)) {
          next.add(k);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [pathname, items]);

  const toggle = (key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const hasSections = items.some((item) => item.section);

  return (
    <aside className="fixed top-[100px] left-0 bottom-0 z-40 w-52 border-r border-white/[0.06] bg-[#000C17]/90 backdrop-blur-md overflow-y-auto flex flex-col">
      <nav className="py-3 px-2 space-y-0.5 flex-1">
        {items.map((item, idx) => {
          const showSection = hasSections && item.section && (idx === 0 || items[idx - 1]?.section !== item.section);

          const node = item.subChildren?.length ? (
            <div className="space-y-0.5">
              <ExpandableSidebarLink item={item} expanded={expanded.has(item.to)} onToggle={() => toggle(item.to)} />
              {expanded.has(item.to) && item.subChildren.map((sub) => <SidebarLink key={sub.to} item={sub} indent />)}
            </div>
          ) : (
            <SidebarLink item={item} />
          );

          return (
            <div key={item.to}>
              {showSection && (
                <div
                  className={cn(
                    'px-3 pb-1 text-xs font-medium tracking-wider text-slate-300 uppercase select-none',
                    idx > 0 && 'pt-4',
                  )}
                >
                  {item.section}
                </div>
              )}
              {node}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}


/* ────────────────────────────────────────────────────────────────── */
/*  AppLayout                                                        */
/* ────────────────────────────────────────────────────────────────── */

// /monitoring은 사이드바 노출 대상으로 전환(통합기획 doc 04 §1) — 지도는 콘텐츠 영역 안에 fixed 오프셋으로 렌더
const FULLSCREEN_MAP_PATHS: string[] = []; // DT 는 외부(TerraWatt) 링크로 대체
// EDATA 경로(/carbon·/e-data·/e-data/inventory)는 표준 사이드바 레이아웃 편입 — embed는 콘텐츠 영역 안에서 렌더
const IFRAME_PATHS: string[] = []; // vpp iframe 폐기(doc 19 완전 통합) — 네이티브 라우트 전환 완료

const LEASE_CONTRACT_TYPES = new Set(['LEASE', 'SAVINGS_SHARE', 'FIXED_RENT']);
// 온사이트(구 Lease) 계약 메뉴 경로 — 섹션명이 '직접 PPA'로 통합되어 경로로 판별
const ONSITE_PATH_RE = /^\/(platform\/)?lease\//;

function isOnsiteChild(c: GnbChild): boolean {
  return ONSITE_PATH_RE.test(c.to) || (c.to.startsWith('/generator/ppa/revenue/') && !c.to.includes('/direct/'));
}

// RE100 기둥 '자가발전·PPA' 섹션에서 계약유형별 노출 제어.
// 온사이트(구 Lease) 항목은 온사이트 계약 보유 시만, 직접 PPA 전용 항목은 직접 계약 보유 시만.
// 공통·컨설팅·전기사용자 항목은 항상 노출.
const DIRECT_ONLY_PATH_RE =
  /^\/(ppa\/(status|billing|documents)|platform\/ppa\/(status|billing|documents)|generator\/ppa\/direct)/;
function filterChildrenByContractType(children: GnbChild[], hasLease: boolean, hasDirect: boolean): GnbChild[] {
  return children.filter((c) => {
    if (isOnsiteChild(c)) return hasLease;
    if (DIRECT_ONLY_PATH_RE.test(c.to)) return hasDirect;
    return true;
  });
}

function PageTransition({ children, pathname }: { children: React.ReactNode; pathname: string }) {
  const [visible, setVisible] = useState(false);
  const prevPath = useRef(pathname);

  useEffect(() => {
    if (prevPath.current !== pathname) {
      setVisible(false);
      prevPath.current = pathname;
    }
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, [pathname]);

  return (
    <div className={cn('transition-opacity duration-300 ease-out', visible ? 'opacity-100' : 'opacity-0')}>
      {children}
    </div>
  );
}

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const overrideVal = usePersonaOverride((s) => s.override);
  const persona = overrideVal ?? getPersona(user);

  const { data: meData } = useMe();
  const markAuthenticated = useAuthStore((s) => s.markAuthenticated);
  useEffect(() => {
    if (meData) {
      markAuthenticated();
      if (!user || user.id !== meData.id) {
        setUser(meData);
      }
    }
  }, [meData, user, setUser, markAuthenticated]);

  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);

  // POC 인증 가드 — localStorage 복원 후 로그인 정보가 없으면 /login 으로 이동 (middleware 대체)
  const authHydrated = useAuthStore((s) => s.hydrated);
  const router = useRouter();
  useEffect(() => {
    if (authHydrated && !user) router.replace('/login');
  }, [authHydrated, user, router]);

  // Auto-complete onboarding & asset registration for all personas on login
  useEffect(() => {
    if (!user) return;
    const onboarding = useOnboardingStore.getState();
    const asset = useAssetStore.getState();
    onboarding.hydrate();
    asset.hydrate();
    const personas: Array<'generator' | 'consumer' | 'consultant' | 'admin' | 'spc'> = [
      'generator',
      'consumer',
      'consultant',
      'admin',
      'spc',
    ];
    for (const p of personas) {
      if (!onboarding.isCompleted(p)) onboarding.complete(p);
      if (!asset.isRegistered(p)) asset.register(p);
    }
  }, [user]);

  const { data: contractsData } = usePpaContracts();
  const { data: leaseData } = useVolumeContracts();
  const { hasLease, hasDirect } = useMemo(() => {
    const ppaContracts = (contractsData as any)?.content ?? [];
    const leaseContracts = (leaseData as any)?.content ?? (Array.isArray(leaseData) ? leaseData : []);
    const activeLeases = leaseContracts.filter((c: any) => c.status === 'ACTIVE');
    const activePpa = ppaContracts.filter((c: any) => c.status !== 'TERMINATED' && c.status !== 'CANCELLED');
    if (activePpa.length === 0 && activeLeases.length === 0) return { hasLease: true, hasDirect: true };
    let lease = activeLeases.length > 0;
    let direct = false;
    for (const c of activePpa) {
      if (LEASE_CONTRACT_TYPES.has(c.contractType)) lease = true;
      else direct = true;
    }
    return { hasLease: lease, hasDirect: direct };
  }, [contractsData, leaseData]);

  const { hasPlants: generatorHasPlants } = useMyPlantIds();
  const { data: myMenuCodes } = useMyMenus();
  const allowedMenus = useMemo(() => {
    if (!myMenuCodes || myMenuCodes.length === 0) return null;
    return new Set(myMenuCodes);
  }, [myMenuCodes]);
  // 계약 전 기업 — 가입만 하고 계약한 적이 없으면 계약으로 가는 길만 연다(lib/pre-contract). 관리자는 해당 없음.
  // 전력거래 저장소를 브라우저 저장에서 되살린 뒤에 판단한다 — 화면에서 새로 승인된 계약이 되살아나기 전에 막지 않게
  const [tradeReady, setTradeReady] = useState(false);
  useEffect(() => {
    void Promise.resolve(useTradingPocStore.persist.rehydrate()).then(() => setTradeReady(true));
  }, []);
  const tradeContracts = useTradingPocStore((s) => s.contracts);
  const preContract = persona !== 'admin' && tradeReady && !!user && !hasEverContracted(tradeContracts, user.companyId);
  useEffect(() => {
    // 주소로 직접 들어와도 계약 뒤의 화면은 볼 수 없다 — 처음 화면(컨설팅 홈)으로
    if (preContract && !isPreContractPath(pathname)) router.replace(PRE_CONTRACT_HOME);
  }, [preContract, pathname, router]);

  const visibleItems = useMemo(() => {
    let items = filterByPersona(GNB_ITEMS, persona);
    items = filterByMenuPermission(items, allowedMenus);
    if (persona === 'generator' && !generatorHasPlants) {
      items = items.filter((item) => item.label !== '통합관제');
    }
    // 계약 전 기업 — 위 메뉴는 RE100 · 설정만(통합관제 · E-데이터마켓은 메뉴에서 빠진다), RE100 을 누르면 컨설팅 홈으로
    if (preContract) {
      items = items
        .filter((item) => item.menuCode === 'RE100' || item.to === '/org')
        .map((item) => (item.menuCode === 'RE100' ? { ...item, toByPersona: { ...item.toByPersona, [persona]: PRE_CONTRACT_HOME } } : item));
    }
    return items;
  }, [persona, generatorHasPlants, allowedMenus, preContract]);
  const activeGnb = useMemo(
    () => findActiveGnbItem(pathname, visibleItems, persona),
    [pathname, visibleItems, persona],
  );
  const isAgencyAffiliated = persona === 'consultant' && !!user?.agencyId;
  const rawResolvedChildren = activeGnb ? resolveChildren(activeGnb, persona, { isAgencyAffiliated }) : undefined;
  // 자식 레벨 권한 필터 — menuCode 있는 항목은 depth1 권한(role_menus) 보유 시에만 노출 (빈 권한 집합=전체 허용은 기둥 필터와 동일 규칙)
  const resolvedChildren = useMemo(
    () => rawResolvedChildren?.filter((c) => !c.menuCode || !allowedMenus || allowedMenus.has(c.menuCode)),
    [rawResolvedChildren, allowedMenus],
  );
  const { data: consultationsData } = useConsultations(undefined, {
    enabled: persona === 'consultant',
  });
  const pendingRequestCount = useMemo(() => {
    if (persona !== 'consultant') return 0;
    const list = (consultationsData as any)?.content ?? [];
    return list.filter((c: any) => c.status === 'APPLIED' && !c.consultantId).length;
  }, [consultationsData, persona]);
  // 변경·해지 신규(REQUESTED) 건수 — LNB 알림 뱃지 (회사 스코프 자동)
  const { data: changesData } = useAllContractChanges();
  const pendingChangeCount = useMemo(() => {
    const list = ((changesData as any) ?? []) as any[];
    return (Array.isArray(list) ? list : []).filter((c) => c.status === 'REQUESTED').length;
  }, [changesData]);
  const activeChildren = useMemo(() => {
    if (!resolvedChildren) return undefined;
    const isTradingGnb = activeGnb?.menuCode === 'RE100';
    let children = resolvedChildren;
    if (isTradingGnb && persona !== 'admin') {
      children = filterChildrenByContractType(children, hasLease, hasDirect);
    }
    // 계약 전 기업 — 왼쪽 메뉴도 계약 전에 열리는 것만(거래 신청 · 거래 이력 · 컨설팅 · 무료진단 · 교육)
    if (preContract) children = children.filter((ch) => PRE_CONTRACT_MENU.has(ch.to));
    if (persona === 'consultant' && pendingRequestCount > 0) {
      children = children.map((c) =>
        c.to === '/consulting/consulting-requests' ? { ...c, badge: pendingRequestCount } : c,
      );
    }
    // 관리자 쪽은 역할 · 권한의 메뉴 권한(조회)이 없는 메뉴를 숨긴다 — 관리자 역할은 전부(최고 관리자 따로 없음, 2026-11-24)
    if (persona === 'admin') {
      const roles = user?.roles ?? [];
      children = children.filter((c) => canReadMenuPath(roles, c.to));
    }
    if (pendingChangeCount > 0) {
      children = children.map((c) => (c.to === '/platform/trading/approvals' ? { ...c, badge: pendingChangeCount } : c));
    }
    return children;
  }, [resolvedChildren, activeGnb, hasLease, hasDirect, persona, pendingRequestCount, pendingChangeCount, user?.roles, preContract]);
  const hasSidebar = !!activeChildren && activeChildren.length > 0;
  const isFullscreenMap = FULLSCREEN_MAP_PATHS.includes(pathname);
  const isIframe = IFRAME_PATHS.includes(pathname);

  // 기업 계정은 계약 이력을 확인한 뒤에 그린다 — 계약 전 기업에게 막힌 화면이 잠깐이라도 보이지 않게
  const waitingTrade = persona !== 'admin' && !tradeReady;
  const blockedHere = preContract && !isPreContractPath(pathname);
  if (!hydrated || !authHydrated || !user || waitingTrade || blockedHere) {
    return <div className="min-h-screen app-backdrop" />;
  }

  return (
    <div className="min-h-screen app-backdrop">
      <GnbBar activeGnbTo={activeGnb?.to ?? null} items={visibleItems} persona={persona} isMapMode={isFullscreenMap} />

      {hasSidebar && !isFullscreenMap && !isIframe && <SubSidebar>{activeChildren!}</SubSidebar>}

      <div
        className={cn(
          '',
          isFullscreenMap ? 'pt-0' : 'pt-[100px]',
          hasSidebar && !isFullscreenMap && !isIframe ? 'pl-52' : '',
        )}
      >
        <PageTransition pathname={pathname}>
          {isFullscreenMap ? (
            children
          ) : isIframe ? (
            <div className="p-6 max-w-7xl mx-auto">{children}</div>
          ) : (
            <main className="p-6 max-w-7xl mx-auto">{children}</main>
          )}
        </PageTransition>
      </div>

      {/* 헤더 높이 100px 아래로 */}
      <ToastContainer top="top-[116px]" />
    </div>
  );
}


// 알림 클릭 목적지 — 페르소나별로 올바른 화면으로 라우팅한다.
// (백엔드 link 포맷 "/{linkType}/{linkId}" — trading-request/trading-match/ppa-contract/ppa-contract-change 등)
function getNotifLink(n: { type: string; link?: string }, persona: Persona): string | null {
  const isSpcLike = persona === 'spc' || persona === 'admin';
  const isGen = persona === 'generator' || persona === 'consumer'; // 기업 계정은 같은 전력거래 메뉴
  // 페르소나별 거래/계약 목적지
  const tradeList = isSpcLike ? '/platform/trading/history' : isGen ? '/generator/trading/history' : '/ppa/trading';
  const dealOrTrading = (_id: string) => tradeList;
  const myContracts = isSpcLike ? '/platform/ppa/contracts' : isGen ? '/generator/ppa/contracts' : '/ppa/contracts';
  const changes = isSpcLike ? '/platform/trading/changes' : isGen ? '/generator/trading/changes' : myContracts;
  const settlement = isSpcLike ? '/platform/ppa/billing/tax-invoice' : isGen ? '/generator/ppa/direct/revenue/tax-invoice' : '/ppa/billing/settlement';

  // 알림 항목표에 있는 알림은 항목표의 '클릭 시 이동'대로(계정별 메뉴 주소) — src/lib/notification-catalog.ts notifPathOf
  if (NOTIFICATION_CATALOG.some((e) => e.key === n.type)) {
    const base = notifPathOf(n.type, isSpcLike ? 'admin' : isGen ? 'generator' : 'consumer');
    // 그 건의 상세로 — 알림에 실린 건(/view?id= · ?company= 등)을 목록 주소 뒤에 붙인다
    return base && n.link && /^(\/view)?\?/.test(n.link) ? base + n.link : base;
  }

  if (n.link) {
    const m = n.link.match(/^\/([a-z-]+)\/(\d+)$/);
    const type = m?.[1];
    const id = m?.[2];
    if (type && id) {
      switch (type) {
        case 'trading-request':
          return dealOrTrading(id); // linkId=requestId → 당사자는 거래 상세
        case 'trading-match':
          return tradeList; // linkId=matchId(거래상세 키는 requestId) → 페르소나 거래 목록
        case 'ppa-contract':
          return myContracts;
        case 'ppa-contract-change':
          return changes; // 변경·해지 — 관리자는 거래 승인, 발전사업자는 내 계약
        case 'contract':
          return isSpcLike ? '/platform/ppa/status' : myContracts;
        case 'consultation':
        case 'consultation-report':
        case 'consultation-schedule':
          return '/consulting';
        case 'anomaly':
          return '/monitoring/anomalies';
        case 'lease-contract':
        case 'lease-request':
          return isSpcLike ? '/platform/lease/dashboard' : '/lease/dashboard';
        case 'diagnosis':
          return '/consulting/diagnosis';
        case 'onboarding':
        case 'onboarding-step':
          return '/platform/onboarding';
        case 'proposal':
          return '/consultant/proposals';
      }
    }
    return n.link;
  }
  // link 필드가 없는 알림 — 타입 prefix 폴백 (거래/계약은 페르소나 인지)
  const t = n.type;
  // 알림 항목표(2026-11-09, src/lib/notification-catalog.ts) — link 가 없을 때 종류 키로
  if (t === 'RTU_POWER_OFF' || t === 'TYPHOON_WARNING') return '/monitoring/anomalies'; // 이상 감지 목록으로 들어오는 사건
  if (t.startsWith('SAFETY_') || t.startsWith('PREDICTIVE_')) return '/monitoring/anomalies'; // 통합관제 알림은 모두 이상감지 관리로(2026-11-23 사용자)
  if (t === 'SIGNUP_MEMBER') return isSpcLike ? '/platform/users' : null;
  if (t === 'SIGNUP_COMPANY' || t === 'COMPANY_CHANGE') return isSpcLike ? '/platform/companies' : null;
  if (t === 'DOCUMENT') return '/platform/ppa/documents';
  if (t === 'EDATA_CONSENT') return '/e-data/catalog';
  if (t === 'EDATA_PAYMENT_FAILED') return '/org';
  if (t === 'EDATA_SETTLEMENT' || t === 'EDATA_PAYOUT') return '/e-data/trading/settlement';
  if (t.startsWith('EDATA_API')) return '/e-data/api-hub';
  if (t.startsWith('EDATA')) return '/e-data/trading';
  if (t === 'INVOICE' || t === 'INVOICE_DUE' || t === 'TAX_INVOICE') return settlement;
  if (t.startsWith('ANOMALY') || t.startsWith('DETECTION') || t.startsWith('OPERATOR') || t === 'SUPPLY_DEMAND_ALERT')
    return '/monitoring/anomalies';
  if (/^(PPA|SELF)_CONTRACT_(CHANGE|TERMINATION)/.test(t) || t.startsWith('PPA_GENERATOR_APPROVAL')) return changes;
  if (t === 'CONTRACT_SIGNED' || t.startsWith('PPA_CONTRACT'))
    return myContracts;
  if (t.startsWith('SETTLEMENT') || t === 'INVOICE_ISSUED' || t === 'INVOICE_PAID') return settlement;
  if (t.startsWith('TRADING') || t.startsWith('MATCH')) return tradeList;
  if (
    t.startsWith('CONSULTATION') ||
    t.startsWith('CONSULTANT') ||
    t.startsWith('PROPOSAL') ||
    t.startsWith('REPORT') ||
    t.startsWith('MILESTONE') ||
    t.startsWith('SCHEDULE') ||
    t.startsWith('CONSULTING') ||
    t === 'REVIEW_CREATED' ||
    t === 'CHAT_MESSAGE_SENT' ||
    t === 'SURVEY_SUBMITTED' ||
    t === 'REFERRAL_CREATED'
  )
    return '/consulting';
  if (t.startsWith('LEASE')) return isSpcLike ? '/platform/lease/dashboard' : '/lease/dashboard';
  if (t.startsWith('ONBOARDING')) return '/platform/onboarding';
  return null;
}


function NotificationBell() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const overrideVal = usePersonaOverride((s) => s.override);
  const persona = overrideVal ?? getPersona(user);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const unreadQuery = useUnreadCount();
  const unread = (unreadQuery.data as number) ?? 0;
  const listQuery = useNotifications({ size: 200 });
  // 읽음·안 읽음 모두 노출(안 읽음은 강조 표시). 최대 5개 높이까지 보이고 이후 스크롤.
  const items: any[] = (listQuery.data as any)?.content ?? [];
  const markRead = useMarkRead();
  const markAllRead = useMarkAllRead();

  useWebSocketNotifications();

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleClick = (n: any) => {
    if (!n.isRead) markRead.mutate(n.id);
    const link = getNotifLink(n, persona);
    if (link) {
      setOpen(false);
      router.push(link);
    }
  };

  return (
    <div ref={ref} className="relative">
      <button
        className="relative rounded-lg p-2.5 text-white/50 hover:bg-white/[0.06] hover:text-white transition-all duration-150 active:scale-90"
        aria-label="알림"
        onClick={() => setOpen(!open)}
      >
        <Bell size={18} className={cn(unread > 0 && 'animate-wiggle')} />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1 text-xs font-bold text-white animate-fadeIn">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-96 rounded-xl border border-white/15 bg-[#111c2e] shadow-2xl shadow-black/60 ring-1 ring-black/40 z-50 overflow-hidden animate-slideDown">
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
            <span className="text-sm font-semibold text-white">알림</span>
            {unread > 0 && (
              <button className="text-xs text-sky-400 hover:text-sky-300" onClick={() => markAllRead.mutate()}>
                모두 읽음
              </button>
            )}
          </div>
          <div className="max-h-[280px] overflow-y-auto divide-y divide-white/[0.04]">
            {items.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500">알림이 없습니다</div>
            ) : (
              items.map((n: any) => {
                const link = getNotifLink(n, persona);
                return (
                  <button
                    key={n.id}
                    className={cn(
                      'w-full text-left px-4 py-3 hover:bg-white/[0.03] transition-colors',
                      !n.isRead && 'bg-sky-500/[0.04]',
                      link && 'cursor-pointer',
                    )}
                    onClick={() => handleClick(n)}
                    title={notifLabelOf(n.type)}
                  >
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-white truncate flex-1">{n.title}</p>
                      {!n.isRead && <span className="h-2 w-2 rounded-full bg-sky-400 shrink-0" />}
                    </div>
                    {n.message && <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">{n.message}</p>}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
