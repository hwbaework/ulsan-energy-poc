import type { SettleAccount } from '@/stores/useSettleAccountStore';

/**
 * 정산 계좌 시드 — 기업 번호 → 계좌. 데이터를 파는 기업(한길 · 한일튜브 · 용인금속 · 태성산업 · 건호이엔씨).
 * 기업 번호는 data/companies.ts 와 같다. 화면: 관리 › 기업 정보 › 정산 계좌
 */
export const SETTLE_ACCOUNT_SEED: Record<number, SettleAccount> = {
  2: { bank: 'BNK경남', number: '207-0123-4567-01', holder: '한길', updatedAt: '2025-05-02T10:00:00', updatedBy: '이수용' },
  4: { bank: 'IBK기업', number: '301-045218-01-012', holder: '한일튜브', updatedAt: '2026-06-01T09:30:00', updatedBy: '박발전' },
  5: { bank: 'KB국민', number: '612301-04-118204', holder: '용인금속', updatedAt: '2026-06-03T14:10:00', updatedBy: '용인금속 관리자' },
  6: { bank: 'BNK부산', number: '101-2045-6610-07', holder: '태성산업', updatedAt: '2026-06-05T11:00:00', updatedBy: '태성산업 관리자' },
  7: { bank: 'NH농협', number: '351-1182-4409-23', holder: '건호이엔씨', updatedAt: '2026-06-08T16:20:00', updatedBy: '건호이엔씨 관리자' },
};
