/**
 * 정적 export 시 미리 생성할 동적 라우트 ID 목록.
 * 목업 ID(1~40) + 픽스처 발전소 ID(LASEE) — 상세 페이지 링크가 404 가 되지 않도록 한다.
 */
import { LASEE_PLANTS, NEW_PLANT_ID_BASE, NEW_PLANT_SLOTS } from '@/constants/plant-mapping';

export const POC_STATIC_IDS: string[] = [
  ...Array.from({ length: 40 }, (_, i) => String(i + 1)),
  ...LASEE_PLANTS.map((p) => String(p.laseeId)),
];

/**
 * 발전소 번호로 여는 화면(발전소 상세 · 예지보전 · 안전)의 주소 — 위 목록 + 새 계약으로 생긴 발전소 번호.
 * 전에는 새 발전소 번호가 없어, 화면에서 새로 승인된 계약의 기업은 발전소 상세 · 예지보전 · 안전이 '없는 화면'이었다(2026-12-01)
 */
export const PLANT_STATIC_IDS: string[] = [
  ...POC_STATIC_IDS,
  ...Array.from({ length: NEW_PLANT_SLOTS }, (_, i) => String(NEW_PLANT_ID_BASE + i + 1)),
];
