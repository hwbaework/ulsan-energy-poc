import type { CompanyCard } from '@/stores/useBillingStore';
import { customerKeyOf } from '@/lib/toss-billing';

/**
 * 결제 카드 시드 — 기업마다 법인카드(토스페이먼츠 빌링 데모 값). 기업 번호는 data/companies.ts 와 같다.
 * 화면: 관리 › 기업 정보 › 결제 수단, E-데이터마켓 신청
 */
const at = (d: string) => `${d}T09:00:00`;
const BIN: Record<string, string> = { 신한: '45181500', KB국민: '94110300', 하나: '46179400', 삼성: '53653900', 현대: '43301200' };
const seedCard = (companyId: number, n: number, cardCompany: string, last4: string, isDefault: boolean, date: string, by: string): CompanyCard => ({
  id: `card-${companyId}-${n}`,
  companyId,
  customerKey: customerKeyOf(companyId, 'demo'),
  billingKey: `bk_demo_${companyId}_${n}`,
  cardCompany,
  last4,
  maskedNumber: `${BIN[cardCompany] ?? '43301200'}****${last4.slice(0, 3)}*`,
  cardType: '신용',
  ownerType: '법인',
  isDefault,
  registeredAt: at(date),
  registeredBy: by,
});
/** 데모 — 데이터를 산 기업마다 법인카드. 한일튜브는 두 장(기본 KB국민) */
export const CARD_SEED: CompanyCard[] = [
  seedCard(2, 1, '신한', '4021', true, '2026-06-30', '이수용'),
  seedCard(4, 1, 'KB국민', '7718', true, '2026-06-15', '박발전'),
  seedCard(4, 2, '신한', '0932', false, '2026-09-01', '박발전'),
  seedCard(5, 1, '하나', '3306', true, '2026-06-10', '박용인'),
  seedCard(6, 1, '삼성', '9152', true, '2026-07-15', '태성산업'),
  seedCard(7, 1, '현대', '2480', true, '2026-09-01', '건호이엔씨'),
];
