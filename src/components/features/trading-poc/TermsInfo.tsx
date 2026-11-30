'use client';

import type { ReactNode } from 'react';
import type { Contract, TradeRequest } from '@/types/trading-poc';
import { Checkbox } from '@/components/ui/Checkbox';
import { fmtKw, fmtNum, kindLabel, totalCostOf } from './meta';

const won = (n: number) => `₩${fmtNum(Math.round(n))}`;
import { Info } from './Bits';

/** 미팅 단계에서 그 자리에서 넣는 칸 — 주면 그 칸은 입력으로 바뀐다 */
export type TermsEdit = Partial<Record<'capacity' | 'term' | 'price' | 'installUnit' | 'extraCost' | 'omAnnual' | 'tariffPlan' | 'meetDate' | 'contact', ReactNode>>;

/**
 * 신청 내용 — 거래 신청에서 넣은 것(유형 · 기업 · 주소 · 희망 용량 · 미팅 희망일 · 담당자)과
 * 미팅 뒤 관리자가 넣는 조건(설치 용량 · 계약 기간 · 단가). 거래 이력 · 거래 승인 · 내 계약이 같은 칸.
 *  - 두 유형 모두 설치 단가 · 추가 설치비용 → 예상 설치비(자가소비 기업 부담 · PPA EPC 부담), 연간 O&M(설치비 대비 %). PPA 는 단가(₩/kWh)도. 요금제 · 요금 기준은 없다(2026-10-12)
 */
export function TermsInfo({ x, edit, showChanges }: { x: TradeRequest | Contract; edit?: TermsEdit; /** 조건 변경으로 바뀐 칸을 '기존 → 새 값'으로 — 고친 쪽 · 받는 쪽 둘 다 같은 화면을 본다(2026-11-25 사용자) */ showChanges?: boolean }) {
  const self = x.kind === 'SELF_CONSUMPTION';
  const total = totalCostOf(x);
  const hasTerms = !!x.installUnit || !!x.omAnnual || !!x.tariffPlan || x.unitPrice > 0;
  // 미팅 중인 신청 — 값이 아직 없으면 빈칸 대신 '협의 후 작성'. 신청(미팅일 확정 전) · 취소 · 반려는 조건 칸을 안 그린다
  const received = 'status' in x && x.status === 'SUBMITTED';
  const pending = 'status' in x && x.status === 'REVIEW';
  const LATER = '협의 후 작성'; // 현업이 미팅해서 정한 뒤 넣는다
  // 조건 변경 뒤 다시 확정한 조건 — 그때와 바뀐 칸은 노란색(기업 정보 변경 검토와 같은 표시)
  const before = showChanges && 'termsBeforeCancel' in x ? x.termsBeforeCancel : undefined;
  const changed = (k: keyof NonNullable<typeof before>) => !!before && before[k] !== undefined && before[k] !== x[k];
  // 칸마다 값 글자 — 기존 값도 같은 꼴로 보여 준다
  type K = keyof NonNullable<typeof before>;
  const fmt: Record<K, (v: number | string | undefined) => string | undefined> = {
    capacityKw: (v) => (Number(v) > 0 ? fmtKw(Number(v)) : undefined),
    termYears: (v) => (Number(v) > 0 ? `${v}년` : undefined),
    unitPrice: (v) => (Number(v) > 0 ? `₩${fmtNum(Number(v), 1)}/kWh` : undefined),
    installUnit: (v) => (v ? `${won(Number(v))}/kW` : undefined),
    extraCost: (v) => (v != null ? won(Number(v)) : undefined),
    omAnnual: (v) => (v ? `${won(Number(v))}/년` : undefined),
    tariffPlan: (v) => (v ? String(v) : undefined),
  };
  // 바뀐 칸 — '기존 → 새 값', 새 값은 굵은 노란색
  const mark = (key: K | undefined, v?: string): ReactNode => {
    if (!key || !v || !changed(key)) return v;
    const old = fmt[key](before![key] as number | string | undefined) ?? '없음';
    return (
      <span>
        {old} → <span className="font-bold text-amber-300">{v}</span>
      </span>
    );
  };
  const cell = (editNode: ReactNode | undefined, label: string, value?: string, key?: K) =>
    editNode ?? (value !== undefined && value !== '' ? <Info label={label} value={mark(key, value)} /> : pending ? <Info label={label} value={LATER} /> : null);
  return (
    <>
      <Info label="계약 유형" value={kindLabel(x.kind)} />
      <Info label="기업명" value={x.consumerCompanyName} />
      <div />
      <Info label="기업 주소" value={x.address} className="col-span-3" />
      {edit?.capacity ?? <Info label={received ? '희망 설치 용량' : '설치 용량'} value={mark('capacityKw', x.capacityKw > 0 ? fmtKw(x.capacityKw) : undefined)} />}
      {cell(edit?.term, '계약 기간', x.termYears > 0 ? `${x.termYears}년` : undefined, 'termYears')}
      {/* 실제 거래에 필요한 값 — 두 유형 모두: 설치 단가 · 추가 설치비용 → 예상 설치비, 연간 O&M. PPA 는 단가도(사용분 × 단가) */}
      {/* 조건 칸 — 넣는 중이거나 값이 있을 때만. 취소 · 반려 · 미팅 전처럼 값이 없으면 아예 안 보인다 */}
      {!self && cell(edit?.price, 'PPA 단가', x.unitPrice > 0 ? `₩${fmtNum(x.unitPrice, 1)}/kWh` : undefined, 'unitPrice')}
      {cell(edit?.installUnit, '설치 단가', x.installUnit ? `${won(x.installUnit)}/kW` : undefined, 'installUnit')}
      {cell(edit?.extraCost, '추가 설치비용', x.extraCost != null ? won(x.extraCost) : undefined, 'extraCost')}
      {cell(edit?.omAnnual, '연간 O&M', x.omAnnual ? `${won(x.omAnnual)}/년` : undefined, 'omAnnual')}
      {cell(edit?.tariffPlan, '요금제', x.tariffPlan, 'tariffPlan')}
      {/* 조건 칸을 넣는 중일 때만 — 신청 때 넣은 값만 고치는 중(신청 접수)에는 조건 칸이 없다 */}
      {(edit?.installUnit || hasTerms || pending) && <Info label="O&M 포함" value={<Checkbox label="포함 (설치비에 포함 · 필수)" checked={!!x.omIncluded} onChange={() => {}} />} />}
      {/* 설치비 — 민감한 금액이라 색으로만 살짝 포인트. O&M 은 설치비에 포함이라 따로 금액 없음. 월 사용료는 실제 쓴 만큼 내는 거라 미리 적지 않는다 */}
      {(total > 0 || pending) && (
        <Info label="설치비 (O&M 포함)" value={total ? <span className="font-semibold text-emerald-300 tabular-nums">{won(total)}</span> : LATER} className="col-span-3" />
      )}
      {/* 맨 아래 — 미팅일 · 담당자 */}
      {edit?.meetDate ?? (x.surveyDate ? <Info label={'status' in x && x.status === 'SUBMITTED' ? '미팅 희망일' : '미팅일'} value={x.surveyDate} className="col-span-3" /> : null)}
      {/* 담당자 세 칸은 항상 맨 아래 한 줄 — 위 칸 수에 따라 이름이 윗줄로 올라가지 않게(거래 신청 화면과 같은 배치, 2026-11-30 사용자) */}
      {(edit?.contact || x.contact) && (
        <div className="col-span-full grid grid-cols-3 gap-4">
          {edit?.contact ?? (
            <>
              <Info label="담당자" value={x.contact!.name} />
              <Info label="연락처" value={x.contact!.phone} />
              <Info label="이메일" value={x.contact!.email} />
            </>
          )}
        </div>
      )}
    </>
  );
}
