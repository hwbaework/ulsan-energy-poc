'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Send } from 'lucide-react';
import { StatCard, StatsGrid } from '@/components/features/StatCard';
import { SectionCard } from '@/components/features/SectionCard';
import { DataTable, type Column } from '@/components/features/DataList';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { BackButton } from '@/components/layout/PageTitle';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { StatusPill, type StatusTone } from '@/components/ui/Design';
import { cn } from '@/lib/utils';
import { useToastStore } from '@/stores/useToastStore';
import { useTradingPocStore } from '@/stores/useTradingPocStore';
import { PLAN_LABEL } from '@/lib/solar-sim';
import type { Contract, TradeRequest } from '@/types/trading-poc';
import { useTradingRole } from './useTradingRole';
import { TradeApprovalDetailScreen } from './TradeApprovalsScreen';
import { KIND_OPTIONS, PARTY_LABEL, TERM_LIM, fmtDate, fmtDateTime, fmtKw, fmtNum, inLim, kindLabel, numIn } from './meta';
import {
  EventTimeline,
  HistoryCard,
  signsOfContract,
  Info,
  ModalFooter,
  PageHeader,
  TradeStepper,
  stepLabel,
  cell,
  cellMuted,
  cellNum,
  cellStrong,
  tradeStepOf,
  localToday,
  TEXT_MAX,
} from './Bits';
import { TermsInfo, type TermsEdit } from './TermsInfo';
import { EMAIL_RE, REQUEST_LIMIT, capInput, lenOk, phoneInput } from './TradeRequestsScreen';
import { useLocationSearch } from '@/lib/use-location-search';

const IN_TALK: TradeRequest['status'][] = ['SUBMITTED', 'REVIEW'];
const IN_APPROVALS: TradeRequest['status'][] = ['SIGNED']; // 승인(양측 서명 완료)만 거래 승인으로 — 전자서명까지는 거래 이력

/** 거래 이력 상태 — 승인 전까지. 신청(미팅일 확정 전) → 미팅(미팅일 확정 ~ 조건 동의 전) → 전자서명(동의 ~ 양측 서명 전) + 반려 · 취소. 승인은 거래 승인에 */
const HISTORY_STATUS = ['신청', '미팅', '전자서명', '반려'] as const;
type HistoryStatus = (typeof HISTORY_STATUS)[number];
const HISTORY_TONE: Record<HistoryStatus, StatusTone> = { 신청: 'muted', 미팅: 'warning', 전자서명: 'warning', 반려: 'danger' };
function historyStatusOf(r: TradeRequest): HistoryStatus {
  if (r.status === 'REJECTED' || r.status === 'CANCELLED') return '반려';
  if (r.status === 'SUBMITTED') return '신청';
  if (r.status === 'APPROVED') return '전자서명';
  return '미팅';
}
/** 협의 채팅의 마지막 글 날짜 — 글이 없으면 마지막으로 바뀐 날 */
const lastTalkOf = (r: TradeRequest) => (r.messages?.length ? r.messages[r.messages.length - 1]!.at : r.updatedAt);
/** 목록 정렬 순서 — 단계가 앞선 것이 위, 끝난 것(반려)이 아래 */
const statusOrder = (r: TradeRequest) =>
  r.status === 'SUBMITTED' ? 0 : r.status === 'REVIEW' ? (r.termsConfirmedAt ? 2 : 1) : r.status === 'APPROVED' ? 3 : 4;
/** 내가 볼 차례인지 — 확인(상대가 한 일이 와서 내 차례) / 대기(내가 보내고 상대를 기다림). 반려는 끝이라 없음(2026-11-17 사용자)
 *  - 신청 · 미팅(조건 확정 전): 관리자 차례(미팅 확정 · 조건 입력)
 *  - 미팅: 조건을 쓰는 중이면 쓰는 쪽(처음은 관리자, 조건 변경을 누른 쪽), 확정했으면 상대 차례(동의 · 조건 변경 · 반려)
 *  - 전자서명: 아직 서명 안 한 쪽 차례 */
type Turn = '확인' | '대기';
/** 관리자 쪽인지 기업 쪽인지 */
const sideOf = (p?: string) => (p === 'spc' ? 'admin' : 'company');
/** 미팅에서 조건을 쓰는 쪽 — 처음은 관리자, 조건 변경을 누르면 누른 쪽 */
const editorSide = (r: TradeRequest) => (r.returnedBy ? sideOf(r.returnedBy) : 'admin');
/** 조건을 확정한 쪽 — 처음은 관리자, 조건 변경 뒤에는 고친 쪽 */
const confirmedSide = (r: TradeRequest) => sideOf(r.termsConfirmedBy ?? 'spc');
function turnOf(r: TradeRequest, isAdmin: boolean, contract?: Contract): Turn | null {
  if (r.status === 'REJECTED' || r.status === 'CANCELLED') return null;
  const me = isAdmin ? 'admin' : 'company';
  if (r.status === 'SUBMITTED') return isAdmin ? '확인' : '대기';
  // 미팅 — 조건을 쓰는 중이면 쓰는 쪽 차례, 확정했으면 상대 차례
  if (r.status === 'REVIEW' && !r.termsConfirmedAt) return editorSide(r) === me ? '확인' : '대기';
  if (r.status === 'REVIEW') return confirmedSide(r) === me ? '대기' : '확인';
  if (r.status === 'APPROVED') {
    // 관리자 = 계약의 공급 쪽(generator), 기업 = 전기사용자 쪽(consumer)
    const mineSigned = isAdmin ? !!contract?.signedByGenerator : !!contract?.signedByConsumer;
    return mineSigned ? '대기' : '확인';
  }
  return null;
}
const HistoryPill = ({ r, turn }: { r: TradeRequest; turn?: Turn | null }) => {
  const label = historyStatusOf(r);
  const done = r.status === 'REJECTED' || r.status === 'CANCELLED';
  const text = done ? label : `${stepLabel(label, tradeStepOf(r))}${turn ? ` · ${turn}` : ''}`;
  return <StatusPill tone={HISTORY_TONE[label]} label={text} />;
};

/** 신청한 쪽(기업·발전사업자)인지 — 관리자가 아니고 당사자 */
function isMineOf(role: ReturnType<typeof useTradingRole>, r: TradeRequest) {
  return !role.isAdmin && [r.applicantCompanyId, r.generatorCompanyId, r.consumerCompanyId].includes(role.companyId);
}

// 손으로 그리던 화살표 칸은 뺐다 — 끝의 > 는 DataTable 의 rowLink 가 그린다(같이 두면 화살표가 둘, 2026-11-25 사용자)
const base = (admin: boolean) => (admin ? '/platform/trading/history' : '/generator/trading/history');

/**
 * 거래 이력 — 거래 신청 뒤 진행·대화(표). 행을 누르면 그 신청 화면에서 단계 · 조건 제안 · 소통 · 승인을 처리한다.
 * 관리자는 전체, 발전사업자 등은 자기 신청만. 성사(승인)되면 거래 승인(전자서명)으로, 끝난 거래도 대화 기록과 함께 남는다.
 * 돈(월 정산)은 수익·정산.
 */
export function TradeHistoryScreen() {
  const router = useRouter();
  const role = useTradingRole();
  const [filter, setFilter] = useState('');
  const [kind, setKind] = useState('');

  // 확인 / 대기 — 지금 계정 기준. 전자서명은 계약의 서명 여부로
  const contractsAll = useTradingPocStore((st) => st.contracts);
  const turnFor = useCallback(
    (r: TradeRequest) => turnOf(r, role.isAdmin, contractsAll.find((c) => c.id === r.contractId)),
    [role.isAdmin, contractsAll],
  );

  // 승인 · 체결은 거래 승인으로 넘어가므로 빼고
  const mine = useMemo(() => role.requests.filter((r) => !IN_APPROVALS.includes(r.status)), [role.requests]);
  const list = useMemo(
    () =>
      mine
        .filter((r) => !filter || historyStatusOf(r) === filter)
        .filter((r) => !kind || r.kind === kind)
        // 상태 순서(신청 → 미팅 → 전자서명 → 반려), 같은 상태 안에서는 확인(내 차례)이 위, 그다음 최근 협의 순(2026-11-17 사용자)
        .sort(
          (a, b) =>
            statusOrder(a) - statusOrder(b) ||
            Number(turnFor(a) !== '확인') - Number(turnFor(b) !== '확인') ||
            lastTalkOf(b).localeCompare(lastTalkOf(a)),
        ),
    [mine, filter, kind, turnFor],
  );
  // 위 카드 — 아래 표에 있는 건수 그대로(전체 · 자가소비 · PPA). 전에는 상태가 '신청'인 건만 세어서 표는 12줄인데 카드는 2건으로 나왔다(2026-11-25 사용자)
  const stats = {
    all: mine.length,
    self: mine.filter((r) => r.kind === 'SELF_CONSUMPTION').length,
    onsite: mine.filter((r) => r.kind === 'ONSITE').length,
  };

  const columns: Column<TradeRequest>[] = [
    { key: 'no', header: '신청번호', width: '160px', render: (r) => cellStrong(r.no) },
    { key: 'consumer', header: '기업', render: (r) => cell(r.consumerCompanyName, 'text-white') },
    { key: 'kind', header: '계약 유형', width: '100px', render: (r) => cell(kindLabel(r.kind)) },
    { key: 'capacity', header: '용량', width: '130px', render: (r) => cellNum(fmtKw(r.capacityKw)) },
    {
      key: 'talk',
      header: '최근 협의',
      width: '120px',
      sortable: true,
      // 보이는 값과 정렬 기준을 같게 — 협의 채팅의 마지막 글 날짜(글이 없으면 마지막으로 바뀐 날)
      sortValue: (r) => lastTalkOf(r),
      render: (r) => cellMuted(fmtDate(lastTalkOf(r))),
    },
    // 상태도 머리글을 눌러 정렬 — 단계 순서(신청 → 미팅 → 조건 확정 → 전자서명 → 반려)
    { key: 'status', header: '상태', width: '230px', sortable: true, sortValue: (r) => statusOrder(r), render: (r) => <HistoryPill r={r} turn={turnFor(r)} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="거래 이력" />

      <StatsGrid columns={3}>
        <StatCard label="거래 신청" value={`${stats.all}건`} />
        <StatCard label="자가소비" value={`${stats.self}건`} />
        <StatCard label="PPA" value={`${stats.onsite}건`} />
      </StatsGrid>

      <SectionCard
        title="신청"
        actions={
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-slate-400">
              계약 유형
              <Select
                options={[{ value: '', label: '전체' }, ...KIND_OPTIONS]}
                value={kind}
                onChange={(e) => setKind(e.target.value)}
                className="w-32"
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-400">
              상태
              <Select
                options={[{ value: '', label: '전체' }, ...HISTORY_STATUS.map((v) => ({ value: v, label: v }))]}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className="w-32"
              />
            </label>
          </div>
        }
        noPadding
      >
        <DataTable
          columns={columns}
          data={list}
          rowKey={(r) => r.id}
          emptyMessage="신청 없음"
          onRowClick={(r) => router.push(`${base(role.isAdmin)}/view?id=${r.id}`)}
          rowLink
        />
      </SectionCard>
    </div>
  );
}


/** 거래 이력 › 신청 한 건 — ?id=신청 번호. 위: 단계 / 신청 내용(조건 협의 때 그 자리에서 고침) / 진행 이력, 옆: 협의 채팅 */
export function TradeHistoryDetailScreen() {
  const role = useTradingRole();
  const [id, setId] = useState<number | null>(null);
  // 주소가 바뀌면(다른 알림을 눌러 같은 화면의 다른 건으로) 다시 읽는다
  const search = useLocationSearch();
  useEffect(() => {
    setId(Number(new URLSearchParams(search).get('id')));
  }, [search]);
  const r = id == null ? undefined : role.requests.find((x) => x.id === id);
  const list = base(role.isAdmin);
  // 전자서명(동의 뒤) · 승인 — 서명 화면을 거래 이력 안에서 그대로
  if (r && (r.status === 'APPROVED' || r.status === 'SIGNED')) return <TradeApprovalDetailScreen section="history" />;

  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[{ label: 'RE100', path: '/consulting' }, { label: '거래 이력', path: list }, { label: r?.no ?? '신청' }]}
      />
      {id != null && !r ? (
        <div className="rounded-2xl bg-[#0d1520] p-10 text-center text-sm text-slate-400 ring-1 ring-white/[0.06]">
          신청을 찾을 수 없습니다
        </div>
      ) : r ? (
        <TradeWorkspace key={r.id} r={r} list={list} />
      ) : null}
    </div>
  );
}

/* ── 조건 — 미팅 뒤 신청 내용 칸에 그 자리에서 넣는다(관리자): 설치 용량 · 계약 기간 · 단가 ── */
type Draft = Record<'capacityKw' | 'termYears' | 'price' | 'installUnit' | 'extraCost' | 'omAnnual' | 'tariffPlan', string>;
/* 조건 칸 범위 · 숫자 정리 — meta 의 TERM_LIM · numIn · inLim(변경 조건과 같이) */

/** 글자 칸 — 숫자로 비교하지 않는다 */
const TEXT_KEYS: (keyof Draft)[] = ['tariffPlan'];
const draftOf = (r: TradeRequest): Draft => ({
  capacityKw: String(r.capacityKw || ''),
  termYears: String(r.termYears || ''),
  price: r.unitPrice > 0 ? String(r.unitPrice) : '',
  installUnit: String(r.installUnit ?? ''),
  extraCost: String(r.extraCost ?? ''),
  omAnnual: String(r.omAnnual ?? ''),
  tariffPlan: r.tariffPlan ?? '',
});
function termsOfDraft(d: Draft, r: TradeRequest) {
  const n = (k: keyof Draft) => Number(d[k]) || 0;
  const common = { capacityKw: n('capacityKw'), termYears: n('termYears') };
  // 두 유형 모두 설치 단가 · 추가 설치비용 · O&M. PPA 는 단가도
  const cost = { installUnit: n('installUnit'), extraCost: n('extraCost'), omAnnual: n('omAnnual'), tariffPlan: d.tariffPlan || undefined };
  return r.kind === 'SELF_CONSUMPTION' ? { ...common, ...cost } : { ...common, ...cost, unitPrice: n('price') };
}
/** 진행 이력에 남길 바뀐 내용 */
function changeNote(r: TradeRequest, t: ReturnType<typeof termsOfDraft>) {
  const out: string[] = [];
  if (t.capacityKw !== r.capacityKw) out.push(`설치 용량 ${fmtKw(r.capacityKw)} → ${fmtKw(t.capacityKw)}`);
  if (t.termYears !== r.termYears) out.push(`계약 기간 ${r.termYears}년 → ${t.termYears}년`);
  if ('unitPrice' in t && t.unitPrice !== r.unitPrice)
    out.push(`PPA 단가 ${r.unitPrice > 0 ? `₩${fmtNum(r.unitPrice, 1)}` : '-'} → ₩${fmtNum(t.unitPrice, 1)}/kWh`);
  if (t.installUnit !== (r.installUnit ?? 0)) out.push(`설치 단가 ₩${fmtNum(r.installUnit ?? 0)} → ₩${fmtNum(t.installUnit)}/kW`);
  if (t.extraCost !== (r.extraCost ?? 0)) out.push(`추가 설치비용 ₩${fmtNum(r.extraCost ?? 0)} → ₩${fmtNum(t.extraCost)}`);
  if (t.omAnnual !== (r.omAnnual ?? 0)) out.push(`연간 O&M ₩${fmtNum(r.omAnnual ?? 0)} → ₩${fmtNum(t.omAnnual)}`);
  if ((t.tariffPlan ?? '') !== (r.tariffPlan ?? '')) out.push(`요금제 ${r.tariffPlan ?? '-'} → ${t.tariffPlan ?? '-'}`);
  return out.join(' · ') || undefined;
}

/**
 * 신청 한 건 — 단계(위) · 신청 내용 · 진행 이력 · 협의 채팅(옆).
 * 미팅 단계: 관리자 · 신청한 쪽 둘 다 같은 칸에 조건을 넣고 저장(채팅으로 맞춘다) → 승인 / 반려는 관리자, 신청 취소는 신청한 쪽. 미팅 완료 버튼은 없다(2026-10-12)
 */
function TradeWorkspace({ r, list }: { r: TradeRequest; list: string }) {
  const role = useTradingRole();
  const addToast = useToastStore((s) => s.add);
  const updateTerms = useTradingPocStore((s) => s.updateTerms);
  const approve = useTradingPocStore((s) => s.approveRequest);
  const reject = useTradingPocStore((s) => s.rejectRequest);
  const cancelConfirm = useTradingPocStore((s) => s.cancelConfirm);

  const active = IN_TALK.includes(r.status);
  const contractOfReq = useTradingPocStore((st) => st.contracts.find((x) => x.id === r.contractId));
  const isMine = isMineOf(role, r);
  const admin = role.isAdmin && active;
  // 접수(SUBMITTED): 조건 칸 없음 — 신청한 쪽은 신청 취소, 관리자는 미팅 확정 / 반려
  // 미팅(REVIEW): 관리자가 오프라인에서 정한 조건(금액)을 넣고 저장 → [조건 확정] → 전자서명. 신청한 쪽은 같은 화면에서 값을 보고, 서명 때 확인한다. 신청 취소(사유)는 서명 전까지
  const received = r.status === 'SUBMITTED';
  // 나는 관리자 쪽인지 기업 쪽인지(당사자가 아니면 없음)
  const mySide = role.isAdmin ? 'admin' : isMine ? 'company' : null;
  // 조건을 고칠 수 있는 쪽 — 처음은 관리자, 조건 변경을 누르면 누른 쪽. 확정하면 못 고친다(조건 변경으로 다시 연다)
  const editing = r.status === 'REVIEW' && !r.termsConfirmedAt && !!mySide && editorSide(r) === mySide;
  const confirmMeeting = useTradingPocStore((s) => s.confirmMeeting);
  const [meetDate, setMeetDate] = useState(r.surveyDate ?? '');

  const [draft, setDraft] = useState<Draft>(() => draftOf(r));
  const saved = draftOf(r);
  const dirty = (Object.keys(saved) as (keyof Draft)[]).some((k) =>
    TEXT_KEYS.includes(k) ? draft[k] !== saved[k] : (Number(draft[k]) || 0) !== (Number(saved[k]) || 0),
  );
  const n = (k: keyof Draft) => Number(draft[k]) || 0;
  const self = r.kind === 'SELF_CONSUMPTION';
  // 필수 — 설치 용량 · 계약 기간 · 설치 단가 · 연간 O&M · 요금제 (PPA 는 PPA 단가도). 추가 설치비용만 선택
  const low = (k: Exclude<keyof Draft, 'tariffPlan'>) => (draft[k] !== '' && n(k) < TERM_LIM[k][0] ? `${TERM_LIM[k][0].toLocaleString('ko-KR')} 이상` : undefined);
  const valid =
    inLim(n('capacityKw'), TERM_LIM.capacityKw) &&
    inLim(n('termYears'), TERM_LIM.termYears) &&
    inLim(n('installUnit'), TERM_LIM.installUnit) &&
    inLim(n('omAnnual'), TERM_LIM.omAnnual) &&
    !!draft.tariffPlan &&
    (self || inLim(n('price'), TERM_LIM.price));
  // 승인 — 조건이 저장돼 있어야(미팅 완료 같은 버튼은 없다. 미팅은 채팅으로, 값은 여기에)
  const termsSaved = r.capacityKw > 0 && r.termYears > 0 && !!r.installUnit && !!r.omAnnual && !!r.tariffPlan && (self || r.unitPrice > 0);
  const confirmTerms = useTradingPocStore((s) => s.confirmTerms);
  const canConfirm = !dirty && termsSaved && !r.termsConfirmedAt; // 조건 확정 → 상대 동의
  const agreeOpen = r.status === 'REVIEW' && !!r.termsConfirmedAt; // 동의 대기
  // 상대가 확정해 보낸 조건 — 내가 동의 / 조건 변경 / 반려
  const toAgree = agreeOpen && !!mySide && confirmedSide(r) !== mySide;

  // 신청 수정 — 신청한 쪽이 신청 때 넣은 값을 고친다. 관리자가 미팅을 확정하기 전까지 몇 번이든(오타를 고치려고 반려하고 다시 신청하지 않게, 2026-11-30 사용자)
  // 버튼 이름은 변경·해지에서 보낸 쪽이 자기 값을 고칠 때와 같은 '조건 변경'. 아직 상대가 받은 값이 아니라 확인창 · 바뀐 칸 표시(노란색)는 없다
  const canFix = !role.isAdmin && isMine && received;
  const fixOf = (x: TradeRequest) => ({
    capacity: x.capacityKw > 0 ? String(x.capacityKw) : '',
    surveyDate: x.surveyDate ?? '',
    name: x.contact?.name ?? '',
    phone: x.contact?.phone ?? '',
    email: x.contact?.email ?? '',
    note: x.note ?? '',
  });
  const [fixing, setFixing] = useState(false);
  const [fix, setFix] = useState(() => fixOf(r));
  const updateRequestInput = useTradingPocStore((s) => s.updateRequestInput);
  const fixCap = Number(fix.capacity) || 0;
  // 거래 신청과 같은 규칙 · 같은 문구
  const fixErr = {
    capacity: fix.capacity && fixCap < REQUEST_LIMIT.capacity[0] ? `${REQUEST_LIMIT.capacity[0]} kW 이상` : undefined,
    name: fix.name.trim() && !lenOk(fix.name, REQUEST_LIMIT.name) ? `${REQUEST_LIMIT.name[0]}~${REQUEST_LIMIT.name[1]}자` : undefined,
    phone: fix.phone.trim() && !lenOk(fix.phone, REQUEST_LIMIT.phone) ? `${REQUEST_LIMIT.phone[0]}~${REQUEST_LIMIT.phone[1]}자` : undefined,
    email: fix.email.trim() && !EMAIL_RE.test(fix.email.trim()) ? '이메일 형식' : undefined,
    surveyDate: fix.surveyDate && fix.surveyDate < localToday() && fix.surveyDate !== (r.surveyDate ?? '') ? '금일 이후' : undefined,
  };
  const fixValid =
    fixCap >= REQUEST_LIMIT.capacity[0] &&
    fixCap <= REQUEST_LIMIT.capacity[1] &&
    lenOk(fix.name, REQUEST_LIMIT.name) &&
    lenOk(fix.phone, REQUEST_LIMIT.phone) &&
    !fixErr.email &&
    !!fix.surveyDate &&
    !fixErr.surveyDate;
  const fixSaved = fixOf(r);
  const fixDirty = (Object.keys(fixSaved) as (keyof typeof fixSaved)[]).some((k) => fix[k].trim() !== fixSaved[k].trim());
  const fixEdit: TermsEdit | undefined =
    canFix && fixing
      ? {
          capacity: (
            <Input
              label="희망 설치 용량 (kW)"
              inputMode="decimal"
              required
              error={fixErr.capacity}
              value={fix.capacity}
              onChange={(e) => setFix((d) => ({ ...d, capacity: capInput(e.target.value) }))}
            />
          ),
          meetDate: (
            <Input
              label="미팅 희망일"
              type="date"
              required
              min={localToday()}
              error={fixErr.surveyDate}
              value={fix.surveyDate}
              onChange={(e) => setFix((d) => ({ ...d, surveyDate: e.target.value }))}
            />
          ),
          contact: (
            <>
              <Input label="이름" required maxLength={REQUEST_LIMIT.name[1]} error={fixErr.name} value={fix.name} onChange={(e) => setFix((d) => ({ ...d, name: e.target.value }))} />
              <Input label="연락처" type="tel" required error={fixErr.phone} value={fix.phone} onChange={(e) => setFix((d) => ({ ...d, phone: phoneInput(e.target.value) }))} />
              <Input label="이메일" type="email" maxLength={REQUEST_LIMIT.email} error={fixErr.email} value={fix.email} onChange={(e) => setFix((d) => ({ ...d, email: e.target.value }))} />
            </>
          ),
        }
      : undefined;
  const saveFix = () => {
    updateRequestInput(r.id, {
      capacityKw: fixCap,
      surveyDate: fix.surveyDate || undefined,
      contact: { name: fix.name.trim(), phone: fix.phone.trim(), email: fix.email.trim() || undefined },
      note: fix.note.trim() || undefined,
    });
    addToast('success', `${r.no} 조건 변경`);
    setFixing(false);
  };

  const [rejectOpen, setRejectOpen] = useState(false);
  // 조건 변경 확인창 — 관리자 · 기업 같은 창
  const [adminUnconfirm, setAdminUnconfirm] = useState(false);
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState<'approve' | null>(null);

  const set = (k: Exclude<keyof Draft, 'tariffPlan'>) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setDraft((d) => ({ ...d, [k]: numIn(e.target.value, TERM_LIM[k]) }));
  const money = (k: 'installUnit' | 'extraCost' | 'omAnnual', label: string, required?: boolean) => (
    <Input
      label={label}
      inputMode="numeric"
      required={required}
      error={low(k)}
      value={draft[k] ? Number(draft[k]).toLocaleString('ko-KR') : ''}
      onChange={(e) => setDraft((d) => ({ ...d, [k]: numIn(e.target.value, TERM_LIM[k]) }))}
    />
  );
  const edit: TermsEdit | undefined = editing
    ? {
        // 미팅일은 관리자만 고친다(조건 변경으로 기업이 고칠 때는 조건 칸만)
        meetDate: !role.isAdmin ? undefined : (
          <Input
            label="미팅일"
            type="date"
            min={localToday()}
            value={meetDate}
            onChange={(e) => {
              setMeetDate(e.target.value);
              // 지난 날은 저장하지 않는다 — 금일부터
              if (e.target.value && e.target.value >= localToday()) confirmMeeting(r.id, e.target.value);
            }}
          />
        ),
        capacity: (
          <Input label="설치 용량 (kW)" inputMode="decimal" required error={low('capacityKw')} value={draft.capacityKw} onChange={set('capacityKw')} />
        ),
        term: <Input label="계약 기간 (년)" inputMode="numeric" required error={low('termYears')} value={draft.termYears} onChange={set('termYears')} />,
        price: <Input label="PPA 단가 (₩/kWh)" inputMode="decimal" required error={low('price')} value={draft.price} onChange={set('price')} />,
        installUnit: money('installUnit', '설치 단가 (원/kW)', true),
        extraCost: money('extraCost', '추가 설치비용 (원)'),
        omAnnual: money('omAnnual', '연간 O&M (원/년)', true),
        tariffPlan: (
          <Select
            label="요금제"
            required
            options={[{ value: '', label: '선택' }, ...Object.values(PLAN_LABEL).map((l) => ({ value: l, label: l }))]}
            value={draft.tariffPlan}
            onChange={(e) => setDraft((d) => ({ ...d, tariffPlan: e.target.value }))}
          />
        ),
      }
    : undefined;

  const save = () => {
    const t = termsOfDraft(draft, r);
    updateTerms(r.id, t, changeNote(r, t), role.party);
    addToast('success', `${r.no} 조건 저장`);
  };

  // 단계별 처리 — 신청 내용 위에 고정
  // 지금 상태 — 신청 내용 안 첫 줄에(제목 · 버튼 자리가 아니라)
  const stageLabel = received
    ? '미팅 확정 대기'
    : r.status === 'REVIEW'
      ? agreeOpen
        ? '동의 대기'
        : termsSaved
          ? '조건 확정 대기'
          : '조건 입력 중'
      : r.status === 'APPROVED'
        ? '전자서명 대기'
        : undefined;
  const actions = (
    <>
      {toAgree && (
        <Button size="sm" onClick={() => setConfirm('approve')}>
          동의
        </Button>
      )}
      {/* 조건 변경 — 양쪽 다 같은 버튼. 누른 쪽의 조건 칸이 입력으로 바뀌고, 고쳐서 다시 확정하면 상대가 바뀐 칸을 보고 동의 */}
      {agreeOpen && !!mySide && (
        <Button size="sm" variant="secondary" onClick={() => setAdminUnconfirm(true)}>
          조건 변경
        </Button>
      )}
      {admin && received && (
        <>
          <label className="flex items-center gap-2 text-sm text-slate-400">
            미팅일
            <input
              type="date"
              min={localToday()}
              value={meetDate}
              onChange={(e) => setMeetDate(e.target.value)}
              className="h-8 rounded-md bg-white/[0.04] px-2 text-sm text-white ring-1 ring-white/[0.08] [color-scheme:dark] focus:outline-none focus:ring-primary/60"
            />
          </label>
          <Button
            size="sm"
            disabled={!meetDate || meetDate < localToday()}
            onClick={() => {
              confirmMeeting(r.id, meetDate);
              addToast('success', `${r.no} 미팅 확정 ${meetDate}`);
            }}
          >
            미팅 확정
          </Button>
        </>
      )}
      {editing && (
        <>
          <Button size="sm" variant="secondary" disabled={!dirty} onClick={() => setDraft(saved)}>
            취소
          </Button>
          <Button size="sm" variant="secondary" disabled={!dirty || !valid} onClick={save}>
            저장
          </Button>
          <Button
            size="sm"
            disabled={!canConfirm}
            onClick={() => {
              confirmTerms(r.id, role.party);
              addToast('success', `${r.no} 조건 확정 — 동의 대기`);
            }}
          >
            조건 확정
          </Button>
        </>
      )}
      {admin && (
        <Button
          size="sm"
          variant="danger"
          onClick={() => {
            setReason('');
            setRejectOpen(true);
          }}
        >
          반려
        </Button>
      )}
      {/* 조건 변경(신청 수정) — 신청한 쪽, 미팅 확정 전까지. 누르면 신청 때 넣은 칸이 입력으로 바뀌고 취소 · 저장 */}
      {canFix && !fixing && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setFix(fixOf(r));
            setFixing(true);
          }}
        >
          조건 변경
        </Button>
      )}
      {canFix && fixing && (
        <>
          <Button size="sm" variant="secondary" onClick={() => setFixing(false)}>
            취소
          </Button>
          <Button size="sm" disabled={!fixDirty || !fixValid} onClick={saveFix}>
            저장
          </Button>
        </>
      )}
      {!role.isAdmin && isMine && (active || r.status === 'APPROVED') && (
        <Button
          size="sm"
          variant="danger"
          onClick={() => {
            setReason('');
            setRejectOpen(true);
          }}
        >
          반려
        </Button>
      )}
    </>
  );

  return (
    <div className="grid items-start gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        {/* 제목 · 단계 */}
        <div className="rounded-xl bg-[#0d1520] p-5 ring-1 ring-white/[0.06]">
          <div className="flex items-start gap-3">
            <BackButton href={list} label="거래 이력으로" />
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-white">
                {r.consumerCompanyName} · {kindLabel(r.kind)}
              </h1>
              <p className="mt-1 text-sm text-slate-400 tabular-nums">
                {r.no} · {fmtKw(r.capacityKw)}{r.termYears > 0 ? ` · ${r.termYears}년` : ''} · 접수 {fmtDate(r.submittedAt)} · 신청{' '}
                {r.applicantCompanyName} ({PARTY_LABEL[r.applicant]})
              </p>
            </div>
          </div>
          <TradeStepper r={r} className="mt-5" />
        </div>

        <SectionCard title="신청 내용" actions={actions}>
          <div className="grid grid-cols-3 gap-4">
            {agreeOpen ? (
              <Info label="진행" value={`${confirmedSide(r) === 'admin' ? '관리자' : r.applicantCompanyName} 조건 확정 ${fmtDateTime(r.termsConfirmedAt!)} · ${toAgree ? '확인' : '동의 대기'}`} className="col-span-3" />
            ) : (
              stageLabel && <Info label="진행" value={stageLabel} className="col-span-3" />
            )}
            <TermsInfo x={editing ? { ...r, ...termsOfDraft(draft, r) } : r} edit={edit ?? fixEdit} showChanges={agreeOpen && !editing} />
            {/* 반려 — 누가(보낸 쪽인지 받은 쪽인지) · 언제 · 사유 */}
            {r.status === 'REJECTED' && (() => {
              const e = [...r.events].reverse().find((x) => x.label === '반려');
              const who = !e ? '' : e.by === 'spc' ? '관리자' : r.applicantCompanyName;
              return <Info label="반려" value={[who, e ? fmtDateTime(e.at) : '', r.rejectReason].filter(Boolean).join(' · ')} className="col-span-3" />;
            })()}
            {/* 조건 변경로 돌아온 건 — 누가 · 언제 · 사유. 다시 조건을 확정하면 내려간다 */}
            {r.status === 'REVIEW' && r.returnedAt && !r.termsConfirmedAt && (
              <Info
                label="조건 변경"
                value={`${r.returnedBy === 'spc' ? '관리자' : r.applicantCompanyName} · ${fmtDateTime(r.returnedAt)} · 조건 변경 중`}
                className="col-span-3"
              />
            )}
            {fixEdit ? (
              <div className="col-span-3">
                <Textarea label="비고" maxLength={REQUEST_LIMIT.note} value={fix.note} onChange={(e) => setFix((d) => ({ ...d, note: e.target.value }))} rows={3} className="resize-none" />
              </div>
            ) : (
              r.note && <Info label="비고" value={r.note} className="col-span-3" />
            )}
          </div>
        </SectionCard>

        <HistoryCard>
          <EventTimeline events={r.events} companyName={r.consumerCompanyName} signs={signsOfContract(contractOfReq)} />
        </HistoryCard>
      </div>

      <ChatPanel r={r} canSend={active && (role.isAdmin || isMine)} />

      {/* 조건 변경 — 관리자 · 기업 같은 확인창. 미팅으로 돌아가 관리자가 조건 칸을 고치고 다시 확정, 상대가 다시 동의. 이유는 협의 채팅으로 */}
      <ConfirmDialog
        open={adminUnconfirm}
        onClose={() => setAdminUnconfirm(false)}
        onConfirm={() => {
          cancelConfirm(r.id, role.party);
          addToast('success', `${r.no} 조건 변경`);
          setAdminUnconfirm(false);
        }}
        title="조건 변경"
        message="확정된 조건을 변경합니다."
        confirmLabel="조건 변경"
      />


      {/* 반려 — 관리자 · 신청한 쪽 누구든 사유를 적고. 반려는 그만두는 것(끝) */}
      <Modal open={rejectOpen} onClose={() => setRejectOpen(false)} title="신청 반려" size="sm">
        <div className="space-y-4">
          <Textarea
            label="반려 사유"
            maxLength={TEXT_MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            className="resize-none"
          />
          <ModalFooter>
            <Button variant="secondary" onClick={() => setRejectOpen(false)}>
              취소
            </Button>
            <Button
              variant="danger"
              disabled={!reason.trim()}
              onClick={() => {
                reject(r.id, reason.trim(), role.party);
                addToast('success', `${r.no} 반려`);
                setRejectOpen(false);
              }}
            >
              반려
            </Button>
          </ModalFooter>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          approve(r.id);
          addToast('success', `${r.no} 동의 — 전자서명 대기`);
          setConfirm(null);
        }}
        title="동의"
        message={`${r.no} 조건에 동의합니다. 전자서명으로 넘어갑니다.`}
        confirmLabel="동의"
        variant="primary"
      />
    </div>
  );
}

/** 협의 채팅 — 오른쪽 */
function ChatPanel({ r, canSend }: { r: TradeRequest; canSend: boolean }) {
  const role = useTradingRole();
  const addMessage = useTradingPocStore((s) => s.addMessage);
  const [text, setText] = useState('');
  const send = () => {
    const t = text.trim();
    if (!t) return;
    addMessage(r.id, role.party, role.companyName, t);
    setText('');
  };
  const messages = r.messages ?? [];
  return (
    <div className="flex h-[640px] flex-col rounded-xl bg-[#0d1520] ring-1 ring-white/[0.06] lg:sticky lg:top-6">
      <div className="border-b border-white/[0.06] px-5 py-3">
        <h3 className="text-md font-semibold text-white">협의 채팅</h3>
      </div>
      <ul className="flex-1 space-y-2 overflow-y-auto p-4">
        {messages.length === 0 && <li className="pt-8 text-center text-sm text-slate-500">메시지 없음</li>}
        {messages.map((m, i) => {
          const me = m.by === role.party && m.byName === role.companyName;
          return (
            <li key={i} className={cn('flex', me ? 'justify-end' : 'justify-start')}>
              <div
                className={cn(
                  'max-w-[85%] rounded-lg px-3 py-2 text-sm',
                  me ? 'bg-primary/20 text-white' : 'bg-white/[0.06] text-slate-200',
                )}
              >
                <p className="text-xs text-slate-400">
                  {m.byName} · {fmtDateTime(m.at)}
                </p>
                <p className="mt-0.5 whitespace-pre-wrap">{m.text}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {canSend && (
        <div className="flex gap-2 border-t border-white/[0.06] p-3">
          <input
            value={text}
            maxLength={TEXT_MAX}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) send();
            }}
            placeholder="메시지 입력"
            className="h-9 flex-1 rounded-md bg-white/[0.04] px-3 text-sm text-white ring-1 ring-white/[0.08] focus:outline-none focus:ring-primary/60"
          />
          <Button size="sm" onClick={send} disabled={!text.trim()} aria-label="보내기">
            <Send size={14} />
          </Button>
        </div>
      )}
    </div>
  );
}
