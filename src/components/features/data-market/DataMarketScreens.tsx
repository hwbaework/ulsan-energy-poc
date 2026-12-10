'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  RotateCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { StatCard, StatsGrid } from '@/components/features/StatCard';
import { SectionCard } from '@/components/features/SectionCard';
import {
  DataTable,
  type Column,
  TABLE,
  TABLE_HEAD_ROW,
  TABLE_TH,
  TABLE_ROW,
  TABLE_TD,
} from '@/components/features/DataList';
import { cn } from '@/lib/utils';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { BackButton } from '@/components/layout/PageTitle';
import { Badge } from '@/components/ui/Badge/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox/Checkbox';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Toggle } from '@/components/ui/Toggle';
import { StatusPill } from '@/components/ui/Design';
import { RmsBarChart, RmsLineChart } from '@/components/ui/Chart';
import { getPersona } from '@/lib/persona';
import { useAuthStore } from '@/stores/useAuthStore';
import { chargeBilling } from '@/lib/toss-billing';
import { cardText, cardsOf, localNow, useBillingStore, useHydrateBilling } from '@/stores/useBillingStore';
import { useIsCompanyAdmin } from '@/hooks/org/useCompanyRole';
import { useToastStore } from '@/stores/useToastStore';
import { useHydrateSettleAccount, useSettleAccountStore } from '@/stores/useSettleAccountStore';
import {
  DATA_INTERVAL,
  itemsOf,
  DM_FEE_RATE,
  dmSellers,
  DM_TODAY,
  THIS_MONTH,
  billedIn,
  dailyOf,
  dataMonths,
  daySheetOf,
  hourSheetOf,
  hourlyCsvOf,
  summaryOf,
  UNIT_LABEL,
  type SheetUnit,
  isActive,
  isEnding,
  endOf,
  monthEndOf,
  monthsUntilNow,
  payDateOf,
  productsOf,
  settleRows,
  sheetOf,
  daysBetween,
  usageDays,
  usageIn,
  usageOf,
  useDataMarketStore,
  useHydrateDataMarket,
  type DataSheet,
  type DataTrade,
  type Dataset,
  type SettleRow,
} from '@/stores/useDataMarketStore';

/* ── 공통 ── */
const won = (n: number) => `₩${n.toLocaleString('ko-KR')}`;
const day = (iso?: string) => (iso ? iso.slice(0, 10) : '');
/** 얼마 전인지 — Mapbox 'Last modified'처럼. 금일 · 작일 · n일 전 · n개월 전 · n년 전 */
const ago = (iso: string) => {
  const d = Math.floor((Date.now() - new Date(`${iso.slice(0, 10)}T00:00:00`).getTime()) / 86_400_000);
  if (d <= 0) return '금일';
  if (d === 1) return '작일';
  if (d < 30) return `${d}일 전`;
  if (d < 365) return `${Math.floor(d / 30)}개월 전`;
  return `${Math.floor(d / 365)}년 전`;
};
const priceText = (d: Pick<Dataset, 'priceType' | 'price'>) =>
  d.priceType === 'MONTHLY' ? `${won(d.price)}/월` : won(d.price);
const periodText = (d: Pick<Dataset, 'periodFrom' | 'periodTo'>) => `${d.periodFrom} ~ ${d.periodTo}`;
const cell = (v: ReactNode, cls = 'text-slate-300') => <span className={`whitespace-nowrap text-sm ${cls}`}>{v}</span>;
const num = (v: ReactNode) => <span className="whitespace-nowrap text-sm tabular-nums text-slate-300">{v}</span>;
const strong = (v: ReactNode) => (
  <span className="whitespace-nowrap text-sm font-medium tabular-nums text-white">{v}</span>
);
// 손으로 그리던 화살표 칸은 뺐다 — 끝의 > 는 DataTable 의 rowLink 가 그린다(같이 두면 화살표가 둘, 2026-11-25 사용자)
const CATALOG = '/e-data/catalog';
const CONSENT = `${CATALOG}/consent`;
const API_HUB = '/e-data/api-hub';
const TRADING = '/e-data/trading';
const endpointOf = (d: Pick<Dataset, 'sellerId'>) => `/api/v1/solar-generation/${d.sellerId}`;
/** 제공 방식 — 모든 데이터가 같다 */
const DELIVERY = 'API · CSV 다운로드';
const sumPrice = (xs: DataTrade[]) => xs.reduce((a, t) => a + t.price, 0);

/** 화면 제목 — E-데이터마켓 › 데이터 마켓플레이스 › 화면 */
function Header({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[
          { label: 'E-데이터마켓', path: '/e-data/inventory' },
          { label: '데이터 마켓플레이스' },
          { label: title },
        ]}
      />
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-white">{title}</h1>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

function Info({ label, value, className }: { label: string; value?: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <p className="mb-1 text-sm text-slate-400">{label}</p>
      <p className="break-words text-base text-white">{value === undefined || value === '' ? ' ' : value}</p>
    </div>
  );
}

/** 역할 — 관리자(플랫폼)는 전체, 발전사업자 · 전기사용자는 자기 것 */
function useDataRole() {
  useHydrateDataMarket();
  const user = useAuthStore((s) => s.user);
  const persona = getPersona(user);
  const isAdmin = persona === 'admin';
  const companyId = user?.companyId ?? 0;
  const companyName = user?.companyName ?? '';
  const consents = useDataMarketStore((s) => s.consents);
  const tradesAll = useDataMarketStore((s) => s.trades);
  /** 상품 전체(공개 안 된 것 포함) — 동의에서 만들어진다 */
  const products = useMemo(() => productsOf(consents), [consents]);
  /** 내 데이터를 산 거래(관리자는 전체) */
  const sold = useMemo(
    () => (isAdmin ? tradesAll : tradesAll.filter((t) => t.sellerCompanyId === companyId)),
    [isAdmin, tradesAll, companyId],
  );
  /** 내가 산 거래(관리자는 전체) */
  const bought = useMemo(
    () => (isAdmin ? tradesAll : tradesAll.filter((t) => t.buyerCompanyId === companyId)),
    [isAdmin, tradesAll, companyId],
  );
  /** 판매할 데이터가 있는 기업 */
  const isSeller = !isAdmin && dmSellers().some((c) => (c.companyId ?? c.id) === companyId);
  return { isAdmin, isSeller, companyId, companyName, products, tradesAll, sold, bought };
}

/** 호출 기간 — 시작일 ~ 종료일을 직접 고른다. 처음엔 최근 30일 */
function useRange() {
  const [from, setFrom] = useState(() => usageDays()[0] ?? DM_TODAY);
  const [to, setTo] = useState(DM_TODAY);
  const days = useMemo(() => daysBetween(from, to), [from, to]);
  return { from, to, setFrom, setTo, days };
}
type Range = ReturnType<typeof useRange>;

function RangePicker({ r }: { r: Range }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-slate-400">기간</span>
      <div className="w-40">
        <Input type="date" value={r.from} max={r.to} onChange={(e) => e.target.value && r.setFrom(e.target.value)} />
      </div>
      <span className="text-slate-500">~</span>
      <div className="w-40">
        <Input
          type="date"
          value={r.to}
          min={r.from}
          max={DM_TODAY}
          onChange={(e) => e.target.value && r.setTo(e.target.value)}
        />
      </div>
    </div>
  );
}

/** 사용량 카드 — API 허브 · API 상세 · 거래 현황 상세 같은 모양
 *  카드 오른쪽 위에 기간 · 고르기(전체 / 하나씩), 왼쪽에 호출 수(회), 오른쪽에 날마다 그래프 */
function UsageCard({
  range,
  groups,
  allLabel,
  mine,
  value,
  onChange,
  totalLabel = '전체 호출',
}: {
  range: Range;
  groups: { key: string; label: string; trades: DataTrade[] }[];
  /** '전체' 고르기 이름 — 없으면 전체 없이 그룹(기업)마다만 */
  allLabel?: string;
  /** 내 토큰 — 있으면 '내 호출'도 보인다 */
  mine?: DataTrade[];
  /** 위 표에서 줄을 눌러 고를 때 — 없으면 카드 안 셀렉트만 */
  value?: string;
  onChange?: (key: string) => void;
  /** 큰 숫자 이름 — 기본 '전체 호출', 사는 기업 허브는 '내 호출' */
  totalLabel?: string;
}) {
  const [own, setOwn] = useState('');
  const picked = value ?? own;
  // 전체가 없으면 고른 게 없을 때 첫 그룹
  const which = allLabel === undefined && !groups.some((g) => g.key === picked) ? (groups[0]?.key ?? '') : picked;
  const setWhich = onChange ?? setOwn;
  const trades = groups.filter((g) => !which || g.key === which).flatMap((g) => g.trades);
  const my = mine ? trades.filter((t) => mine.some((m) => m.id === t.id)) : undefined;
  const chart = range.days.map((x) => ({
    day: x.slice(5),
    전체: trades.reduce((a, t) => a + usageOf(t, x), 0),
    ...(my ? { 내호출: my.reduce((a, t) => a + usageOf(t, x), 0) } : {}),
  }));
  const all = chart.reduce((a, x) => a + x.전체, 0);
  const mineCalls = my ? my.reduce((a, t) => a + usageIn(t, range.days), 0) : 0;
  const big = (n: number) => (
    <p className="mt-1 text-3xl font-bold tabular-nums text-white">
      {n.toLocaleString('ko-KR')}
      <span className="ml-1 text-2xl font-semibold text-slate-300">회</span>
    </p>
  );
  return (
    <SectionCard
      title={`사용량 · ${groups.find((g) => g.key === which)?.label ?? allLabel ?? ''}`}
      actions={
        <div className="flex flex-wrap items-center justify-end gap-3">
          <RangePicker r={range} />
          <div className="w-60">
            <Select
              options={[...(allLabel !== undefined ? [{ value: '', label: allLabel }] : []), ...groups.map((g) => ({ value: g.key, label: g.label }))]}
              value={which}
              onChange={(e) => setWhich(e.target.value)}
            />
          </div>
        </div>
      }
    >
      <div className="grid items-center gap-6 lg:grid-cols-4">
        <div className="space-y-5">
          <div>
            <p className="text-sm text-slate-400">{totalLabel}</p>
            {big(all)}
          </div>
          {my && (
            <div>
              <p className="text-sm text-slate-400">내 호출</p>
              {big(mineCalls)}
            </div>
          )}
        </div>
        <div className="lg:col-span-3">
          <RmsLineChart
            data={chart}
            xKey="day"
            lines={[{ key: '전체', name: totalLabel }, ...(my ? [{ key: '내호출', name: '내 호출' }] : [])]}
            height={240}
          />
        </div>
      </div>
    </SectionCard>
  );
}

/** 데이터 표 — 월 · 날 · 시간 줄. 첫 칸 말고는 숫자 */
function SheetTable({ sheet }: { sheet: DataSheet }) {
  return (
    <div className="overflow-x-auto">
      <table className={TABLE}>
        <thead>
          <tr className={TABLE_HEAD_ROW}>
            {sheet.columns.map((c, i) => (
              <th key={c.key} className={cn(TABLE_TH, i && 'text-right')}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sheet.rows.map((r) => (
            <tr key={String(r.month ?? r.date ?? r.at)} className={cn(TABLE_ROW, 'last:border-0')}>
              {sheet.columns.map((c, i) => (
                <td
                  key={c.key}
                  className={cn(
                    TABLE_TD,
                    'whitespace-nowrap tabular-nums',
                    i && 'text-right',
                    c.strong && 'font-semibold',
                  )}
                >
                  {r[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ══ 3.3.1 데이터 등록/신청 — 목록 카드(SectionCard) 안에 기업별 태양광 발전량 카드. 검색 · 판매 동의는 카드 헤더 ══ */

/** 데이터 카드 — 종류 · 이름 · 내용 · 제공 기업 · 수집 주기 · 이용 기업 · 가격 */
function DatasetCard({
  d,
  users,
  mine,
  using,
  showConsent,
  onClick,
}: {
  d: Dataset;
  users: number;
  /** 내가 판매 동의한 데이터 */
  mine: boolean;
  /** 내가 신청해서 쓰고 있는 데이터 */
  using: boolean;
  /** 관리자 — 판매 동의 여부를 카드에 표시(판매 중 / 동의 안 함, 거래 현황과 같은 말) */
  showConsent?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex flex-col rounded-xl bg-white/[0.03] p-5 text-left ring-1 ring-white/[0.06] transition-colors hover:bg-white/[0.05] hover:ring-primary/40"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <Badge>{d.kind}</Badge>
        <span className="flex items-center gap-1.5">
          {/* 판매 중지 예약 — 금월 말일까지 판매, 새 신청은 받지 않는다 */}
          {d.endsAt && <StatusPill tone="warning" label={`종료 예정 ${d.endsAt}`} />}
          {mine ? (
            <Badge variant="primary">내 데이터</Badge>
          ) : using ? (
            <StatusPill tone="normal" label="이용 중" />
          ) : showConsent && !d.endsAt ? (
            <StatusPill tone={d.onSale ? 'normal' : 'muted'} label={d.onSale ? '판매 중' : '동의 안 함'} />
          ) : null}
        </span>
      </div>
      <h3 className="mb-1 line-clamp-1 text-base font-semibold text-white group-hover:text-primary">{d.name}</h3>
      <p className="mb-1 flex-1 text-sm text-slate-300">설비 용량 {summaryOf(d)?.kwText}</p>
      <p className="mb-4 text-sm text-slate-400">
        {d.ownerCompanyName} <span className="text-slate-600">·</span> {DATA_INTERVAL}
      </p>
      <div className="flex items-center justify-between border-t border-white/[0.06] pt-3">
        <span className="text-sm text-slate-400">이용 {users}건</span>
        <span className="text-base font-semibold tabular-nums text-white">{priceText(d)}</span>
      </div>
    </button>
  );
}

export function DataCatalogScreen() {
  const router = useRouter();
  const role = useDataRole();
  const [q, setQ] = useState('');

  // 관리자는 전부(판매 동의한 것 · 안 한 것) — 어느 기업이 동의했는지 한눈에 본다. 기업 계정은 판매 동의한 것만(2026-11-16 사용자)
  const shown = useMemo(() => role.products.filter((d) => role.isAdmin || d.onSale), [role.products, role.isAdmin]);
  const usersOf = (id: number) => role.tradesAll.filter((t) => t.datasetId === id && isActive(t)).length;
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return shown
      .filter((d) => !s || [d.name, d.description, d.ownerCompanyName].some((v) => v.toLowerCase().includes(s)))
      // 판매 동의한 것 먼저(최근 동의 순), 동의 안 한 것은 뒤로
      .sort((a, b) => Number(b.onSale) - Number(a.onSale) || (b.consentedAt ?? '').localeCompare(a.consentedAt ?? ''));
  }, [shown, q]);

  return (
    <div className="space-y-6">
      <Header title="데이터 등록/신청" />

      <SectionCard
        title={`데이터 목록 (${list.length})`}
        actions={
          /* /guide 표기 규칙: 헤더 actions 순서는 필터 → 검색 → 등록(판매 동의) */
          <div className="flex flex-wrap items-center justify-end gap-3">
            <div className="relative w-64">
              <Search
                size={14}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="기업 검색" className="pl-8" />
            </div>
            {role.isSeller && (
              <Button onClick={() => router.push(CONSENT)}>
                <ShieldCheck size={14} className="mr-1" /> 판매 동의
              </Button>
            )}
          </div>
        }
      >
        {list.length === 0 ? (
          <p className="py-12 text-center text-base text-slate-400">데이터 없음</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {list.map((d) => (
              <DatasetCard
                key={d.id}
                d={d}
                users={usersOf(d.id)}
                mine={d.ownerCompanyId === role.companyId}
                using={!role.isAdmin && role.bought.some((t) => t.datasetId === d.id && isActive(t))}
                showConsent={role.isAdmin}
                onClick={() => router.push(`${CATALOG}/view?id=${d.id}`)}
              />
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}

/* ══ 판매 동의 — 동의 = 등록. ① 데이터 확인 → ② 공개 조건 동의 → ③ 공개. 끄면 판매 중지 ══ */

const CONSENT_STEPS = ['데이터 확인', '공개 조건', '공개'] as const;

function Steps({ at }: { at: number }) {
  return (
    <ol className="mb-6 flex items-center gap-3">
      {CONSENT_STEPS.map((label, i) => {
        const done = i < at;
        const now = i === at;
        return (
          <li key={label} className="flex items-center gap-3">
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold ${
                done
                  ? 'bg-primary text-white'
                  : now
                    ? 'bg-primary/20 text-primary ring-1 ring-primary'
                    : 'bg-white/[0.06] text-slate-500'
              }`}
            >
              {done ? <Check size={14} /> : i + 1}
            </span>
            <span className={`text-sm ${now ? 'font-semibold text-white' : 'text-slate-400'}`}>{label}</span>
            {i < CONSENT_STEPS.length - 1 && <span className="h-px w-8 bg-white/[0.12]" />}
          </li>
        );
      })}
    </ol>
  );
}

/** 공개 조건 — 동의하는 내용 그대로 */
const consentTerms = (d: Dataset): [string, string][] => [
  ['공개', '기업명과 함께 데이터 목록에 공개'],
  ['데이터', `${d.name} · ${DATA_INTERVAL} · ${periodText(d)}, 매일 갱신`],
  ['가격', priceText(d)],
  ['제공', DELIVERY],
  ['판매 중지', '언제든 판매 동의에서 끄기 · 금월 말일까지 판매, 이용 중인 기업도 그날까지 사용'],
];

function ConsentFlow({ d, onClose }: { d: Dataset; onClose: () => void }) {
  const router = useRouter();
  const setConsent = useDataMarketStore((s) => s.setConsent);
  const [step, setStep] = useState(0);
  const [agree, setAgree] = useState(false);
  // 공개되는 샘플 — 사는 쪽이 사기 전에 보는 것과 같은 최근 한 달 일별
  const sampleMonth = dataMonths(d.sellerId).at(-1);
  const sample = useMemo(
    () => (sampleMonth ? daySheetOf(d, sampleMonth).rows.map((r) => ({ x: String(r.date).slice(8), kwh: num1(r.kwh) })) : []),
    [d, sampleMonth],
  );

  const footer =
    step === 0 ? (
      <>
        <Button variant="cancel" onClick={onClose}>
          취소
        </Button>
        <Button onClick={() => setStep(1)}>다음</Button>
      </>
    ) : step === 1 ? (
      <>
        <Button variant="cancel" onClick={() => setStep(0)}>
          이전
        </Button>
        <Button
          disabled={!agree}
          onClick={() => {
            setConsent(d.sellerId, d.kind, true);
            setStep(2);
          }}
        >
          <ShieldCheck size={14} className="mr-1" /> 동의
        </Button>
      </>
    ) : (
      <>
        <Button variant="cancel" onClick={onClose}>
          닫기
        </Button>
        <Button onClick={() => router.push(CATALOG)}>데이터 목록</Button>
      </>
    );

  return (
    <Modal open onClose={onClose} title="판매 동의" size="xl" footer={footer}>
      <Steps at={step} />
      {step === 0 && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
            <Info label="데이터" value={d.name} />
            <Info label="설비 용량" value={summaryOf(d)?.kwText} />
            <Info label="데이터 항목" value={itemsOf(d)} />
            <Info label="수집 주기" value={DATA_INTERVAL} />
            <Info label="기간" value={periodText(d)} />
          </div>
          <div className="rounded-xl ring-1 ring-white/[0.06]">
            <p className="border-b border-white/[0.06] px-5 py-2.5 text-sm font-semibold text-white">
              공개 샘플 · 최근 한 달 일별{sampleMonth ? ` (${sampleMonth})` : ''}
            </p>
            {sample.length ? (
              <div className="p-4">
                <RmsBarChart data={sample} xKey="x" bars={[{ key: 'kwh', name: '발전량 (kWh)', color: '#F59E0B' }]} height={200} />
              </div>
            ) : (
              <p className="py-8 text-center text-sm text-slate-400">데이터 없음</p>
            )}
          </div>
        </div>
      )}
      {step === 1 && (
        <div className="space-y-4">
          <dl className="divide-y divide-white/[0.06] rounded-xl ring-1 ring-white/[0.06]">
            {consentTerms(d).map(([k, v]) => (
              <div key={k} className="grid grid-cols-[120px_1fr] gap-4 px-5 py-3">
                <dt className="text-sm text-slate-400">{k}</dt>
                <dd className="text-sm text-white">{v}</dd>
              </div>
            ))}
          </dl>
          <Checkbox label="위 조건으로 판매에 동의" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        </div>
      )}
      {step === 2 && (
        <div className="flex flex-col items-center gap-3 py-8">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/20 text-primary">
            <Check size={24} />
          </span>
          <p className="text-lg font-semibold text-white">{d.name} 공개</p>
          <p className="text-sm text-slate-400">
            {day(new Date().toISOString())} · {priceText(d)} · {DELIVERY}
          </p>
        </div>
      )}
    </Modal>
  );
}

export function DataConsentScreen() {
  const router = useRouter();
  const role = useDataRole();
  const setConsent = useDataMarketStore((s) => s.setConsent);
  const addToast = useToastStore((s) => s.add);
  const [flow, setFlow] = useState<Dataset | null>(null);
  const [stop, setStop] = useState<Dataset | null>(null);
  // 정산 계좌가 없으면 판매 동의 전에 등록부터 — 데이터를 쓴 금액이 들어갈 계좌가 있어야 한다(2026-12-10 사용자). 등록은 기업 정보 › 정산 계좌
  useHydrateSettleAccount();
  const hasSettleAccount = useSettleAccountStore((s) => !!s.accounts[role.companyId]);
  const [needAccount, setNeedAccount] = useState(false);
  const mine = role.products.filter((d) => d.ownerCompanyId === role.companyId);
  const usersOf = (id: number) => role.tradesAll.filter((t) => t.datasetId === id && isActive(t)).length;
  const usingOf = (id: number) => role.tradesAll.filter((t) => t.datasetId === id && isActive(t));
  const stopEnd = monthEndOf(DM_TODAY);
  const stopUsers = stop ? usingOf(stop.id) : [];

  const columns: Column<Dataset>[] = [
    { key: 'name', header: '데이터', render: (d) => cell(d.name, 'font-medium text-white') },
    { key: 'interval', header: '수집 주기', width: '100px', render: () => cell(DATA_INTERVAL) },
    { key: 'period', header: '기간', width: '170px', render: (d) => num(periodText(d)) },
    { key: 'price', header: '가격', width: '110px', render: (d) => num(priceText(d)) },
    { key: 'users', header: '이용', width: '80px', render: (d) => num(`${usersOf(d.id)}건`) },
    { key: 'at', header: '공개일', width: '120px', render: (d) => num(day(d.consentedAt)) },
    {
      key: 'sale',
      header: '판매',
      width: '130px',
      // 종료 예정이면 꺼진 토글 + 아래 종료일 — 말일 전에 다시 켜면 예약 취소
      render: (d) => (
        <span className="flex flex-col items-start gap-1" onClick={(e) => e.stopPropagation()}>
          <Toggle
            checked={d.onSale && !d.endsAt}
            onChange={(on) => {
              if (!on) return setStop(d);
              if (d.endsAt) {
                setConsent(d.sellerId, d.kind, true);
                addToast('success', `${d.name} 판매 중지 예약 취소`);
                return;
              }
              if (!hasSettleAccount) return setNeedAccount(true);
              setFlow(d);
            }}
          />
          {d.endsAt && <span className="whitespace-nowrap text-xs text-amber-400">종료 예정 {d.endsAt}</span>}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[
          { label: 'E-데이터마켓', path: '/e-data/inventory' },
          { label: '데이터 등록/신청', path: CATALOG },
          { label: '판매 동의' },
        ]}
      />
      <div className="flex items-center gap-3">
        <BackButton href={CATALOG} label="데이터 등록/신청으로" />
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-white">판매 동의</h1>
          <p className="mt-1 text-base text-slate-400">{role.companyName}</p>
        </div>
      </div>
      <SectionCard title={`내 데이터 (${mine.length})`} noPadding>
        <DataTable
          columns={columns}
          data={mine}
          rowKey={(d) => d.id}
          emptyMessage="판매할 데이터 없음"
          onRowClick={(d) => router.push(`${CATALOG}/view?id=${d.id}`)}
          rowLink
        />
      </SectionCard>
      {flow && <ConsentFlow d={flow} onClose={() => setFlow(null)} />}
      <ConfirmDialog
        open={needAccount}
        onClose={() => setNeedAccount(false)}
        onConfirm={() => router.push('/org')}
        title="정산 계좌 등록"
        message="정산 계좌가 없습니다. 기업 정보에서 정산 계좌를 등록한 뒤 판매에 동의할 수 있습니다."
        confirmLabel="기업 정보"
      />
      <ConfirmDialog
        open={!!stop}
        onClose={() => setStop(null)}
        onConfirm={() => {
          if (stop) {
            setConsent(stop.sellerId, stop.kind, false);
            addToast('success', `${stop.name} 판매 중지 예약 — ${stopEnd}까지 판매`);
          }
          setStop(null);
        }}
        title="판매 중지"
        message={
          <>
            <span className="block">{stop?.name} 판매를 금월 말일까지 하고 멈춥니다.</span>
            <Lines
              rows={[
                ['판매 종료일', stopEnd],
                ['새 신청', '받지 않음'],
                [
                  '이용 중인 기업',
                  stopUsers.length ? `${stopUsers.map((t) => t.buyerCompanyName).join(', ')} (${stopUsers.length}곳)` : '없음',
                ],
                ['기업 이용 종료', stopUsers.length ? stopEnd : '-'],
              ]}
            />
            <span className="mt-2 block text-xs text-slate-300">{stopEnd} 전에 다시 켜면 예약 취소</span>
          </>
        }
        confirmLabel="판매 중지 예약"
        variant="danger"
      />
    </div>
  );
}

const num1 = (v: string | number | undefined) => Number(String(v).replace(/,/g, ''));

/** 샘플 — 사기 전. 최근 한 달 일별 발전량만(2026-10-15). 시간별 · 전체 기간 · CSV · API 는 산 뒤에 */
function SampleMonth({ d }: { d: Dataset }) {
  const month = dataMonths(d.sellerId).at(-1);
  if (!month) return null;
  const sheet = daySheetOf(d, month);
  const chart = sheet.rows.map((r) => ({ x: String(r.date).slice(8), kwh: num1(r.kwh) }));
  return (
    <>
      <SectionCard title="샘플 · 최근 한 달 일별">
        <RmsBarChart
          data={chart}
          xKey="x"
          bars={[{ key: 'kwh', name: '발전량 (kWh)', color: '#F59E0B' }]}
          height={220}
        />
      </SectionCard>
      <SectionCard title={`일별 데이터 (${sheet.rows.length})`} noPadding>
        <SheetTable sheet={sheet} />
      </SectionCard>
    </>
  );
}

/** 데이터 보기 — 이용 중 · 제공 기업 · 관리자. 단위(시간별 · 일별 · 월별)와 날짜 · 달을 고른다 */
function DataView({ d }: { d: Dataset }) {
  const days = dailyOf(d.sellerId);
  const months = dataMonths(d.sellerId);
  const [unit, setUnit] = useState<SheetUnit>('hour');
  const [date, setDate] = useState(days.at(-1)?.date ?? '');
  const [month, setMonth] = useState(months.at(-1) ?? '');
  const sheet = unit === 'hour' ? hourSheetOf(d, date) : unit === 'day' ? daySheetOf(d, month) : sheetOf(d);
  const xOf = (r: Record<string, string | number>) =>
    unit === 'hour'
      ? String(r.at).slice(11, 13)
      : unit === 'day'
        ? String(r.date).slice(8)
        : `${Number(String(r.month).slice(5, 7))}월`;
  const chart = sheet.rows.map((r) => ({ x: xOf(r), kwh: num1(r.kwh) }));
  const total = chart.reduce((a, r) => a + r.kwh, 0);
  return (
    <>
      <SectionCard
        title={`발전량 · ${UNIT_LABEL[unit]}`}
        actions={
          <div className="flex flex-wrap items-center justify-end gap-3">
            {unit === 'hour' && (
              <div className="w-40">
                <Input
                  type="date"
                  value={date}
                  min={days[0]?.date}
                  max={days.at(-1)?.date}
                  onChange={(e) => e.target.value && setDate(e.target.value)}
                />
              </div>
            )}
            {unit === 'day' && (
              <div className="w-32">
                <Select
                  options={months.map((m) => ({ value: m, label: m }))}
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                />
              </div>
            )}
            <div className="w-28">
              <Select
                options={(['hour', 'day', 'month'] as SheetUnit[]).map((u) => ({ value: u, label: UNIT_LABEL[u] }))}
                value={unit}
                onChange={(e) => setUnit(e.target.value as SheetUnit)}
              />
            </div>
          </div>
        }
      >
        <div className="grid items-center gap-6 lg:grid-cols-4">
          <div>
            <p className="text-sm text-slate-400">발전량</p>
            <p className="mt-1 text-3xl font-bold tabular-nums text-white">
              {Math.round(total * 10) / 10 > 0 ? (Math.round(total * 10) / 10).toLocaleString('ko-KR') : '0'}
              <span className="ml-1 text-2xl font-semibold text-slate-300">kWh</span>
            </p>
          </div>
          <div className="lg:col-span-3">
            <RmsBarChart
              data={chart}
              xKey="x"
              bars={[{ key: 'kwh', name: '발전량 (kWh)', color: '#F59E0B' }]}
              height={240}
              xInterval={unit === 'month' ? 1 : undefined}
            />
          </div>
        </div>
      </SectionCard>
      <SectionCard title={`${UNIT_LABEL[unit]} 데이터 (${sheet.rows.length})`} noPadding>
        <SheetTable sheet={sheet} />
      </SectionCard>
    </>
  );
}

/* ══ 데이터 한 건 — 요약 · 데이터(이용 중 · 제공 기업 · 관리자: 시간별 전체 + CSV, 그 밖: 월별 요약 + 하루 샘플). 다른 기업: 신청 ══ */
/**
 * 신청 = 결제 — 기업 카드(기업 정보 › 결제 수단, 토스페이먼츠 빌링키)로 첫 달을 결제하고 토큰을 준다. 익월부터 매달 1일 자동결제.
 * 카드가 없으면 결제할 수 없다 — 기업 관리자는 등록하러, 소속 멤버는 기업 관리자에게 요청
 */
function PayModal({
  d,
  companyId,
  onClose,
  onPaid,
}: {
  d: Dataset;
  companyId: number;
  onClose: () => void;
  onPaid: (by: string, pay: { paymentKey: string; approvedAt: string }, cardId: string) => void;
}) {
  useHydrateBilling();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const all = useBillingStore((s) => s.cards);
  const cards = useMemo(() => cardsOf(all, companyId), [all, companyId]);
  const [pick, setPick] = useState('');
  const card = cards.find((c) => c.id === pick) ?? cards[0];
  const isCompanyAdmin = useIsCompanyAdmin();
  const addToast = useToastStore((s) => s.add);
  const [busy, setBusy] = useState(false);
  // 결제일 — 금일 첫 달, 그다음부터 매달 1일
  const today = localNow().slice(0, 10);
  const nextDate = (() => {
    let [y = 2026, m = 1] = today.split('-').map(Number);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    return `${y}-${String(m).padStart(2, '0')}-01`;
  })();
  // 결제 = 신청 — 승인되면 바로 이용 시작(결과 창을 따로 띄우지 않는다)
  const pay = async () => {
    if (!card) return;
    try {
      setBusy(true);
      const r = await chargeBilling({
        billingKey: card.billingKey,
        customerKey: card.customerKey,
        amount: d.price,
        orderId: `dm-${d.id}-${companyId}-${Date.now()}`,
        orderName: d.name,
      });
      if (r.status !== 'DONE') throw new Error('결제가 승인되지 않았습니다');
      onPaid(user?.name ?? '', { paymentKey: r.paymentKey, approvedAt: localNow() }, card.id);
    } catch (e) {
      addToast('error', e instanceof Error ? e.message : '결제 실패');
    } finally {
      setBusy(false);
    }
  };
  const row = (k: string, v: ReactNode) => (
    <div className="grid grid-cols-[110px_1fr] gap-3 px-5 py-2.5">
      <dt className="text-slate-400">{k}</dt>
      <dd className="text-white tabular-nums">{v}</dd>
    </div>
  );
  return (
    <Modal
      open
      onClose={onClose}
      title="결제 · 신청"
      size="md"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="cancel" onClick={onClose}>
            취소
          </Button>
          {card ? (
            <Button onClick={() => void pay()} disabled={busy}>
              {`${priceText(d)} 결제하고 신청`}
            </Button>
          ) : isCompanyAdmin ? (
            <Button onClick={() => router.push('/org')}>카드 등록하러 가기</Button>
          ) : null}
        </div>
      }
    >
      <dl className="divide-y divide-white/[0.06] rounded-xl text-sm ring-1 ring-white/[0.06]">
        {row('데이터', d.name)}
        {row('금액', priceText(d))}
        {row('결제일', `${today} · 다음 ${nextDate}부터 매달 1일`)}
        {row(
          '결제 카드',
          cards.length === 0 ? (
            <span className="text-amber-300">등록된 기업 카드 없음</span>
          ) : (
            <div className="space-y-1.5">
              {cards.map((c) => (
                <label key={c.id} className="flex cursor-pointer items-center gap-2">
                  <input
                    type="radio"
                    name="pay-card"
                    className="h-4 w-4 accent-primary"
                    checked={card?.id === c.id}
                    onChange={() => setPick(c.id)}
                  />
                  {cardText(c)}
                  {c.isDefault && <span className="text-xs text-slate-400">기본</span>}
                </label>
              ))}
            </div>
          ),
        )}
      </dl>
      {!card && (
        <p className="mt-3 text-sm text-slate-300">
          {isCompanyAdmin ? '기업 정보 › 결제 수단에서 카드를 먼저 등록하세요.' : '기업 관리자에게 카드 등록을 요청하세요.'}
        </p>
      )}
    </Modal>
  );
}

export function DataDetailScreen() {
  const router = useRouter();
  const role = useDataRole();
  const apply = useDataMarketStore((s) => s.apply);
  const addCharge = useBillingStore((s) => s.addCharge);
  const addToast = useToastStore((s) => s.add);
  const [id, setId] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    setId(Number(new URLSearchParams(window.location.search).get('id')));
  }, []);
  const d = id == null ? undefined : role.products.find((x) => x.id === id);
  const mine = !!d && d.ownerCompanyId === role.companyId;
  const myTrade = d ? role.bought.find((t) => t.datasetId === d.id && isActive(t) && !role.isAdmin) : undefined;
  // 판매 종료 예정이면 새 신청은 받지 않는다
  const canApply = !!d && !role.isAdmin && !mine && d.onSale && !d.endsAt && !myTrade;
  // 이용 중 · 제공 기업 · 관리자는 시간별 전체, 나머지는 요약(월별) + 최근 하루 시간별 샘플
  const full = role.isAdmin || mine || !!myTrade;
  const shown = useMemo(() => (d ? sheetOf(d) : undefined), [d]);
  const sum = d ? summaryOf(d) : undefined;

  const download = () => {
    if (!d) return;
    // 시간별 전체(한 시간 한 줄). 엑셀이 한글을 읽도록 BOM 을 붙인다
    const blob = new Blob(['﻿' + hourlyCsvOf(d)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${d.name} 시간별 ${periodText(d)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[
          { label: 'E-데이터마켓', path: '/e-data/inventory' },
          { label: '데이터 등록/신청', path: CATALOG },
          { label: d?.name ?? '데이터' },
        ]}
      />
      <div className="flex items-center gap-3">
        <BackButton href={CATALOG} label="데이터 등록/신청으로" />
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-white">{d?.name ?? '데이터'}</h1>
          {d && (
            <p className="mt-1 text-base text-slate-400">{[d.ownerCompanyName, d.kind, DATA_INTERVAL].join(' · ')}</p>
          )}
        </div>
      </div>

      {id != null && !d ? (
        <div className="rounded-2xl bg-[#0d1520] p-10 text-center text-sm text-slate-400 ring-1 ring-white/[0.06]">
          데이터를 찾을 수 없습니다
        </div>
      ) : d && shown ? (
        <>
          <SectionCard
            title="데이터"
            actions={
              <>
                {d.endsAt && <StatusPill tone="warning" label={`판매 종료 예정 ${d.endsAt}`} />}
                {myTrade && isEnding(myTrade) && <StatusPill tone="warning" label={`이용 종료 예정 ${endOf(myTrade)}`} />}
                {canApply && (
                  <Button size="sm" onClick={() => setConfirm(true)}>
                    신청
                  </Button>
                )}
                {full && (
                  <Button size="sm" variant="secondary" onClick={download}>
                    <Download size={14} className="mr-1" /> CSV 다운로드
                  </Button>
                )}
                {myTrade && (
                  <Button size="sm" variant="secondary" onClick={() => router.push(API_HUB)}>
                    토큰 보기
                  </Button>
                )}
              </>
            }
          >
            {/* 한 줄 5칸씩 두 줄 — 칸 넓이 같게(합치는 칸 없음) */}
            <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
              <Info label="제공 기업" value={d.ownerCompanyName} />
              <Info label="종류" value={d.kind} />
              <Info label="설비 용량" value={sum?.kwText} />
              <Info label="하루 평균 발전시간" value={sum && `${sum.avgHours.toFixed(1)} h`} />
              <Info label="데이터 항목" value={itemsOf(d)} />
              <Info label="수집 주기" value={DATA_INTERVAL} />
              <Info label="기간" value={periodText(d)} />
              <Info label="제공 방식" value={DELIVERY} />
              <Info label="가격" value={priceText(d)} />
              <Info label="공개일" value={day(d.consentedAt)} />
            </div>
          </SectionCard>

          {full ? <DataView d={d} /> : <SampleMonth d={d} />}
        </>
      ) : null}

      {d && confirm && (
        <PayModal
          d={d}
          companyId={role.companyId}
          onClose={() => setConfirm(false)}
          onPaid={(by, pay, cardId) => {
            const t = apply(d, { id: role.companyId, name: role.companyName });
            if (t) {
              addCharge({
                companyId: role.companyId,
                cardId,
                tradeId: t.id,
                orderName: d.name,
                amount: d.price,
                approvedAt: localNow(),
                paymentKey: pay.paymentKey,
                by,
              });
              addToast('success', `${d.name} 결제 · 신청 — 토큰 발급`);
            }
            setConfirm(false);
          }}
        />
      )}
    </div>
  );
}

/* ══ 3.3.2 거래 현황 — 기업: 내 데이터 상세(이용 내역 · 사용량)를 바로. 관리자: 데이터별 목록 → 상세
 *    누가 얼마 내는지는 정산에서 본다 ══ */
export function DataTradesScreen() {
  const role = useDataRole();
  // 관리자 — 데이터별 목록. 기업 — 거래 현황 그대로: 내 데이터를 쓰는 곳 + 내가 이용하는 데이터(2026-10-15)
  if (role.isAdmin) return <DataTradesAdmin />;
  return <DataTradesCompany />;
}

/** 기업 거래 현황 — 제공 중(내 데이터를 쓰는 곳) · 사용 중(내가 쓰는 데이터). 지금 이어지는 것만, 취소는 안 보인다 */
function DataTradesCompany() {
  const router = useRouter();
  const role = useDataRole();
  // 지금 이어지고 있는 거래만(취소한 건 보이지 않는다)
  const sold = role.sold.filter(isActive).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const bought = role.bought.filter(isActive).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const getMonth = sumPrice(sold.filter((t) => billedIn(t, THIS_MONTH)));
  const payMonth = sumPrice(bought.filter((t) => billedIn(t, THIS_MONTH)));
  // 제공 중 — 내 데이터마다 한 줄(쓰는 건수 · 금월 받을 금액). 누가 쓰는지는 눌러서 상세에서
  const myData = role.products
    .filter((d) => d.ownerCompanyId === role.companyId && (d.onSale || sold.some((t) => t.datasetId === d.id)))
    .map((d) => {
      const ts = sold.filter((t) => t.datasetId === d.id);
      return { d, users: ts.length, amount: sumPrice(ts.filter((t) => billedIn(t, THIS_MONTH))) };
    });
  type Mine = (typeof myData)[number];
  const soldCols: Column<Mine>[] = [
    { key: 'data', header: '내 데이터', render: (r) => cell(r.d.name, 'font-medium text-white') },
    { key: 'users', header: '이용 중', width: '120px', render: (r) => strong(`${r.users}건`) },
    { key: 'amt', header: '금월 정산 금액', width: '160px', align: 'right', render: (r) => num(won(r.amount)) },
  ];
  const boughtCols: Column<DataTrade>[] = [
    { key: 'data', header: '데이터', render: (t) => cell(t.datasetName, 'font-medium text-white') },
    { key: 'seller', header: '제공 기업', width: '150px', render: (t) => cell(t.sellerCompanyName, 'text-white') },
    { key: 'start', header: '시작일', width: '130px', render: (t) => num(day(t.startedAt)) },
    { key: 'amt', header: '월 금액', width: '110px', align: 'right', render: (t) => num(won(t.price)) },
  ];
  return (
    <div className="space-y-6">
      <Header title="거래 현황" />
      <StatsGrid columns={4}>
        <StatCard label="제공 중" value={`${myData.length}건`} />
        <StatCard label="금월 정산 금액" value={won(getMonth)} />
        <StatCard label="이용 중" value={`${bought.length}건`} />
        <StatCard label="금월 결제 금액" value={won(payMonth)} />
      </StatsGrid>
      <SectionCard title="제공 중" noPadding>
        <DataTable
          columns={soldCols}
          data={myData}
          rowKey={(r) => r.d.id}
          emptyMessage="제공 중인 데이터 없음"
          onRowClick={(r) => router.push(`${TRADING}/view?id=${r.d.id}`)}
          rowLink
        />
      </SectionCard>
      <SectionCard title="이용 중" noPadding>
        <DataTable
          columns={boughtCols}
          data={bought}
          rowKey={(t) => t.id}
          emptyMessage="이용 중인 데이터 없음"
          onRowClick={(t) => router.push(`${CATALOG}/view?id=${t.datasetId}`)}
          rowLink
        />
      </SectionCard>
    </div>
  );
}

/** 관리자 — 데이터별 전체, 줄을 누르면 그 데이터 상세 */
function DataTradesAdmin() {
  const router = useRouter();
  const role = useDataRole();
  const [q, setQ] = useState('');
  const mineSold = role.sold;
  const active = mineSold.filter(isActive);
  const cancelled = mineSold.filter((t) => !isActive(t));
  const thisMonth = sumPrice(mineSold.filter((t) => billedIn(t, THIS_MONTH)));

  /** 데이터별 — 판매 중인 것 전부(관리자는 동의 안 한 것까지) */
  const perData = role.products
    .filter((d) => role.isAdmin || (d.ownerCompanyId === role.companyId && d.onSale))
    .map((d) => {
      const ts = role.tradesAll.filter((t) => t.datasetId === d.id);
      return {
        d,
        active: ts.filter(isActive).length,
        cancelled: ts.filter((t) => !isActive(t)).length,
        amount: sumPrice(ts.filter((t) => billedIn(t, THIS_MONTH))),
      };
    })
    // 기업 검색 — 제공 기업 · 데이터 이름
    .filter((r) => !q.trim() || [r.d.ownerCompanyName, r.d.name].some((v) => v.includes(q.trim())))
    .sort((a, b) => Number(b.d.onSale) - Number(a.d.onSale));
  type Row = (typeof perData)[number];
  const dataCols: Column<Row>[] = [
    {
      key: 'name',
      header: '데이터',
      render: (r) =>
        cell(r.d.name, 'font-medium text-white'),
    },
    { key: 'owner', header: '제공 기업', width: '130px', render: (r) => cell(r.d.ownerCompanyName) },
    ...(role.isAdmin
      ? [
          {
            key: 'sale',
            header: '판매',
            width: '120px',
            render: (r: Row) => (
              <StatusPill
                tone={r.d.endsAt ? 'warning' : r.d.onSale ? 'normal' : 'muted'}
                label={r.d.endsAt ? '종료 예정' : r.d.onSale ? '판매 중' : '동의 안 함'}
              />
            ),
          },
        ]
      : []),
    { key: 'active', header: '이용 중', width: '100px', render: (r) => strong(`${r.active}건`) },
    { key: 'cancelled', header: '취소', width: '90px', render: (r) => num(`${r.cancelled}건`) },
    ...(role.isAdmin
      ? [
          {
            key: 'amount',
            header: '이용 금액',
            width: '140px',
            render: (r: Row) => strong(won(r.amount)),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <Header title="거래 현황" />
      {(role.isAdmin || role.isSeller) && (
        <StatsGrid columns={3}>
          <StatCard label={role.isAdmin ? '이용 중' : '내 데이터 이용 중'} value={`${active.length}건`} />
          <StatCard label={role.isAdmin ? '취소' : '내 데이터 취소'} value={`${cancelled.length}건`} />
          <StatCard label="금월 이용 금액" value={won(thisMonth)} />
        </StatsGrid>
      )}
      <SectionCard
        title={`데이터별 (${perData.length})`}
        actions={
          <div className="relative w-64">
            <Search
              size={14}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="기업 검색" className="pl-8" />
          </div>
        }
        noPadding
      >
        <DataTable
          columns={dataCols}
          data={perData}
          rowKey={(r) => r.d.id}
          emptyMessage="판매 중인 데이터 없음"
          onRowClick={(r) => router.push(`${TRADING}/view?id=${r.d.id}`)}
          rowLink
        />
      </SectionCard>
    </div>
  );
}

/* ══ 3.3.3 정산 — 위에 연도 · 월 고르기, 아래 KPI(금액 · 정산일) + 표 하나
 *    플랫폼(관리자)이 이용 기업에게 받아 수수료(DM_FEE_RATE, 지금 0%)를 떼고 제공 기업에게 넘긴다. 쓰면 받는 돈 — 상태 없음
 *    그 달 이용분은 익월 15일 정산
 *    관리자: 기업별 표(이용 건수 · 낼 금액 · 판매 건수 · 받을 금액 · 정산 금액) + 검색, 줄을 누르면 그 기업 정산 내역(← 로 돌아감)
 *    기업 계정: 내 정산 내역(받을 금액 · 낼 금액). 표 제목은 '이름 (개수)'까지만 ══ */
export function DataSettlementScreen() {
  const role = useDataRole();
  const router = useRouter();
  const all = useMemo(() => settleRows(role.tradesAll), [role.tradesAll]);
  // 트리의 달 — 관리자는 전체, 기업은 자기 정산이 있는 달만
  const periods = useMemo(
    () =>
      [
        ...new Set(
          all
            .filter(
              (r) =>
                role.isAdmin || r.trade.buyerCompanyId === role.companyId || r.trade.sellerCompanyId === role.companyId,
            )
            .map((r) => r.period),
        ),
      ]
        .sort()
        .reverse(),
    [all, role.isAdmin, role.companyId],
  );
  const years = [...new Set(periods.map((p) => p.slice(0, 4)))];
  // 처음엔 이번 정산(금월 15일 = 전월 이용분)
  const last = periods.find((p) => payDateOf(p) === `${THIS_MONTH}-15`);
  const initial = last ?? periods[0] ?? THIS_MONTH;
  const [period, setPeriod] = useState(initial);
  const [company, setCompany] = useState<number | null>(null);
  const [q, setQ] = useState('');

  const fee = (n: number) => Math.round(n * DM_FEE_RATE);
  const feePct = `${Math.round(DM_FEE_RATE * 1000) / 10}%`;
  const total = (xs: SettleRow[]) => xs.reduce((a, r) => a + r.amount, 0);
  const payDate = payDateOf(period);
  const inMonth = all.filter((r) => r.period === period);
  /** 기업 쪽에서 본 그 달 — 받을 금액(내 데이터를 남이 씀) · 낼 금액(내가 남의 데이터를 씀) */
  const of = (id: number) => {
    const get = inMonth.filter((r) => r.trade.sellerCompanyId === id);
    const pay = inMonth.filter((r) => r.trade.buyerCompanyId === id);
    const getAmt = total(get) - fee(total(get));
    return { get, pay, getAmt, payAmt: total(pay) };
  };
  const companiesIn = (rows: SettleRow[]) =>
    [
      ...new Map(
        rows.flatMap((r) => [
          [r.trade.buyerCompanyId, r.trade.buyerCompanyName] as const,
          [r.trade.sellerCompanyId, r.trade.sellerCompanyName] as const,
        ]),
      ),
    ]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const monthCompanies = companiesIn(inMonth);
  const me = role.isAdmin ? company : role.companyId;

  /* 결제(낼 금액) — 그 달 이용분은 시작한 날, 익월부터 매달 1일 카드 자동결제 */
  const chargeDate = (r: SettleRow) => (r.trade.startedAt.slice(0, 7) === r.period ? day(r.trade.startedAt) : `${r.period}-01`);

  /* KPI — 관리자 월 전체 / 기업 하나 */
  const kpi =
    me == null
      ? [
          { label: '결제 금액 (이용 기업)', value: won(total(inMonth)) },
          { label: `수수료 (${feePct})`, value: won(fee(total(inMonth))) },
          { label: '정산 금액 (제공 기업)', value: won(total(inMonth) - fee(total(inMonth))) },
          { label: '정산일', value: payDate },
        ]
      : (() => {
          const x = of(me);
          const firstPay = x.pay.map(chargeDate).sort()[0];
          return [
            { label: '정산 금액', value: won(x.getAmt) },
            { label: '정산일', value: x.get.length ? payDate : '-' },
            { label: '결제 금액', value: won(x.payAmt) },
            { label: '결제일', value: firstPay ?? '-' },
          ];
        })();

  /* 표 1 — 관리자 월 전체: 기업별 */
  const s = q.trim();
  const coRows = monthCompanies
    .map((c) => {
      const x = of(c.id);
      return { ...c, payN: x.pay.length, payAmt: x.payAmt, getN: x.get.length, getAmt: x.getAmt };
    })
    .filter((c) => !s || c.name.includes(s));
  type Co = (typeof coRows)[number];
  const coCols: Column<Co>[] = [
    { key: 'name', header: '기업', render: (c) => cell(c.name, 'font-medium text-white') },
    { key: 'payN', header: '이용 건수', width: '120px', sortable: true, sortValue: (c) => c.payN, render: (c) => num(`${c.payN}건`) },
    {
      key: 'payAmt',
      header: '결제 금액',
      width: '120px',
      sortable: true,
      sortValue: (c) => c.payAmt,
      render: (c) => cell(won(c.payAmt), 'tabular-nums text-amber-400'),
    },
    { key: 'getN', header: '제공 건수', width: '120px', sortable: true, sortValue: (c) => c.getN, render: (c) => num(`${c.getN}건`) },
    {
      key: 'getAmt',
      header: '정산 금액',
      width: '120px',
      sortable: true,
      sortValue: (c) => c.getAmt,
      render: (c) => cell(won(c.getAmt), 'tabular-nums text-emerald-400'),
    },
  ];

  /* 표 2 · 3 — 기업 하나: 제공(내 데이터를 쓴 곳에서 받을 돈) · 사용(내가 쓴 데이터에 낸 돈) */
  const mine = me == null ? null : of(me);
  const done = (date: string) => date <= DM_TODAY;
  // 제공 — 내 데이터마다 한 줄(쓰는 곳은 건수만). 누르면 거래 상세에서 누가 쓰는지
  type Give = { id: number; name: string; n: number; amount: number; payDate: string };
  const gives: Give[] = [
    ...(mine?.get ?? [])
      .reduce((m, r) => {
        const g = m.get(r.trade.datasetId) ?? { id: r.trade.datasetId, name: r.trade.datasetName, n: 0, amount: 0, payDate: r.payDate };
        g.n += 1;
        g.amount += r.amount - fee(r.amount);
        return m.set(r.trade.datasetId, g);
      }, new Map<number, Give>())
      .values(),
  ].sort((x, y) => x.name.localeCompare(y.name, 'ko'));
  const getCols: Column<Give>[] = [
    { key: 'name', header: '데이터', render: (g) => cell(g.name, 'font-medium text-white') },
    { key: 'n', header: '이용 건수', width: '110px', render: (g) => num(`${g.n}건`) },
    { key: 'amt', header: '금액', width: '120px', render: (g) => cell(won(g.amount), 'tabular-nums text-white') },
    { key: 'date', header: '정산일', width: '130px', render: (g) => num(g.payDate) },
  ];
  const payCols: Column<SettleRow>[] = [
    { key: 'name', header: '데이터', render: (r) => cell(r.trade.datasetName, 'font-medium text-white') },
    { key: 'seller', header: '제공 기업', width: '140px', render: (r) => cell(r.trade.sellerCompanyName, 'text-white') },
    { key: 'amt', header: '금액', width: '110px', render: (r) => cell(won(r.amount), 'tabular-nums text-white') },
    { key: 'date', header: '결제일', width: '120px', render: (r) => num(chargeDate(r)) },
    {
      key: 'st',
      header: '상태',
      width: '110px',
      render: (r) =>
        done(chargeDate(r)) ? <StatusPill tone="normal" label="결제 완료" /> : <StatusPill tone="muted" label="결제 예정" />,
    },
  ];

  const pick = (p: string, c: number | null) => {
    setPeriod(p);
    setCompany(c);
    setQ('');
  };

  const year = period.slice(0, 4);
  const monthsOfYear = periods.filter((p) => p.startsWith(year));
  const shiftYear = (by: number) => {
    const y = String(Number(year) + by);
    const ps = periods.filter((p) => p.startsWith(y));
    if (ps.length) pick(ps[0]!, company);
  };
  const arrowBtn =
    'flex h-8 w-8 items-center justify-center rounded-md bg-white/[0.04] text-slate-400 ring-1 ring-white/[0.06] hover:bg-white/[0.08] hover:text-white disabled:opacity-30';
  const search = (placeholder: string) => (
    <div className="relative w-64">
      <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className="pl-8" />
    </div>
  );

  return (
    <div className="space-y-6">
      <Header title="정산" />

      {/* 위 — 연도 · 월 · (관리자) 기업 */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[#0d1520] px-4 py-3 ring-1 ring-white/[0.06]">
        <span className="text-sm text-slate-400">연도</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="전년"
            onClick={() => shiftYear(-1)}
            disabled={!years.includes(String(Number(year) - 1))}
            className={arrowBtn}
          >
            <ChevronLeft size={14} />
          </button>
          <span className="min-w-[72px] text-center text-base font-semibold tabular-nums text-white">{year}년</span>
          <button
            type="button"
            aria-label="내년"
            onClick={() => shiftYear(1)}
            disabled={!years.includes(String(Number(year) + 1))}
            className={arrowBtn}
          >
            <ChevronRight size={14} />
          </button>
        </div>
        <span className="ml-2 text-sm text-slate-400">월</span>
        <div className="w-28">
          <Select
            options={[...monthsOfYear].sort().reverse().map((p) => ({ value: p, label: `${p.slice(5)}월` }))}
            value={period}
            onChange={(e) => pick(e.target.value, company)}
          />
        </div>
      </div>

      <StatsGrid columns={4}>
        {kpi.map((k) => (
          <StatCard key={k.label} label={k.label} value={k.value} />
        ))}
      </StatsGrid>

      {me == null ? (
        <SectionCard title={`기업별 (${coRows.length})`} actions={search('기업 검색')} noPadding>
          <DataTable
            columns={coCols}
            data={coRows}
            rowKey={(c) => c.id}
            emptyMessage="정산 없음"
            onRowClick={(c) => pick(period, c.id)}
          />
        </SectionCard>
      ) : (
        <>
          {role.isAdmin && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="기업별로"
                onClick={() => pick(period, null)}
                className="rounded-md p-1 text-slate-400 hover:bg-white/[0.06] hover:text-white"
              >
                <ArrowLeft size={16} />
              </button>
              <span className="text-lg font-semibold text-white">{monthCompanies.find((c) => c.id === me)?.name}</span>
            </div>
          )}
          <SectionCard
            title="제공"
            noPadding
          >
            <DataTable
              columns={getCols}
              data={gives}
              rowKey={(g) => g.id}
              emptyMessage="제공 없음"
              onRowClick={(g) => router.push(`${TRADING}/view?id=${g.id}`)}
              rowLink
            />
          </SectionCard>
          <SectionCard title="이용" noPadding>
            <DataTable columns={payCols} data={mine?.pay ?? []} rowKey={(r) => r.key} emptyMessage="이용 없음" />
          </SectionCard>
        </>
      )}
    </div>
  );
}

/* ══ 3.3.4 API 허브 — 기업: 신청(결제)한 API만. 토큰 · 복사 · 재발급 · 이용 취소 + 사용량. 신청은 데이터 등록/신청에서
 *    관리자: 판매 중인 API 전체(이용 기업 · 공개일 · 호출) + 사용량. 토큰은 보지 않는다
 *    줄을 누르면 아래 사용량 카드가 그 API로 바뀐다 ══ */
export function DataApiHubScreen() {
  const role = useDataRole();
  const refresh = useDataMarketStore((s) => s.refreshToken);
  const cancel = useDataMarketStore((s) => s.cancel);
  const addToast = useToastStore((s) => s.add);
  const [again, setAgain] = useState<DataTrade | null>(null);
  const [drop, setDrop] = useState<DataTrade | null>(null);
  const [which, setWhich] = useState('');
  const range = useRange();
  const days = range.days;
  const pick = (key: string) => setWhich(key === which ? '' : key);

  const tokensOf = (id: number) => role.tradesAll.filter((t) => t.datasetId === id && isActive(t));
  /** 관리자 — 판매 중인 API 전체 */
  const apis = role.products.filter((d) => d.onSale || tokensOf(d.id).length > 0);
  /** 기업 — 내가 신청(결제)한 API */
  const myApis = role.bought.filter(isActive);

  const copy = (t: DataTrade) => {
    void navigator.clipboard?.writeText(t.token);
    addToast('success', '토큰 복사');
  };
  const apiName = (name: string, sellerId: number, key: string) => (
    <span className="flex flex-col">
      <span className={`text-sm font-medium ${key === which ? 'text-primary' : 'text-white'}`}>{name}</span>
      <span className="font-mono text-xs text-slate-300">{endpointOf({ sellerId })}</span>
    </span>
  );

  /* 관리자 표 */
  const adminCols: Column<Dataset>[] = [
    { key: 'name', header: 'API', render: (d) => apiName(d.name, d.sellerId, String(d.id)) },
    { key: 'owner', header: '제공 기업', width: '120px', render: (d) => cell(d.ownerCompanyName) },
    { key: 'at', header: '공개일', width: '120px', render: (d) => num(day(d.consentedAt)) },
    { key: 'users', header: '이용 중', width: '100px', render: (d) => strong(`${tokensOf(d.id).length}건`) },
    {
      key: 'calls',
      header: '호출',
      width: '120px',
      render: (d) =>
        strong(
          `${tokensOf(d.id)
            .reduce((a, t) => a + usageIn(t, days), 0)
            .toLocaleString('ko-KR')}회`,
        ),
    },
  ];

  /* 기업 표 — Mapbox Access tokens 처럼 */
  const myCols: Column<DataTrade>[] = [
    { key: 'name', header: 'API', render: (t) => apiName(t.datasetName, t.sellerCompanyId, String(t.id)) },
    { key: 'owner', header: '제공 기업', width: '110px', render: (t) => cell(t.sellerCompanyName) },
    {
      key: 'token',
      header: '토큰',
      width: '470px',
      render: (t) => (
        <span className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <code className="truncate rounded-md bg-white/[0.04] px-2.5 py-1.5 font-mono text-xs text-slate-300 ring-1 ring-white/[0.08]">
            {t.token}
          </code>
          <button
            type="button"
            aria-label="토큰 복사"
            onClick={() => copy(t)}
            className="shrink-0 rounded-md bg-primary p-1.5 text-white hover:bg-primary/80"
          >
            <Copy size={13} />
          </button>
        </span>
      ),
    },
    {
      key: 'updated',
      header: '최근 수정',
      width: '110px',
      // 마우스를 올리면 정확한 날짜
      render: (t) => (
        <span title={day(t.tokenUpdatedAt)} className="whitespace-nowrap text-sm text-slate-300">
          {ago(t.tokenUpdatedAt)}
        </span>
      ),
    },
    // 허용 URL — 이 주소에서 부를 때만 받는 제한(Mapbox URLs). 아직 정한 곳이 없어 제한 없음
    { key: 'urls', header: '허용 URL', width: '110px', render: () => cell('제한 없음', 'text-slate-300') },
    {
      key: 'calls',
      header: '호출',
      width: '100px',
      render: (t) => strong(`${usageIn(t, days).toLocaleString('ko-KR')}회`),
    },
    {
      key: 'act',
      header: '',
      width: '190px',
      render: (t) => (
        <span className="flex justify-end gap-2" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="secondary" onClick={() => setAgain(t)}>
            <RotateCw size={14} className="mr-1" /> 재발급
          </Button>
          {isEnding(t) ? (
            <StatusPill tone="warning" label={`종료 예정 ${endOf(t)}`} />
          ) : (
            <Button size="sm" variant="danger" onClick={() => setDrop(t)}>
              이용 취소
            </Button>
          )}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <Header title="API 허브" />
      {role.isAdmin ? (
        <SectionCard title={`API (${apis.length})`} noPadding>
          <DataTable
            columns={adminCols}
            data={apis}
            rowKey={(d) => d.id}
            emptyMessage="API 없음"
            onRowClick={(d) => pick(String(d.id))}
          />
        </SectionCard>
      ) : (
        <SectionCard title={`내 API (${myApis.length})`} noPadding>
          <DataTable
            columns={myCols}
            data={myApis}
            rowKey={(t) => t.id}
            emptyMessage="신청한 API 없음"
            onRowClick={(t) => pick(String(t.id))}
          />
        </SectionCard>
      )}
      <UsageCard
        range={range}
        groups={
          role.isAdmin
            ? apis.map((d) => ({ key: String(d.id), label: d.name, trades: tokensOf(d.id) }))
            : myApis.map((t) => ({ key: String(t.id), label: t.sellerCompanyName, trades: [t] }))
        }
        allLabel={role.isAdmin ? '모든 API' : '전체'}
        totalLabel={role.isAdmin ? '전체 호출' : '내 호출'}
        value={which}
        onChange={setWhich}
      />
      <ConfirmDialog
        open={!!again}
        onClose={() => setAgain(null)}
        onConfirm={() => {
          if (again) {
            refresh(again.id);
            addToast('success', `${again.datasetName} 토큰 재발급`);
          }
          setAgain(null);
        }}
        title="토큰 재발급"
        message={`${again?.datasetName ?? ''} 토큰을 새로 발급합니다. 지금 토큰은 더 쓸 수 없습니다.`}
        confirmLabel="재발급"
      />
      <ConfirmDialog
        open={!!drop}
        onClose={() => setDrop(null)}
        onConfirm={() => {
          if (drop) {
            cancel(drop.id);
            addToast('success', `${drop.datasetName} 이용 취소 — ${monthEndOf(DM_TODAY)}까지 사용`);
          }
          setDrop(null);
        }}
        title="이용 취소"
        message={
          <>
            <span className="block">{drop?.datasetName} 이용을 취소합니다.</span>
            <Lines
              rows={[
                ['이용 종료일', monthEndOf(DM_TODAY)],
                ['토큰', '종료일 다음 날부터 사용 불가'],
                ['금월 이용료', '정산'],
              ]}
            />
          </>
        }
        confirmLabel="이용 취소"
        variant="danger"
      />
    </div>
  );
}

/** 확인창 안 항목 줄 — 왼쪽 이름, 오른쪽 값 */
function Lines({ rows }: { rows: [string, string][] }) {
  return (
    <span className="mt-3 block space-y-1.5 rounded-lg bg-white/[0.03] p-3 text-left ring-1 ring-white/[0.06]">
      {rows.map(([k, v]) => (
        <span key={k} className="flex justify-between gap-4">
          <span className="shrink-0 text-slate-400">{k}</span>
          <span className="text-right text-white">{v}</span>
        </span>
      ))}
    </span>
  );
}

/** 이용 상태 — 이용 중 / 종료 예정(금월 말일까지) / 취소(사는 쪽) / 판매 중지(파는 쪽) */
function TradeState({ t }: { t: DataTrade }) {
  if (isEnding(t)) return <StatusPill tone="warning" label="종료 예정" />;
  if (isActive(t)) return <StatusPill tone="normal" label="이용 중" />;
  return <StatusPill tone="muted" label={t.endBy === 'seller' ? '판매 중지' : '취소'} />;
}

/* ══ 거래 현황 › 데이터 한 건 — 이 데이터를 어디서 쓰는지 · 언제부터 · 얼마나 불러 쓰는지 · 취소했는지
 *    기업마다 얼마나 호출하는지 이름과 함께 보인다 ══ */
export function DataTradeDetailScreen({ fixedId }: { fixedId?: number } = {}) {
  const role = useDataRole();
  const [id, setId] = useState<number | null>(fixedId ?? null);
  useEffect(() => {
    if (fixedId == null) setId(Number(new URLSearchParams(window.location.search).get('id')));
  }, [fixedId]);
  const d = id == null ? undefined : role.products.find((x) => x.id === id);
  const trades = d
    ? role.tradesAll
        .filter((t) => t.datasetId === d.id)
        .sort((a, b) => Number(isActive(b)) - Number(isActive(a)) || a.startedAt.localeCompare(b.startedAt))
    : [];
  const on = trades.filter(isActive);
  const label = (t: DataTrade) => t.buyerCompanyName;
  const paidMonths = (t: DataTrade) => monthsUntilNow([t]).filter((m) => billedIn(t, m)).length;
  const range = useRange();
  // 이용 내역에서 줄을 누르면 아래 사용량이 그 기업으로
  const [which, setWhich] = useState('');
  const days = range.days;

  const cols: Column<DataTrade>[] = [
    {
      key: 'who',
      header: '이용 기업',
      render: (t) => cell(label(t), 'font-medium text-white'),
    },
    {
      key: 'state',
      header: '상태',
      width: '110px',
      render: (t) => <TradeState t={t} />,
    },
    { key: 'start', header: '시작일', width: '120px', render: (t) => num(day(t.startedAt)) },
    // 종료일 — 이용 취소 · 판매 중지를 한 달 말일(그날까지 사용)
    { key: 'end', header: '종료일', width: '120px', render: (t) => num(endOf(t) ?? '') },
    {
      key: 'calls',
      header: '호출',
      width: '120px',
      sortable: true,
      sortValue: (t) => usageIn(t, days),
      render: (t) => strong(`${usageIn(t, days).toLocaleString('ko-KR')}회`),
    },
    {
      key: 'today',
      header: '금일 호출',
      width: '110px',
      render: (t) => num(`${usageOf(t, DM_TODAY).toLocaleString('ko-KR')}회`),
    },
    { key: 'months', header: '이용 기간', width: '100px', render: (t) => num(`${paidMonths(t)}개월`) },
    { key: 'paid', header: '누적 금액', width: '120px', render: (t) => strong(won(paidMonths(t) * t.price)) },
  ];

  return (
    <div className="space-y-6">
      {fixedId != null ? (
        <>
          <Header title="거래 현황" />
          {d && <p className="-mt-3 text-base text-slate-400">{d.name}</p>}
        </>
      ) : (
        <>
          <Breadcrumb
            items={[
              { label: 'E-데이터마켓', path: '/e-data/inventory' },
              { label: '거래 현황', path: TRADING },
              { label: d?.name ?? '데이터' },
            ]}
          />
          <div className="flex items-center gap-3">
            <BackButton href={TRADING} label="거래 현황으로" />
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-white">{d?.name ?? '데이터'}</h1>
              {d && <p className="mt-1 text-base text-slate-400">{d.ownerCompanyName}</p>}
            </div>
          </div>
        </>
      )}
      {id != null && !d ? (
        <div className="rounded-2xl bg-[#0d1520] p-10 text-center text-sm text-slate-400 ring-1 ring-white/[0.06]">
          데이터를 찾을 수 없습니다
        </div>
      ) : d ? (
        <>
          <StatsGrid columns={3}>
            <StatCard label="이용 중" value={`${on.length}건`} />
            <StatCard label="취소" value={`${trades.length - on.length}건`} />
            <StatCard label="금월 이용 금액" value={won(sumPrice(trades.filter((t) => billedIn(t, THIS_MONTH))))} />
          </StatsGrid>
          <SectionCard title={`이용 내역 (${trades.length})`} noPadding>
            <DataTable
              columns={cols}
              data={trades}
              rowKey={(t) => t.id}
              emptyMessage="이용 없음"
              onRowClick={(t) => isActive(t) && setWhich(String(t.id))}
            />
          </SectionCard>
          <UsageCard
            range={range}
            groups={on.map((t) => ({ key: String(t.id), label: t.buyerCompanyName, trades: [t] }))}
            value={which}
            onChange={setWhich}
          />
        </>
      ) : null}
    </div>
  );
}
