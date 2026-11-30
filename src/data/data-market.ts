import type { Consent, DataTrade, SellerCompany } from '@/stores/useDataMarketStore';
import { KW, demoCompany } from './companies';

/**
 * E-데이터마켓 시드 — 판매 단위 · 판매 동의 · 거래. 발전량 값은 여기 없다(통합관제 발전량 lib/generation.ts 에서 가져온다).
 * 화면: E-데이터마켓 › 데이터 등록/신청 · 거래 현황 · 정산
 */

/** 판매 데이터 단위 — 설비(계약) 하나 = 데이터 하나. 한일튜브는 자가소비 · PPA 따로. id = 데이터 단위 번호(한일튜브 PPA 는 8), companyId = 제공 기업 */
export const DM_SELLER_SEED: SellerCompany[] = [
  { id: 2, name: demoCompany(2).name, solarKw: KW.HANGIL, from: '2025-05' }, // 계약 CT-2025-0003 시작 2025-05-01
  { id: 4, companyId: 4, name: demoCompany(4).name, unit: '자가소비', solarKw: KW.HANIL_SELF },
  { id: 8, companyId: 4, name: demoCompany(4).name, unit: 'PPA', solarKw: KW.HANIL_PPA },
  { id: 5, name: demoCompany(5).name, solarKw: KW.YONGIN },
  { id: 6, name: demoCompany(6).name, solarKw: KW.TAESUNG },
  { id: 7, name: demoCompany(7).name, solarKw: KW.GUNHO },
];

/** 판매 동의 — 실제 기업 5곳 중 4곳 판매 중. 한길은 아직 동의 안 함(데모 계정으로 직접 해 본다) */
export const DM_CONSENT_SEED: Consent[] = [
  { sellerId: 7, kind: '태양광 발전량', consentedAt: '2026-06-02T10:00:00' },
  { sellerId: 5, kind: '태양광 발전량', consentedAt: '2026-06-18T11:00:00', endsAt: '2026-10-31' }, // 용인금속 — 판매 중지 예약
  { sellerId: 6, kind: '태양광 발전량', consentedAt: '2026-06-25T10:00:00' },
  { sellerId: 4, kind: '태양광 발전량', consentedAt: '2026-08-28T09:00:00' },
  { sellerId: 8, kind: '태양광 발전량', consentedAt: '2026-08-28T09:00:00' },
];

/** 거래 한 줄 — datasetId = 판매 단위 id × 10 + 1. 사는 쪽 이름은 기업 기준표에서 */
export interface DmTradeSeed {
  id: number;
  datasetId: number;
  buyerCompanyId: number;
  startedAt: string;
  cancelledAt?: string;
  endsAt?: string;
  endBy?: DataTrade['endBy'];
}
export const DM_TRADE_SEED: DmTradeSeed[] = [
  { id: 1, datasetId: 71, buyerCompanyId: 5, startedAt: '2026-06-15T09:00:00' }, // 사는 쪽 용인금속
  { id: 3, datasetId: 71, buyerCompanyId: 2, startedAt: '2026-08-01T11:00:00' }, // 사는 쪽 한길
  { id: 4, datasetId: 61, buyerCompanyId: 5, startedAt: '2026-09-20T15:00:00' }, // 사는 쪽 용인금속
  { id: 5, datasetId: 41, buyerCompanyId: 2, startedAt: '2026-09-02T09:00:00', cancelledAt: '2026-10-01T14:00:00', endsAt: '2026-10-31', endBy: 'buyer' }, // 사는 쪽 한길
  { id: 8, datasetId: 61, buyerCompanyId: 4, startedAt: '2026-09-01T09:00:00' }, // 사는 쪽 한일튜브
  { id: 9, datasetId: 71, buyerCompanyId: 6, startedAt: '2026-07-20T11:00:00', cancelledAt: '2026-08-28T16:00:00' }, // 사는 쪽 태성산업
  { id: 10, datasetId: 51, buyerCompanyId: 4, startedAt: '2026-06-20T10:00:00', endsAt: '2026-10-31', endBy: 'seller' }, // 용인금속 판매 중지 — 말일까지 이용 · 사는 쪽 한일튜브
  { id: 11, datasetId: 61, buyerCompanyId: 2, startedAt: '2026-07-05T09:00:00', cancelledAt: '2026-08-20T17:00:00' }, // 사는 쪽 한길
  { id: 12, datasetId: 41, buyerCompanyId: 7, startedAt: '2026-09-10T10:00:00' }, // 사는 쪽 건호이엔씨
  { id: 13, datasetId: 51, buyerCompanyId: 6, startedAt: '2026-08-05T13:00:00', endsAt: '2026-10-31', endBy: 'seller' }, // 사는 쪽 태성산업
  { id: 14, datasetId: 81, buyerCompanyId: 5, startedAt: '2026-09-05T10:00:00' }, // 한일튜브 PPA 데이터 · 사는 쪽 용인금속
];
