/**
 * 전력거래 POC 스토어 — 신청·계약·변경해지·문서 전부를 브라우저(localStorage)에 들고,
 * 화면의 모든 행동(검토·승인·서명·변경·문서 등록)이 즉시 반영된다.
 * 시드 버전이 바뀌면 저장된 데모 데이터를 버리고 새 시드로 시작한다.
 *
 * 정적 export 라 서버에서는 시드 그대로, 브라우저에서 useHydrateTradingPoc() 가 저장본을 올린다.
 */
import { NEW_PLANT_ID_BASE } from '@/constants/plant-mapping';
import { create } from 'zustand';
import { CO, CONSUMERS, GENERATOR_COMPANIES, SIGNER_OF, addYears, ev, firstOfNextMonth, iso, seedChanges, seedContracts, seedRequests, seedTermsOf } from '@/data/trading';
import { isDocMode } from '@/lib/demo-mode';
import { registerPlantStarts, unitMonthKwh } from '@/lib/generation';
import { DOC_FILE } from '@/data/documents';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useEffect } from 'react';
import { ssrSafeStorage } from '@/lib/ssr-storage';
import type { PlantContractKind } from '@/types/monitoring';
import type { PpaSettlement } from '@/types/ppa';
import type {
  ChangeSign,
  ChangeTerms,
  SignMark,
  ChangeStage,
  ChangeType,
  Contract,
  ContractChange,
  DocCategory,
  Party,
  TradeDocument,
  TradeRequest,
  TradeRequestStatus,
} from '@/types/trading-poc';
import { signatureImage } from '@/lib/demo-signature';

// 시드(계약 · 신청 · 변경 · 해지의 처음 값)는 data/trading 에 있다 — 화면들이 여기서 가져다 쓰던 이름은 그대로 내보낸다
export { CO, CONSUMERS, GENERATOR_COMPANIES, seedTermsOf };

export const SEED_VERSION = 124; // 124 — 2026-12-01 용인금속 304.64 kW. 123 — 2026-11-30 미포테크 · 계약 없는 기업(여천테크)은 운영용에도 있는 기업. 122 — 2026-11-30 데이터 모드(운영용 = 실제 승인 계약만 / 화면설계서용 = 모든 경우). 121 — 2026-11-30 세금계산서 샘플 위치(public/docs/samples). 120 — 2026-11-30 청구서 사용량 = 통합관제 발전량(lib/generation) — 따로 두던 월 발전시간 표 뺌. 119 — 2026-11-30 관리자 신청 해지 2건의 사유를 '미납'에서 바꿈(청구 상태와 어긋남). 118 — 2026-11-30 PPA 최근 승인(신규)은 미포테크 — 한일튜브 PPA 서명일은 원래 날(2025-02-20). 117 — 2026-11-30 거래 이력에서 관리자 쪽은 '조건 확정'(조건 동의는 신청한 쪽만) · 변경 시드에 남은 옛 단계 줄 삭제. 116 — 2026-11-30 연간 O&M 금액 · 문장 속 금액도 용량 × 설치 단가 × 비율로 계산. 115 — 2026-11-30 기업명 · 주소 · 용량은 기업 기준표(demo-companies)에서, 한일튜브 PPA 는 329.6 kW 하나(50 · 200 kW 신청 · 계약을 그 값으로). 114 — 2026-11-30 용인금속 304 kW(152 kW 자가소비 계약 2건을 합친 값, 사용자) · 연간 O&M 도 그 용량으로. 113 — 2026-11-24 PPA 계약만 있는 기업 미포테크(100 kW, CT-2026-0016). 112 — 2026-11-20 청구서 알림 데모 다시 시작(발행 예정 D-5 · 발행). 111 — 2026-11-20 납부 기한 = 청구일 + 30일 이상. 110 — 2026-11-20 수익 · 정산 데모 2026-05부터. 109 — 2026-11-20 청구서 2026-10 발행 전(청구일 2026-11-25) · 2026-09 납부 대기, 기본 청구일 익월 10일. 108 — 2026-11-19 세금계산서 데모 원본에 샘플 표시. 107 — 2026-11-19 세금계산서 원본은 관리자가 올림(확정). 106 — 2026-11-19 세금계산서 원본은 관리자가 올림. 105 — 2026-11-19 변경 데모 신청 접수 글자를 변경 조건 꼴로. 104 — 2026-11-19 승인 알림 — 두 건은 기업이 마지막 서명(관리자가 받음). 103 — 2026-11-19 변경 데모 이력에서 옛 단계(조건 입력 · 조건 동의) 뺌. 102 — 2026-11-19 변경·해지 합의서 서명도 펜으로 그린 사인. 101 — 2026-11-19 조건 변경 데모 4건 모두 바뀐 칸 2개. 100 — 2026-11-19 고쳐 보낸 건 협의 채팅에 조건 확정 줄. 99 — 2026-11-19 관리자 → 기업 건은 로그인 계정 있는 기업(한길 · 한일튜브)으로. 98 — 2026-11-19 조건 변경 4가지 추가(신청 단계 = 신청 4 + 조건 변경 4). 97 — 2026-11-19 변경 신청 자가소비 · PPA × 양방향(4건 모두 신청). 96 — 2026-11-19 변경 신청 단계 4건만(자가소비 · PPA × 받는 쪽). 95 — 2026-11-18 전자서명도 자가소비 · PPA × 방향 하나씩(관리자 신청 · 기업 동의 건). 94 — 2026-11-18 변경 신청은 자가소비 · PPA × 받는 쪽 하나씩, 나머지는 조건 변경 4가지. 93 — 2026-11-18 변경 항목 기간 · 단가 · 연간 O&M 셋, 용량 변경 데모 → O&M. 92 — 2026-11-18 희망 해지일 · 변경 적용일 없음. 91 — 2026-11-18 변경에 조건 확정 없음 — 조건 변경 팝업에서 고쳐 바로 보냄. 90 — 2026-11-18 변경 3단계(신청 → 전자서명 → 승인), 조건 변경은 누른 쪽이 고침. 89 — 2026-11-18 변경은 구분 하나(단가 · 용량 · 기간 → 변경), 요금제 데모 선택Ⅰ. 88 — 2026-11-18 관리자 신청 변경 PPA · 해지 자가소비 추가(신청 8가지). 87 — 2026-11-18 관리자가 신청한 변경 · 해지 데모. 86 — 2026-11-18 변경·해지 모든 경우, 취소 뺌, 예전 PPA 계약(해지). 85 — 2026-11-18 데모 서명은 사람 이름의 펜 서명(직접 서명). 84 — 2026-11-18 한일튜브 PPA 새 승인 건 빼고 원래 계약에 신규. 83 — 2026-11-18 건호이엔씨 옛 계약 · 옛 신청 · 해지 신청 뺌(신규 승인과 중복). 82 — 2026-11-18 최근 승인 2건(건호이엔씨 자가소비 · 한일튜브 PPA) — 거래 승인 '신규'. 79 — 2026-11-18 최근 승인 2건 뺌(건호이엔씨 · 한일튜브 PPA 계약 중복). 80 — 2026-11-18 최근 승인 2건(건호이엔씨 자가소비 · 한일튜브 PPA) — 거래 승인 '신규'. 79 — 2026-11-17 자동 채팅 글 짧게. 78 — 2026-11-17 조건 변경은 누른 쪽이 고쳐 다시 확정(termsConfirmedBy), 상대는 바뀐 칸 보고 동의. 77 — 2026-11-17 '확정 취소' → '조건 변경'. 76 — 2026-11-17 전자서명 4건(자가소비 · PPA × 관리자 먼저 / 기업 먼저), 둘 다 서명 전(건호이엔씨 · 한일튜브 PPA) 뺌. 75 — 2026-11-17 전자서명 경우의 수 4건(한길 · 용인금속 · 한일튜브 PPA 2) 추가, 반려는 2건(자가소비 · PPA)만. 74 — 2026-11-17 미팅 4가지(자가소비 · PPA × 보낸 것 · 받은 것) — PPA 조건 변경로 돌아온 건(id 21). 73 — 2026-11-17 한일튜브 PPA(id 5) 조건 변경 뒤 다시 확정 — 발전사업자 화면에서 바뀐 칸 표시. 72 — 2026-11-17 조건 변경는 양쪽 확인창(사유 칸 없음, 이유는 채팅). 71 — 2026-11-17 용인금속(id 20) 조건 변경 뒤 다시 확정 — 바뀐 연간 O&M 노란색. 70 — 2026-11-17 조건 변경(관리자 · 기업 양쪽, 사유 → 미팅으로) — 태성산업(id 15)이 조건 변경한 샘플. 69 — 2026-11-17 자가소비 조건 확정(용인금속) · 해지 반려(태성산업) 샘플 — 알림마다 그 상태의 줄이 있게. 68 — 2026-10-14 세금계산서 원본 1건(한일튜브 PPA 2026-09). 67 — 2026-10-14 변경·해지 신청은 모두 기업(태성산업 · 한길 · 용인금속 진행 이력). 66 — 2026-10-14 받는 쪽은 변경 동의 / 해지 동의, 승인은 마지막에만. 65 — 2026-10-13 관리자는 변경·해지 신청 안 함(받아서 승인 · 반려 · 서명만), 신청 단계엔 합의서 · 서명 없음. 63 — 2026-10-13 한일튜브 해지 신청(CH-2026-0014). 62 — 2026-10-13 관리자가 신청한 해지(용인금속, 전자서명 1/2). 61 — 2026-10-13 해지: 신청 → 전자서명 → 해지 승인, 문서 분류 변경 합의서 · 해지 합의서. 60 — 2026-10-13 해지 완료 1건(한길 예전 계약 CT-2024-0001 · CH-2025-0001). 59 — 2026-10-13 해지 3칸 · 상태 해지. 58 — 2026-10-13 신청 상태 PPA(CH-2026-0012) 추가. 57 — 2026-10-13 변경 조건은 지금 계약 값으로 시작. 56 — 2026-10-13 변경: 변경 동의 → 조건 입력(관리자) → 조건 동의 → 전자서명 → 승인. 55 — 2026-10-13 변경·해지 동의 → 변경 동의 / 해지 동의. 54 — 2026-10-13 승인된 변경·해지 합의서(서명본) 시드. 53 — 2026-10-13 변경·해지도 신청 접수 → 동의 → 전자서명 → 승인 완료. 52 — 2026-10-13 진행 이력 조건 동의(관리자 · 신청한 쪽) → 전자서명 → 승인 완료, 표시 SPC → 관리자. 51 — 2026-10-13 진행 이력 '승인'은 양측 서명 완료만, 동의는 '조건 동의'. 50 — 2026-10-13 서명 흔적(그림 · 이름) 저장. 49 — 2026-10-13 전자서명 자가소비(건호) · PPA(한일튜브) 1건씩. 48 — 2026-10-13 연간 O&M % → 금액(원/년). 47 — 2026-10-13 신청 상태 자가소비(한길) · PPA(한일튜브) 1건씩. 46 — 2026-10-12 거래 5단계(접수 → 미팅 → 승인 → 전자서명 → 체결) · 조건 = 용량 · 기간 · 단가 하나 (저장본 다시 시작)

/** 계약 기간 기본값 — onsite 20년 · 자가소비 10년 */
export const defaultTermYears = (kind: PlantContractKind) => (kind === 'ONSITE' ? 20 : 10);

const DEFAULT_PRICE: Record<PlantContractKind, number> = { ONSITE: 138, SELF_CONSUMPTION: 28 };
export const defaultUnitPrice = (kind: PlantContractKind) => DEFAULT_PRICE[kind];

/** 계약의 지금 조건 — 변경 조건의 '현재' */
export const changeTermsOf = (c: Contract): ChangeTerms => ({
  capacityKw: c.capacityKw,
  termYears: c.termYears,
  unitPrice: c.kind === 'ONSITE' ? c.unitPrice : 0,
  installUnit: c.installUnit,
  extraCost: c.extraCost ?? 0,
  omAnnual: c.omAnnual,
  tariffPlan: c.tariffPlan,
});
/** 바뀐 칸만 한 줄로 — '단가 ₩138 → ₩140 · 계약 기간 20년 → 22년' */
export function changeSummary(before: ChangeTerms, after: ChangeTerms, kind: Contract['kind']): string {
  const w = (n?: number) => `₩${Math.round(n ?? 0).toLocaleString('ko-KR')}`;
  const out: string[] = [];
  if (before.termYears !== after.termYears) out.push(`계약 기간 ${before.termYears}년 → ${after.termYears}년`);
  if (kind === 'ONSITE' && before.unitPrice !== after.unitPrice) out.push(`PPA 단가 ₩${before.unitPrice} → ₩${after.unitPrice}/kWh`);
  if ((before.omAnnual ?? 0) !== (after.omAnnual ?? 0)) out.push(`연간 O&M ${w(before.omAnnual)} → ${w(after.omAnnual)}/년`);
  return out.join(' · ');
}
/** 시드 — 예전 단가 · 용량 · 기간 변경을 '변경' 하나로. 신청 값(terms)이 없으면 바꾸자던 한 칸을 지금 조건에 얹는다 */
function asOneChange(ch: ContractChange, contracts: Contract[]): ContractChange {
  if (ch.type === 'TERMINATE' || ch.type === 'CHANGE') return ch;
  const c = contracts.find((x) => x.id === ch.contractId);
  if (!c) return ch;
  const termsBefore = ch.termsBefore ?? changeTermsOf(c);
  const terms = ch.stage === 'TERMS' || !ch.terms ? termsFromRequest(c, ch) : ch.terms;
  return { ...ch, type: 'CHANGE', termsBefore, terms };
}
/** 시드 — 변경 3단계로 맞춤(누가 값을 보냈는지 · 고치는 중인지) */
function asThreeStep(ch: ContractChange): ContractChange {
  if (ch.type !== 'CHANGE' || ch.status !== 'REQUESTED' || ch.stage === 'SIGN') return ch;
  if (ch.stage === 'TERMS') return { ...ch, stage: 'AGREE', proposedBy: ch.requestedBy, editingBy: undefined };
  if (ch.stage === 'AGREE') return { ...ch, proposedBy: ch.proposedBy ?? 'spc' };
  return { ...ch, stage: 'AGREE', proposedBy: ch.proposedBy ?? ch.requestedBy };
}
/** 요청에서 바꾸자는 값을 지금 조건에 얹은 것 — 관리자 조건 입력의 시작값 */
export function termsFromRequest(c: Contract, ch: Pick<ContractChange, 'type' | 'after'> & { terms?: ChangeTerms }): ChangeTerms {
  const t = changeTermsOf(c);
  if (ch.type === 'CHANGE') return ch.terms ? { ...ch.terms } : t;
  const v = Number(ch.after);
  if (ch.type === 'PRICE' && Number.isFinite(v)) return c.kind === 'ONSITE' ? { ...t, unitPrice: v } : { ...t, omAnnual: v };
  if (ch.type === 'CAPACITY' && Number.isFinite(v)) return { ...t, capacityKw: v };
  if (ch.type === 'TERM' && ch.after) {
    // 종료일 → 계약 기간(년) — 시작일부터 종료일 다음 날까지
    const years = Math.round((new Date(ch.after).getTime() + 86_400_000 - new Date(c.startDate).getTime()) / (365.25 * 86_400_000));
    return { ...t, termYears: Math.max(1, years) };
  }
  return t;
}
const LAST_CONFIRMED = '2026-10'; // 2026-11-20 — 2026-10 발행 전(청구일 D-5) · 2026-09 납부 대기
const CURRENT_PERIOD = LAST_CONFIRMED;

/** 월 정산 한 줄 — 계약 조건에 따른 금액 */
export type TradeSettlement = PpaSettlement & {
  consumerCompanyName: string;
  generatorCompanyName: string;
  kind: PlantContractKind;
};

/** 계약 조건 → 그 달 금액(부가세 전). 자가소비 = 연간 O&M 금액 ÷ 12, PPA = 단가 × 사용량 */
export function termsAmount(c: Contract, _period: string, kwh: number): { supply: number; price?: number } {
  if (c.kind === 'SELF_CONSUMPTION' && c.omAnnual) {
    return { supply: Math.round(c.omAnnual / 12) };
  }
  return { supply: Math.round(kwh * c.unitPrice), price: c.unitPrice };
}

/** 청구 상태 — 달이 끝나야 발행되므로 예정은 없다. 마지막 달은 납부 대기, 그 전은 납부 완료 */
/**
 * 청구서 상태 — 작성 중(관리자만 보임) → [발행] → 납부 대기 → [납부 완료](관리자가 입금 확인).
 * 데모(2026-05부터): 2026-10 발행 전(발행할 청구서, 청구일 2026-11-25 · D-5) · 2026-09 납부 대기(기본 청구일 · 납부 기한 그대로) · 2026-05~08 납부 완료
 */
export type BillingStatus = 'DRAFT' | 'BILLED' | 'PAID';
export const billingStatusOf = (period: string): BillingStatus =>
  period === LAST_CONFIRMED ? 'DRAFT' : period === '2026-09' ? 'BILLED' : 'PAID';
/** 청구서 작성 값 — 관리자가 고친 것만 저장한다(없으면 기본값). 키 = 계약 id : 달 */
export interface InvoiceRecord {
  /** (안 씀) 예전 저장본의 사용량 고침 — 사용량은 통합관제 발전량 고정(2026-10-14) */
  kwh?: number;
  /** 정산 차액 — 전월 사용량이 틀렸을 때 이번 청구서에 한 줄(± kWh × 단가). 사유 필수 */
  adjust?: InvoiceAdjust;
  issueDate?: string;
  dueDate?: string;
  bankAccount?: string;
  status?: BillingStatus;
  issuedAt?: string;
  paidAt?: string;
}
export interface InvoiceAdjust {
  /** 바로잡는 달 — YYYY-MM */
  period: string;
  /** 차액 kWh — 더 받을 땐 +, 돌려줄 땐 − */
  kwh: number;
  reason: string;
}
export const invoiceKey = (contractId: number, period: string) => `${contractId}:${period}`;
/** 청구서 — 사용량은 통합관제 발전량 그대로(못 고침). 틀린 달이 있으면 정산 차액 한 줄을 더한다 */
export type Bill = TradeSettlement & {
  billStatus: BillingStatus;
  issueDate: string;
  dueDate: string;
  bankAccount: string;
  meterKwh: number;
  /** 그 달 사용량 금액(사용량 × 단가) */
  usageAmount: number;
  adjust?: InvoiceAdjust;
  /** 정산 차액 금액(차액 kWh × 단가) */
  adjustAmount: number;
  paidAt?: string;
};
export function billOf(s: TradeSettlement, r?: InvoiceRecord): Bill {
  const kwh = s.generationKwh; // 통합관제 발전량 고정
  const usageAmount = Math.round(kwh * s.smpUnitPrice);
  const adjust = r?.adjust && r.adjust.kwh !== 0 ? r.adjust : undefined;
  const adjustAmount = adjust ? Math.round(adjust.kwh * s.smpUnitPrice) : 0;
  const supply = usageAmount + adjustAmount;
  const vat = Math.round(supply * 0.1);
  return {
    ...s,
    meterKwh: s.generationKwh,
    generationKwh: kwh,
    usageAmount,
    adjust,
    adjustAmount,
    supplyAmount: supply,
    vatBase: supply,
    vat,
    total: supply + vat,
    billStatus: r?.status ?? billingStatusOf(s.period),
    issueDate: r?.issueDate ?? issueDateOf(s.period),
    // 납부 기한 — 청구일 + 30일보다 앞이면 30일로(늘린 값만 남는다)
    dueDate: [r?.dueDate ?? '', minDueDateOf(r?.issueDate ?? issueDateOf(s.period))].sort().pop()!,
    bankAccount: r?.bankAccount ?? '',
    paidAt: r?.paidAt,
  };
}
/** 작성일 — 그 달 말일 · 청구일(발행일) — 익월 10일(1일에 사용량 확정, 5일부터 D-5 알림, 2026-11-20 사용자) · 납부 기한 — 청구일 + 30일 이상 */
export const writtenDateOf = (period: string) => {
  const [y = 2026, m = 1] = period.split('-').map(Number);
  return `${period}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
};
export const issueDateOf = (period: string) => nextMonthDay(period, 10);
/** 납부 기한 — 청구일부터 최소 30일(늘리는 것만 됨, 2026-11-20 사용자) */
export const INVOICE_MIN_DUE_DAYS = 30;
export const addDays = (date: string, days: number) => {
  const [y = 2026, m = 1, d = 1] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};
export const minDueDateOf = (issueDate: string) => addDays(issueDate, INVOICE_MIN_DUE_DAYS);
export const dueDateOf = (period: string) => minDueDateOf(issueDateOf(period));
/** 청구일까지 남은 날 — 오늘 기준(지나면 음수). 발행할 청구서 D-day · 발행 예정 알림(D-5부터) */
export const INVOICE_NOTICE_DAYS = 5;
export const daysUntil = (date: string) => {
  const t = new Date();
  const today = Date.UTC(t.getFullYear(), t.getMonth(), t.getDate());
  const [y = 2026, m = 1, d = 1] = date.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - today) / 86_400_000);
};
/** 오늘 — YYYY-MM-DD(이 컴퓨터 날짜) */
export const todayDate = () => {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};
/** 청구일이 되어 기업에 나갔는지 — 발행을 눌러도 청구일이 미래면 그날 나간다(예약, 상태는 그대로 '발행', 2026-11-20 사용자) */
export const isInvoiceOut = (b: { billStatus: string; issueDate: string }) => b.billStatus !== 'DRAFT' && daysUntil(b.issueDate) <= 0;
/** D-5 · D-day · D+3(지남) */
export const dDayLabel = (n: number) => (n > 0 ? `D-${n}` : n === 0 ? 'D-day' : `D+${-n}`);

/** 수익 · 정산(청구서 · 세금계산서) 데모는 2026-05부터 — 그 전 달은 보이지 않게(데이터 많아지지 않게, 2026-11-20 사용자) */
export const BILLING_FROM = '2026-05';
export const billingSettlementsOf = (contracts: Contract[]) => settlementsOf(contracts).filter((s) => s.period >= BILLING_FROM);

export function settlementsOf(contracts: Contract[]): TradeSettlement[] {
  const out: TradeSettlement[] = [];
  let id = 1;
  for (const c of contracts) {
    if (c.status === 'PENDING_SIGN' || c.kind !== 'ONSITE') continue; // 자가소비는 월 청구 없음(O&M 은 계약에 포함)
    // 계약 시작 달부터 지금(또는 해지 달)까지 — 해마다(연도별 보기, 2026-10-13)
    const firstMonth = c.startDate.slice(0, 7);
    const lastMonth = c.terminatedAt ? c.terminatedAt.slice(0, 7) : CURRENT_PERIOD;
    const periods: string[] = [];
    for (let y = Number(firstMonth.slice(0, 4)); y <= Number(lastMonth.slice(0, 4)); y++)
      for (let m = 1; m <= 12; m++) periods.push(`${y}-${String(m).padStart(2, '0')}`);
    for (const period of periods) {
      if (period < firstMonth || period > lastMonth) continue;
      // 사용량 = 통합관제 발전량(src/lib/generation.ts) — 그 발전소의 PPA 설비 몫, 인버터가 꺼진 시간은 0. 데이터 마켓 · 온실가스와 같은 값
      const kwh = unitMonthKwh(c.plantId ?? 0, c.capacityKw, c.kind, period);
      const t = termsAmount(c, period, kwh);
      const supply = t.supply;
      const vat = Math.round(supply * 0.1);
      const tradeFee = 0;
      out.push({
        id: id++,
        contractId: c.id,
        contractNumber: c.no,
        plantId: c.plantId ?? 0,
        plantName: c.plantName,
        period,
        status: period <= LAST_CONFIRMED ? 'CONFIRMED' : 'PENDING',
        generationKwh: kwh,
        smpUnitPrice: t.price ?? 0,
        kind: c.kind,
        supplyAmount: supply,
        vat,
        total: supply + vat,
        tradeFee,
        supplyFee: 0,
        manageFee: 0,
        adjustAmount: 0,
        networkFee: 0,
        fundAmount: 0,
        transmissionLoss: 0,
        welfareCost: 0,
        vatBase: supply,
        ppaKind: c.kind === 'ONSITE' ? 'onsite' : 'self',
        matchingRate: 100,
        createdAt: iso(`${period}-01`),
        consumerCompanyName: c.consumerCompanyName,
        generatorCompanyName: c.generatorCompanyName,
      });
    }
  }
  return out;
}

/* ── 문서 — 발행되고 받은 것만: 계약서(서명본) · 청구서 · 세금계산서 ───────────────── */
function seedDocuments(contracts: Contract[], changes: ContractChange[] = []): TradeDocument[] {
  const docs: TradeDocument[] = [];
  let id = 1;
  const push = (d: Omit<TradeDocument, 'id'>) => docs.push({ id: id++, ...d });
  const parties = (c: Contract) => [c.generatorCompanyId, c.consumerCompanyId];
  for (const c of contracts) {
    if (!c.signedAt) continue;
    push({
      category: 'SIGNED',
      title: `${c.kind === 'ONSITE' ? 'PPA 전력공급계약서' : '태양광 발전설비 및 부동산 교차 임대차 계약서'} — ${c.consumerCompanyName}`,
      fileName: `${c.no}_계약서_서명본.pdf`,
      contractId: c.id,
      contractNo: c.no,
      plantName: c.plantName,
      partyCompanyIds: parties(c),
      issuedAt: c.signedAt.slice(0, 10),
      fileType: 'PDF',
      sizeKb: 2260,
    });
  }
  // 발행된 달의 청구서·세금계산서 (onsite)
  for (const s of billingSettlementsOf(contracts)) {
    if (s.status !== 'CONFIRMED') continue;
    const c = contracts.find((x) => x.id === s.contractId)!;
    push({
      category: 'INVOICE',
      title: `${s.period} 청구서 — ${c.consumerCompanyName}`,
      fileName: `INV-${s.period}-${c.no}.pdf`,
      contractId: c.id,
      contractNo: c.no,
      plantName: c.plantName,
      partyCompanyIds: parties(c),
      issuedAt: issueDateOf(s.period),
      fileType: 'PDF',
      sizeKb: 312,
    });
    push({
      category: 'TAX',
      title: `${s.period} 세금계산서 — ${c.consumerCompanyName}`,
      fileName: `TX-${s.period}-${c.no}.pdf`,
      contractId: c.id,
      contractNo: c.no,
      plantName: c.plantName,
      partyCompanyIds: parties(c),
      issuedAt: issueDateOf(s.period),
      fileType: 'PDF',
      sizeKb: 268,
      // 데모 — 관리자(공급자)가 발행해 올린 한일튜브 PPA 2026-09 원본(40,060 kWh × ₩138, 한일튜브는 조회)
      ...(c.no === 'CT-2025-0001' && s.period === '2026-09'
        ? { original: { name: '세금계산서_2026-09_한일튜브.pdf', url: DOC_FILE.taxInvoiceSample, sizeKb: 84, by: CO.SPC.name, at: '2026-10-02 10:00' } }
        : {}),
    });
  }
  // 승인된 변경·해지 — 합의서(서명본)
  for (const ch of changes) {
    if (ch.status !== 'APPROVED') continue;
    const c = contracts.find((x) => x.id === ch.contractId);
    if (!c) continue;
    push({
      category: ch.type === 'TERMINATE' ? 'TERMINATE' : 'CHANGE',
      title: `${ch.type === 'TERMINATE' ? '계약 해지 합의서' : '계약 변경 합의서'} (서명본) — ${c.plantName}`,
      fileName: `${ch.no}_합의서.pdf`,
      contractId: c.id,
      contractNo: c.no,
      plantName: c.plantName,
      partyCompanyIds: parties(c),
      issuedAt: (ch.decidedAt ?? ch.requestedAt).slice(0, 10),
      fileType: 'PDF',
      sizeKb: 640,
    });
  }
  return docs.sort((a, b) => b.issuedAt.localeCompare(a.issuedAt) || b.id - a.id);
}
function nextMonthDay(period: string, day: number) {
  const [y = 2026, m = 1] = period.split('-').map(Number);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return `${ny}-${String(nm).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** 운영용 데이터 — 실제로 있는 것만: 승인된 계약(미포테크 포함)과 그 계약의 신청 이력. 상태별 샘플 건 · 변경 · 해지 샘플 · 해지된 옛 계약은 없다(lib/demo-mode) */
function buildOpsSeed() {
  const contracts = seedContracts().filter((c) => c.status === 'ACTIVE');
  const ids = new Set(contracts.map((c) => c.id));
  return {
    version: SEED_VERSION,
    requests: seedRequests().filter((r) => r.contractId != null && ids.has(r.contractId)),
    contracts,
    changes: [] as ContractChange[],
    documents: seedDocuments(contracts, []),
    invoices: {} as Record<string, InvoiceRecord>,
  };
}
/** 화면설계서용 데이터 — 모든 경우 */
function buildDocSeed() {
  const contracts = seedContracts();
  // 합의서 서명도 거래처럼 사람마다 펜으로 그린 사인(2026-11-19 사용자: 이름 입력 글자가 아니라 손으로 쓴 것처럼). 이름은 서명한 사람 — 관리자 김관리, 기업은 그 기업 담당자
  const penSign = (sg: ContractChange['spcSign'], person: string) => (sg ? { ...sg, name: person, image: sg.image ?? signatureImage(person) } : sg);
  const changes = seedChanges()
    .map((ch) => asThreeStep(asOneChange(ch, contracts)))
    .map((ch) => {
      const c = contracts.find((x) => x.id === ch.contractId);
      // 신청 접수 줄 글자는 변경 조건 칸과 같은 꼴로(예전 데모의 '단가 ₩138 → ₩140' · '종료일 …' 대신 'PPA 단가 ₩138 → ₩140/kWh', 2026-11-19)
      const asked = ch.termsPrev ?? ch.terms;
      const reqNote = ch.type === 'CHANGE' && c && ch.termsBefore && asked ? changeSummary(ch.termsBefore, asked, c.kind) : undefined;
      const events = (ch.events ?? [])
        .map((e) => (e.label === '신청 접수' && reqNote ? { ...e, note: reqNote } : e));
      return { ...ch, events, spcSign: penSign(ch.spcSign, '김관리'), companySign: penSign(ch.companySign, SIGNER_OF[c?.consumerCompanyId ?? 0] ?? c?.consumerCompanyName ?? '') };
    });
  return {
    version: SEED_VERSION,
    requests: seedRequests(),
    contracts,
    changes,
    documents: seedDocuments(contracts, changes),
    // 데모 — 한일튜브 PPA 2026-10 청구서는 관리자가 청구일을 2026-11-25 로 잡아 둔 발행 전 건(발행할 청구서 D-5)
    invoices: {
      [invoiceKey(1, '2026-10')]: { issueDate: '2026-11-25' }, // 납부 기한은 청구일 + 30일(2026-12-25)
    } as Record<string, InvoiceRecord>,
  };
}
/** 지금 데이터 모드의 시드 */
const buildSeed = () => (isDocMode() ? buildDocSeed() : buildOpsSeed());

/* ── 스토어 ───────────────────────────────────────────────────────────────────── */
export interface NewRequestInput {
  kind: PlantContractKind;
  applicant: Party;
  applicantCompanyId: number;
  applicantCompanyName: string;
  generatorCompanyId: number;
  generatorCompanyName: string;
  plantId?: number;
  plantName: string;
  consumerCompanyId: number;
  consumerCompanyName: string;
  siteName: string;
  address: string;
  capacityKw: number;
  unitPrice: number;
  termYears: number;
  note?: string;
  omIncluded?: boolean;
  surveyDate?: string;
  contact?: { name: string; phone: string; email?: string };
}

export interface NewChangeInput {
  contractId: number;
  type: ChangeType;
  requestedBy: Party;
  requestedByName: string;
  reason: string;
  after?: string;
  /** 변경 — 바꾸자는 칸만(나머지는 지금 계약 그대로) */
  terms?: Partial<ChangeTerms>;
  effectiveDate?: string;
}

interface TradingPocState {
  version: number;
  requests: TradeRequest[];
  contracts: Contract[];
  changes: ContractChange[];
  documents: TradeDocument[];
  /** 청구서 작성 값 — invoiceKey(계약, 달) */
  invoices: Record<string, InvoiceRecord>;
  /** 청구서 작성(작성 중일 때만) · 발행 · 납부 완료 */
  saveInvoice: (key: string, patch: InvoiceRecord) => void;
  issueInvoice: (key: string) => void;
  payInvoice: (key: string) => void;
  submitRequest: (input: NewRequestInput) => TradeRequest;
  /** 신청 수정(신청한 쪽) — 관리자가 미팅을 확정하기 전까지 몇 번이든. 신청 때 넣은 값(희망 설치 용량 · 미팅 희망일 · 담당자 · 비고)만 */
  updateRequestInput: (id: number, patch: Pick<NewRequestInput, 'capacityKw' | 'surveyDate' | 'contact' | 'note'>) => void;
  approveRequest: (id: number, note?: string) => void;
  /** 계약 현황 — 메시지 · 미팅 완료 */
  addMessage: (id: number, by: Party, byName: string, text: string) => void;
  /** 미팅 확정(관리자) — 접수 → 미팅. 이때부터 양쪽이 조건을 넣는다 */
  confirmMeeting: (id: number, date: string) => void;
  /** 조건 확정(관리자) — 신청한 쪽에 동의를 구한다. 채팅에도 자동으로 남긴다. 확정 뒤엔 못 고친다 → 조건 변경로 다시 연다 */
  confirmTerms: (id: number, by?: Party) => void;
  unconfirmTerms: (id: number) => void;
  markSurveyDone: (id: number, date: string) => void;
  /** 미팅 뒤 조건 입력 — 신청 내용에 그 자리에서 저장(접수 상태면 미팅 상태로) */
  updateTerms: (
    id: number,
    terms: Partial<Pick<TradeRequest, 'capacityKw' | 'termYears' | 'unitPrice' | 'installUnit' | 'extraCost' | 'omAnnual' | 'tariffPlan'>>,
    note?: string,
    by?: Party,
  ) => void;
  /** 반려 — 관리자든 신청한 쪽이든 사유를 적고. 서명 대기 중이면 계약 초안도 지운다 */
  rejectRequest: (id: number, reason: string, by?: Party) => void;
  /** 조건 변경 — 관리자 · 신청한 쪽 누구든(확인창) 미팅으로 되돌려 관리자가 조건을 고친다. 진행 이력 · 협의 채팅에 남는다. 서명 대기 계약 초안은 지운다 */
  cancelConfirm: (id: number, by: Party) => void;
  cancelRequest: (id: number, note?: string) => void;
  signAsGenerator: (contractId: number, mark?: Omit<SignMark, 'at'>) => void;
  confirmConsumerSign: (contractId: number, mark?: Omit<SignMark, 'at'>) => void;
  requestChange: (input: NewChangeInput) => ContractChange;
  approveChange: (id: number, note?: string) => void;
  /** 승인(받는 쪽) — 곧 합의. 서명 단계로 */
  moveChangeStage: (id: number, stage: ChangeStage, note?: string, by?: Party) => void;
  /** 받는 쪽 동의 — 해지는 바로 전자서명, 변경은 관리자 조건 입력(지금 조건 + 요청 값으로 시작) */
  agreeChange: (id: number, by: Party) => void;
  /** 조건 저장(관리자) */
  saveChangeTerms: (id: number, terms: ChangeTerms, note?: string, by?: Party) => void;
  /** 조건 확정(관리자) — 상대 조건 동의 대기 · 조건 변경로 다시 입력 */
  confirmChangeTerms: (id: number, by?: Party) => void;
  /** 변경 — 조건 변경으로 고친 값을 조건 확정으로 보낸다. 상대가 동의 / 조건 변경 / 반려 */
  counterChange: (id: number, terms: ChangeTerms, by: Party, byName: string) => void;
  unconfirmChangeTerms: (id: number, by?: Party) => void;
  /** 상대 조건 동의 — 전자서명으로 */
  agreeChangeTerms: (id: number, by: Party) => void;
  addChangeMessage: (id: number, by: Party, byName: string, text: string) => void;
  /** 협의 중 바뀐 값(관리자) */
  updateChange: (
    id: number,
    patch: { after?: string; effectiveDate?: string },
    note?: string,
  ) => void;
  /** 합의서 서명 — 둘 다 서명하면 계약에 반영 · 서명본 합의서가 문서 관리에 */
  signChange: (id: number, side: 'spc' | 'company', sign: ChangeSign) => void;
  rejectChange: (id: number, note: string, by?: Party) => void;
  cancelChange: (id: number) => void;
  addDocument: (doc: Omit<TradeDocument, 'id' | 'issuedAt'> & { issuedAt?: string }) => void;
  /** 원본 올리기 — 발행된 전자세금계산서 파일을 그 달 문서에 붙인다(다시 올리면 바꾼다) */
  attachOriginal: (id: number, original: NonNullable<TradeDocument['original']>) => void;
  resetDemo: () => void;
}

// 로컬 시각(한국) 기준 — toISOString 은 UTC 라 9시간 어긋난다
/** 단가 변경 전 값 — PPA 는 단가, 자가소비는 연간 O&M 금액(원/년) */
function priceBefore(c: Contract) {
  return c.kind === 'SELF_CONSUMPTION' && c.omAnnual != null ? String(c.omAnnual) : String(c.unitPrice);
}

const nowIso = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
};
const today = () => nowIso().slice(0, 10);
const nextId = (xs: { id: number }[]) => xs.reduce((m, x) => Math.max(m, x.id), 0) + 1;
/** 번호 = 접두사-연도-일련 — 일련은 전체 중 최대값 + 1 (시드 번호와 겹치지 않게) */
const seqNo = (prefix: string, xs: { no: string }[]) => {
  const max = xs.reduce((m, x) => Math.max(m, Number(x.no.match(/-(\d{4})$/)?.[1] ?? 0)), 0);
  return `${prefix}-${today().slice(0, 4)}-${String(max + 1).padStart(4, '0')}`;
};

export const useTradingPocStore = create<TradingPocState>()(
  persist(
    (set, get) => ({
      ...buildSeed(),

      submitRequest: (input) => {
        const at = nowIso();
        const r: TradeRequest = {
          id: nextId(get().requests),
          no: seqNo('TR', get().requests),
          ...input,
          status: 'SUBMITTED',
          submittedAt: at,
          updatedAt: at,
          events: [ev(at, input.applicant, '신청 접수')],
        };
        set((s) => ({ requests: [r, ...s.requests] }));
        return r;
      },

      updateRequestInput: (id, patch) =>
        set((s) => ({
          requests: s.requests.map((r) => (r.id === id && r.status === 'SUBMITTED' ? { ...r, ...patch, updatedAt: nowIso() } : r)),
        })),

      addMessage: (id, by, byName, text) =>
        set((s) => ({
          requests: s.requests.map((r) =>
            r.id === id
              ? {
                  ...r,
                  updatedAt: nowIso(),
                  messages: [...(r.messages ?? []), { at: nowIso(), by, byName, text }],
                }
              : r,
          ),
        })),

      confirmTerms: (id, by = 'spc') =>
        set((s) => ({
          requests: s.requests.map((r) => {
            if (r.id !== id) return r;
            const summary = [
              `${r.capacityKw} kW`,
              `${r.termYears}년`,
              r.kind === 'ONSITE' ? `PPA ₩${r.unitPrice}/kWh` : '',
              r.installUnit ? `설치 ₩${r.installUnit.toLocaleString('ko-KR')}/kW` : '',
              r.omAnnual ? `O&M ₩${r.omAnnual.toLocaleString('ko-KR')}/년` : '',
              r.tariffPlan ?? '',
            ]
              .filter(Boolean)
              .join(' · ');
            return {
              ...r,
              termsConfirmedAt: nowIso(),
              termsConfirmedBy: by,
              returnedAt: undefined,
              returnedBy: undefined,
              returnReason: undefined,
              updatedAt: nowIso(),
              events: [...r.events, ev(nowIso(), by, '조건 확정', summary)],
              messages: [
                ...(r.messages ?? []),
                {
                  at: nowIso(),
                  by,
                  byName: by === 'spc' ? CO.SPC.name : r.applicantCompanyName,
                  text: r.termsBeforeCancel ? `[조건 변경] ${summary}` : `[조건 확정] ${summary}`,
                },
              ],
            };
          }),
        })),

      unconfirmTerms: (id) =>
        set((s) => ({
          requests: s.requests.map((r) =>
            r.id === id
              ? {
                  ...r,
                  termsConfirmedAt: undefined,
                  updatedAt: nowIso(),
                  events: [...r.events, ev(nowIso(), 'spc', '조건 변경', '조건 다시 입력')],
                  messages: [...(r.messages ?? []), { at: nowIso(), by: 'spc', byName: CO.SPC.name, text: '[조건 변경] 조건을 다시 정리해 보내드리겠습니다.' }],
                }
              : r,
          ),
        })),

      confirmMeeting: (id, date) =>
        set((s) => ({
          requests: s.requests.map((r) =>
            r.id === id
              ? {
                  ...r,
                  status: 'REVIEW',
                  surveyDate: date,
                  updatedAt: nowIso(),
                  events: [...r.events, ev(nowIso(), 'spc', r.status === 'SUBMITTED' ? '미팅 확정' : '미팅일 변경', date)],
                }
              : r,
          ),
        })),

      markSurveyDone: (id, date) =>
        set((s) => ({
          requests: s.requests.map((r) =>
            r.id === id
              ? {
                  ...r,
                  status: r.status === 'SUBMITTED' ? 'REVIEW' : r.status,
                  surveyDoneAt: date,
                  updatedAt: nowIso(),
                  events: [...r.events, ev(nowIso(), 'spc', '미팅 완료', date)],
                }
              : r,
          ),
        })),

      updateTerms: (id, terms, note, by = 'spc') =>
        set((s) => ({
          requests: s.requests.map((r) =>
            r.id === id
              ? {
                  ...r,
                  ...terms,
                  termsConfirmedAt: undefined, // 값이 바뀌면 다시 확정 · 동의
                  status: r.status === 'SUBMITTED' ? 'REVIEW' : r.status,
                  updatedAt: nowIso(),
                  events: [...r.events, ev(nowIso(), by, '조건 입력', note)],
                }
              : r,
          ),
        })),

      approveRequest: (id, note) => {
        const r = get().requests.find((x) => x.id === id);
        if (!r) return;
        const at = nowIso();
        const start = firstOfNextMonth();
        const contract: Contract = {
          id: nextId(get().contracts),
          no: seqNo('CT', get().contracts),
          requestId: r.id,
          kind: r.kind,
          // 발전소 — 신청에 발전소가 없으면(새 설비) 이 계약의 발전소 번호를 새로 준다. 통합관제 · 청구서 · 온실가스가 이 번호로 같은 발전량을 본다
          plantId: r.plantId ?? NEW_PLANT_ID_BASE + nextId(get().contracts),
          plantName: r.plantName,
          generatorCompanyId: r.generatorCompanyId,
          generatorCompanyName: r.generatorCompanyName,
          consumerCompanyId: r.consumerCompanyId,
          consumerCompanyName: r.consumerCompanyName,
          siteName: r.siteName,
          address: r.address,
          capacityKw: r.capacityKw,
          unitPrice: r.unitPrice,
          termYears: r.termYears,
          // 미팅에서 넣은 조건 그대로 — 내 계약에서 같은 값
          installUnit: r.installUnit,
          extraCost: r.extraCost,
          omAnnual: r.omAnnual,
          tariffPlan: r.tariffPlan,
          omIncluded: r.omIncluded,
          contact: r.contact,
          startDate: start,
          endDate: addYears(start, r.termYears),
          status: 'PENDING_SIGN',
          signedByGenerator: false,
          signedByConsumer: false,
          createdAt: at,
        };
        const doc: TradeDocument = {
          id: nextId(get().documents),
          category: 'CONTRACT',
          title: `${r.kind === 'ONSITE' ? 'PPA 전력공급계약서' : '태양광 발전설비 및 부동산 교차 임대차 계약서'} (초안)`,
          fileName: `${contract.no}_계약서_초안.pdf`,
          contractId: contract.id,
          contractNo: contract.no,
          plantName: contract.plantName,
          partyCompanyIds: [contract.generatorCompanyId, contract.consumerCompanyId],
          issuedAt: at.slice(0, 10),
          fileType: 'PDF',
          sizeKb: 1840,
        };
        set((s) => ({
          contracts: [contract, ...s.contracts],
          documents: [doc, ...s.documents],
          requests: s.requests.map((x) =>
            x.id === id
              ? {
                  ...patchReq(
                    { ...x, ...r, events: x.events },
                    'APPROVED',
                    ev(at, r.applicant, '조건 동의', note ?? '양측 전자서명 대기'),
                  ),
                  contractId: contract.id,
                }
              : x,
          ),
        }));
      },

      cancelConfirm: (id, by) =>
        set((s) => {
          const r0 = s.requests.find((r) => r.id === id);
          const pendingContractId = r0?.contractId && s.contracts.find((c) => c.id === r0.contractId && c.status === 'PENDING_SIGN')?.id;
          const byName = by === 'spc' ? CO.SPC.name : r0?.applicantCompanyName ?? '';
          return {
            requests: s.requests.map((r) =>
              r.id === id
                ? {
                    ...patchReq({ ...r, contractId: pendingContractId ? undefined : r.contractId }, 'REVIEW', ev(nowIso(), by, '조건 변경', '조건 다시 입력')),
                    termsConfirmedAt: undefined,
                    // 확정됐던 조건 — 다시 확정하면 바뀐 칸을 노란색으로
                    termsBeforeCancel: { capacityKw: r.capacityKw, termYears: r.termYears, unitPrice: r.unitPrice, installUnit: r.installUnit, extraCost: r.extraCost, omAnnual: r.omAnnual, tariffPlan: r.tariffPlan },
                    returnedAt: nowIso(),
                    returnedBy: by,
                    // 이유는 협의 채팅으로 — 조건 변경 자체는 사유를 받지 않는다
                    messages: [...(r.messages ?? []), { at: nowIso(), by, byName, text: by === 'spc' ? '[조건 변경] 조건을 고쳐 다시 보내드리겠습니다.' : '[조건 변경] 조건을 다시 협의하고 싶습니다.' }],
                  }
                : r,
            ),
            contracts: pendingContractId ? s.contracts.filter((c) => c.id !== pendingContractId) : s.contracts,
            documents: pendingContractId ? s.documents.filter((d) => d.contractId !== pendingContractId) : s.documents,
          };
        }),

      rejectRequest: (id, reason, by = 'spc') =>
        set((s) => {
          const r0 = s.requests.find((r) => r.id === id);
          const pendingContractId = r0?.contractId && s.contracts.find((c) => c.id === r0.contractId && c.status === 'PENDING_SIGN')?.id;
          return {
            requests: s.requests.map((r) =>
              r.id === id
                ? {
                    ...patchReq({ ...r, contractId: pendingContractId ? undefined : r.contractId }, 'REJECTED', ev(nowIso(), by, '반려', reason)),
                    rejectReason: reason,
                  }
                : r,
            ),
            contracts: pendingContractId ? s.contracts.filter((c) => c.id !== pendingContractId) : s.contracts,
            documents: pendingContractId ? s.documents.filter((d) => d.contractId !== pendingContractId) : s.documents,
          };
        }),

      cancelRequest: (id, note) =>
        set((s) => {
          // 서명 대기 중 취소면 아직 서명 안 한 계약(초안)도 지운다
          const r0 = s.requests.find((r) => r.id === id);
          const pendingContractId = r0?.contractId && s.contracts.find((c) => c.id === r0.contractId && c.status === 'PENDING_SIGN')?.id;
          return {
            requests: s.requests.map((r) =>
              r.id === id ? patchReq({ ...r, contractId: pendingContractId ? undefined : r.contractId }, 'CANCELLED', ev(nowIso(), r.applicant, '신청 취소', note)) : r,
            ),
            contracts: pendingContractId ? s.contracts.filter((c) => c.id !== pendingContractId) : s.contracts,
            documents: pendingContractId ? s.documents.filter((d) => d.contractId !== pendingContractId) : s.documents,
          };
        }),

      signAsGenerator: (contractId, mark) => {
        if (get().contracts.some((c) => c.id === contractId))
          sign(set, get, contractId, 'generator', mark);
      },
      confirmConsumerSign: (contractId, mark) => {
        if (get().contracts.some((c) => c.id === contractId))
          sign(set, get, contractId, 'consumer', mark);
      },

      requestChange: (input) => {
        const c = get().contracts.find((x) => x.id === input.contractId);
        const before = c
          ? input.type === 'PRICE'
            ? priceBefore(c)
            : input.type === 'CAPACITY'
              ? String(c.capacityKw)
              : input.type === 'TERM'
                ? c.endDate
                : undefined
          : undefined;
        // 변경 — 지금 조건에 바꾸자는 칸을 얹은 것이 신청 값(관리자가 조건 입력에서 이 값으로 시작)
        const nowTerms = c ? changeTermsOf(c) : undefined;
        const asked = input.type === 'CHANGE' && nowTerms ? { ...nowTerms, ...(input.terms ?? {}) } : undefined;
        const note = input.type === 'CHANGE' && nowTerms && asked ? changeSummary(nowTerms, asked, c!.kind) : undefined;
        const ch: ContractChange = {
          id: nextId(get().changes),
          no: seqNo('CH', get().changes),
          contractId: input.contractId,
          type: input.type,
          requestedBy: input.requestedBy,
          requestedByName: input.requestedByName,
          requestedAt: nowIso(),
          reason: input.reason,
          before,
          after: input.after,
          effectiveDate: input.effectiveDate,
          status: 'REQUESTED',
          // 해지도 신청 단계부터 — 받는 쪽이 해지 동의 / 반려를 한 뒤 전자서명(신청하자마자 서명으로 넘어가던 것을 고침, 2026-11-25 사용자)
          ...(asked ? { termsBefore: nowTerms, terms: asked, stage: 'AGREE' as const, proposedBy: input.requestedBy } : {}),
          events: [ev(nowIso(), input.requestedBy, '신청 접수', note ?? undefined)],
          messages: [],
        };
        set((s) => ({ changes: [ch, ...s.changes] }));
        return ch;
      },

      approveChange: (id, note) => {
        const ch = get().changes.find((x) => x.id === id);
        if (!ch) return;
        const at = nowIso();
        const contracts = get().contracts.map((c) => {
          if (c.id !== ch.contractId) return c;
          if (ch.type !== 'TERMINATE') {
            const t = ch.terms ?? termsFromRequest(c, ch);
            return {
              ...c,
              ...t,
              unitPrice: c.kind === 'ONSITE' ? t.unitPrice : c.unitPrice,
              endDate: addYears(c.startDate, t.termYears),
            };
          }
          return {
            ...c,
            status: 'TERMINATED' as const,
            terminatedAt: at.slice(0, 10), // 해지 승인된 날 바로(희망 해지일 없음)
          };
        });
        const c = contracts.find((x) => x.id === ch.contractId)!;
        const doc: TradeDocument = {
          id: nextId(get().documents),
          category: ch.type === 'TERMINATE' ? 'TERMINATE' : 'CHANGE',
          title: `${ch.type === 'TERMINATE' ? '계약 해지 합의서' : '계약 변경 합의서'} (서명본) — ${c.plantName}`,
          fileName: `${ch.no}_합의서.pdf`,
          contractId: c.id,
          contractNo: c.no,
          plantName: c.plantName,
          partyCompanyIds: [c.generatorCompanyId, c.consumerCompanyId],
          issuedAt: at.slice(0, 10),
          fileType: 'PDF',
          sizeKb: 640,
        };
        set((s) => ({
          contracts,
          documents: [doc, ...s.documents],
          changes: s.changes.map((x) =>
            x.id === id ? { ...x, status: 'APPROVED', decidedAt: at, decisionNote: note } : x,
          ),
        }));
      },

      agreeChange: (id, by) => {
        const ch0 = get().changes.find((x) => x.id === id);
        const c = ch0 && get().contracts.find((x) => x.id === ch0.contractId);
        if (!ch0 || !c) return;
        const terminate = ch0.type === 'TERMINATE';
        set((s) => ({
          changes: s.changes.map((x) =>
            x.id === id
              ? {
                  ...x,
                  // 변경도 동의하면 바로 전자서명(3단계) — 값은 신청 때 이미 들어 있다
                  stage: 'SIGN',
                  editingBy: undefined,
                  // 신청한 값 그대로 이어 간다 — 지금 계약 값으로 덮으면 신청한 값이 사라져 기본값으로 보였다(2026-11-18 사용자)
                  ...(terminate ? {} : { termsBefore: x.termsBefore ?? changeTermsOf(c), terms: x.terms ?? termsFromRequest(c, x) }),
                  events: [...(x.events ?? []), ev(nowIso(), by, terminate ? '해지 동의' : '변경 동의')],
                }
              : x,
          ),
        }));
      },
      saveChangeTerms: (id, terms, note, by = 'spc') =>
        set((s) => ({
          changes: s.changes.map((x) =>
            x.id === id ? { ...x, terms, events: [...(x.events ?? []), ev(nowIso(), by, '조건 입력', note)] } : x,
          ),
        })),
      confirmChangeTerms: (id, by = 'spc') =>
        set((s) => ({
          changes: s.changes.map((x) =>
            x.id === id
              ? {
                  ...x,
                  stage: 'AGREE',
                  proposedBy: by,
                  editingBy: undefined,
                  events: [...(x.events ?? []), ev(nowIso(), by, '조건 확정', '상대 동의 대기')],
                  messages: [...(x.messages ?? []), { at: nowIso(), by, byName: by === 'spc' ? CO.SPC.name : x.requestedByName, text: '[조건 변경] 바뀐 조건을 확인해 주세요.' }],
                }
              : x,
          ),
        })),
      counterChange: (id, terms, by, byName) =>
        set((s) => ({
          changes: s.changes.map((x) => {
            if (x.id !== id) return x;
            const c = s.contracts.find((k) => k.id === x.contractId);
            const note = c && x.termsBefore ? changeSummary(x.termsBefore, terms, c.kind) : undefined;
            return {
              ...x,
              terms,
              stage: 'AGREE',
              proposedBy: by,
              editingBy: undefined,
              events: [...(x.events ?? []), ev(nowIso(), by, '조건 확정', note)],
              messages: [...(x.messages ?? []), { at: nowIso(), by, byName, text: `[조건 확정] ${note ?? ''}` }],
            };
          }),
        })),
      unconfirmChangeTerms: (id, by = 'spc') =>
        set((s) => ({
          changes: s.changes.map((x) =>
            x.id === id ? { ...x, stage: 'TERMS', editingBy: by, termsPrev: x.terms, events: [...(x.events ?? []), ev(nowIso(), by, '조건 변경')] } : x,
          ),
        })),
      agreeChangeTerms: (id, by) =>
        set((s) => ({
          changes: s.changes.map((x) =>
            x.id === id ? { ...x, stage: 'SIGN', events: [...(x.events ?? []), ev(nowIso(), by, '조건 동의', '전자서명 대기')] } : x,
          ),
        })),
      moveChangeStage: (id, stage, note, by) =>
        set((s) => ({
          changes: s.changes.map((x) =>
            x.id === id
              ? {
                  ...x,
                  stage,
                  events: [...(x.events ?? []), ev(nowIso(), by ?? 'spc', x.type === 'TERMINATE' ? '해지 동의' : '변경 동의', note)],
                }
              : x,
          ),
        })),
      addChangeMessage: (id, by, byName, text) =>
        set((s) => ({
          changes: s.changes.map((x) =>
            x.id === id
              ? { ...x, messages: [...(x.messages ?? []), { at: nowIso(), by, byName, text }] }
              : x,
          ),
        })),
      updateChange: (id, patch, note) =>
        set((s) => ({
          changes: s.changes.map((x) =>
            x.id === id
              ? {
                  ...x,
                  ...patch,
                  events: [...(x.events ?? []), ev(nowIso(), 'spc', '조건 수정', note)],
                }
              : x,
          ),
        })),
      signChange: (id, side, sg) => {
        const ch0 = get().changes.find((x) => x.id === id);
        if (!ch0) return;
        const c0 = get().contracts.find((c) => c.id === ch0.contractId);
        const by: Party =
          side === 'spc'
            ? 'spc'
            : c0?.kind === 'ONSITE' || ch0.requestedBy === 'generator'
              ? 'generator'
              : 'consumer';
        const ch: ContractChange = {
          ...ch0,
          ...(side === 'spc' ? { spcSign: sg } : { companySign: sg }),
          events: [...(ch0.events ?? []), ev(sg.at, by, '전자서명', `${sg.name} 서명`)],
        };
        set((s) => ({ changes: s.changes.map((x) => (x.id === id ? ch : x)) }));
        // 둘 다 서명 — 계약 반영 · 서명본 합의서
        if (ch.spcSign && ch.companySign) {
          get().approveChange(id, '양쪽 합의서 서명');
          set((s) => ({
            changes: s.changes.map((x) =>
              x.id === id
                ? {
                    ...x,
                    events: [
                      ...(x.events ?? []),
                      ev(nowIso(), 'spc', x.type === 'TERMINATE' ? '해지 승인' : '승인 완료', '합의서(서명본) 문서 관리'),
                    ],
                  }
                : x,
            ),
          }));
        }
      },

      rejectChange: (id, note, by = 'spc') =>
        set((s) => ({
          changes: s.changes.map((x) =>
            x.id === id
              ? {
                  ...x,
                  status: 'REJECTED',
                  decidedAt: nowIso(),
                  decisionNote: note,
                  events: [...(x.events ?? []), ev(nowIso(), by, '반려', note)],
                }
              : x,
          ),
        })),

      cancelChange: (id) =>
        set((s) => ({
          changes: s.changes.map((x) =>
            x.id === id
              ? {
                  ...x,
                  status: 'CANCELLED',
                  decidedAt: nowIso(),
                  events: [...(x.events ?? []), ev(nowIso(), x.requestedBy, '신청 취소')],
                }
              : x,
          ),
        })),

      addDocument: (doc) =>
        set((s) => ({
          documents: [{ id: nextId(s.documents), issuedAt: today(), ...doc }, ...s.documents],
        })),

      attachOriginal: (id, original) =>
        set((s) => ({ documents: s.documents.map((d) => (d.id === id ? { ...d, original } : d)) })),

      saveInvoice: (key, patch) =>
        set((s) => ({ invoices: { ...s.invoices, [key]: { ...s.invoices[key], ...patch } } })),
      issueInvoice: (key) =>
        set((s) => ({
          invoices: {
            ...s.invoices,
            [key]: { ...s.invoices[key], status: 'BILLED', issuedAt: nowIso() },
          },
        })),
      payInvoice: (key) =>
        set((s) => ({
          invoices: {
            ...s.invoices,
            [key]: { ...s.invoices[key], status: 'PAID', paidAt: today() },
          },
        })),

      resetDemo: () => set(buildSeed()),
    }),
    {
      name: 'ulsan-trading-poc',
      storage: createJSONStorage(() => ssrSafeStorage),
      skipHydration: true,
      partialize: (s) => ({
        version: s.version,
        requests: s.requests,
        contracts: s.contracts,
        changes: s.changes,
        documents: s.documents,
        invoices: s.invoices,
      }),
      // 시드 버전이 다르면 저장본을 버린다
      merge: (persisted, current) => {
        const p = persisted as Partial<TradingPocState> | undefined;
        if (!p || p.version !== SEED_VERSION) return current;
        return { ...current, ...p };
      },
    },
  ),
);

function patchReq(
  r: TradeRequest,
  status: TradeRequestStatus,
  event: TradeRequest['events'][number],
): TradeRequest {
  return { ...r, status, updatedAt: event.at, events: [...r.events, event] };
}


type Set = (fn: (s: TradingPocState) => Partial<TradingPocState>) => void;
type Get = () => TradingPocState;

/** 전자서명 — 발전사업자·전기사용자 둘 다 서명하면 계약 발효(ACTIVE), 신청은 체결(SIGNED), 서명본 문서 생성 */
function sign(set: Set, get: Get, contractId: number, party: 'generator' | 'consumer', mark?: Omit<SignMark, 'at'>) {
  const at = nowIso();
  const c0 = get().contracts.find((c) => c.id === contractId)!;
  const next: Contract = {
    ...c0,
    signedByGenerator: c0.signedByGenerator || party === 'generator',
    signedByConsumer: c0.signedByConsumer || party === 'consumer',
    ...(mark && party === 'generator' ? { signMarkGenerator: { ...mark, at } } : {}),
    ...(mark && party === 'consumer' ? { signMarkConsumer: { ...mark, at } } : {}),
  };
  const done = next.signedByGenerator && next.signedByConsumer;
  if (done) {
    next.status = 'ACTIVE';
    next.signedAt = at;
  }
  // 계약 상대가 플랫폼(SPC)이면 그쪽 서명은 SPC 로 남긴다
  const by: Party = party === 'consumer' ? 'consumer' : next.generatorCompanyId === CO.SPC.id ? 'spc' : 'generator';
  const events = [
    ev(at, by, '전자서명', party === 'consumer' ? `${next.consumerCompanyName} 서명` : `${next.generatorCompanyName} 서명`),
  ];
  if (done) events.push(ev(at, 'spc', '승인 완료', `계약 ${next.no} 발효 — 시작일 ${next.startDate}`));
  const docs: TradeDocument[] = done
    ? [
        {
          id: nextId(get().documents),
          category: 'SIGNED',
          title: `${next.kind === 'ONSITE' ? 'PPA 전력공급계약서' : '태양광 발전설비 및 부동산 교차 임대차 계약서'} (서명본)`,
          fileName: `${next.no}_계약서_서명본.pdf`,
          contractId: next.id,
          contractNo: next.no,
          plantName: next.plantName,
          partyCompanyIds: [next.generatorCompanyId, next.consumerCompanyId],
          issuedAt: at.slice(0, 10),
          fileType: 'PDF',
          sizeKb: 2260,
        },
      ]
    : [];
  set((s) => ({
    contracts: s.contracts.map((c) => (c.id === contractId ? next : c)),
    documents: [...docs, ...s.documents],
    requests: s.requests.map((r) => {
      if (r.id !== next.requestId) return r;
      const patched = { ...r, updatedAt: at, events: [...r.events, ...events] };
      return done ? { ...patched, status: 'SIGNED' as const } : patched;
    }),
  }));
}

/** 브라우저에서 저장본을 올린다 — 화면 최상단 컴포넌트에서 한 번 호출 */
// 새 계약 발전소의 발전 시작 시각 — 승인(양측 서명)된 때. 발전량 계산(lib/generation)이 이 값 앞의 기간을 0으로 둔다
let startsFor: Contract[] | null = null;
let startsCache: Record<number, string> = {};
registerPlantStarts(() => {
  const contracts = useTradingPocStore.getState().contracts;
  if (contracts === startsFor) return startsCache;
  const out: Record<number, string> = {};
  for (const c of contracts) {
    if (c.plantId == null || c.plantId <= NEW_PLANT_ID_BASE || (c.status !== 'ACTIVE' && c.status !== 'TERMINATED')) continue;
    const at = c.signedAt ?? c.createdAt;
    if (!out[c.plantId] || at < out[c.plantId]!) out[c.plantId] = at;
  }
  startsFor = contracts;
  startsCache = out;
  return out;
});

export function useHydrateTradingPoc() {
  useEffect(() => {
    void useTradingPocStore.persist.rehydrate();
  }, []);
}

/** 발전사업자 로그인 회사가 당사자인지 */
export const isPartyOf = (
  companyId: number | null | undefined,
  x: { generatorCompanyId: number; consumerCompanyId: number },
) => !!companyId && (x.generatorCompanyId === companyId || x.consumerCompanyId === companyId);

export const DOC_CATEGORY_LABEL: Record<DocCategory, string> = {
  CONTRACT: '계약서 (초안)',
  SIGNED: '계약서',
  INVOICE: '청구서',
  TAX: '세금계산서',
  CHANGE: '변경 합의서',
  TERMINATE: '해지 합의서',
};
