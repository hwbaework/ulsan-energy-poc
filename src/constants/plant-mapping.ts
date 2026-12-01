import { DEMO_COMPANIES, FACILITY_COMPANIES } from '@/data/companies';

export interface LaseePlantInfo {
  laseeId: number;
  name: string;
  /** 좌표 — 없으면 지도에 표시하지 않는다(목록 · 상세에만) */
  latitude?: number;
  longitude?: number;
}

/**
 * 계약 건물·발전자산 — 근거: DT정리v0.84_내용정리(260916) "2. 건물" 시트
 * 좌표: 태양광 5개소는 기존 관제 좌표, 연료전지·ORC 는 주소(상개동 427-5 / 사평로 119) 지오코딩 근사값 — 정확 좌표 확인 필요
 */
/** 태양광 6개소는 기업 기준표(data/companies)에서 — 이름 · 좌표를 여기서 다시 적지 않는다. 순서는 발전소 번호 */
const SOLAR_PLANTS: LaseePlantInfo[] = [...DEMO_COMPANIES]
  .sort((a, b) => a.plantId - b.plantId)
  .map((c) => ({ laseeId: c.plantId, name: c.name, latitude: c.latitude, longitude: c.longitude }));

/** 설비만 있는 기업의 설비 이름 = 기업명(태양광 발전소와 같은 규칙, data/companies FACILITY_COMPANIES). 전에는 '연료전지' · 'ORC' 처럼 종류가 이름이라 종류 칩과 같은 글자가 두 번 나왔다(2026-12-01 사용자) */
const facilityName = (plantId: number) => FACILITY_COMPANIES.find((c) => c.plantId === plantId)?.name ?? '';

export const LASEE_PLANTS: LaseePlantInfo[] = [
  ...SOLAR_PLANTS,
  { laseeId: 17601, name: facilityName(17601), latitude: 35.50376, longitude: 129.31617 }, // 남구 상개동 427-5 (근사)
  { laseeId: 17602, name: facilityName(17602), latitude: 35.502657, longitude: 129.329262 }, // 남구 사평로 119 (근사)
  // 울산국가산단 통합안전관리센터 — **임의 좌표**(2026-12-01 사용자: 좌표는 임의로, 한 곳에 6대 설치하는 그림으로). 실제 위치를 받으면 바꾼다
  { laseeId: 17603, name: facilityName(17603), latitude: 35.5093, longitude: 129.3368 },
];

export const LASEE_PLANT_MAP: Record<number, LaseePlantInfo> = Object.fromEntries(
  LASEE_PLANTS.map((p) => [p.laseeId, p]),
);

/**
 * 새 계약으로 생긴 발전소의 번호 — 신청에 발전소가 없으면 계약에 90000 + 계약 번호를 준다(stores/useTradingPocStore).
 * 발전소 상세 · 예지보전 · 안전의 주소가 이 번호를 받아야 해서(정적 export 라 미리 정해 둔 번호만 열린다) 자리 수를 정해 둔다(mocks/poc/staticIds).
 */
export const NEW_PLANT_ID_BASE = 90_000;
/** 새 발전소 번호 자리 — 계약 번호 1~80 까지 */
export const NEW_PLANT_SLOTS = 80;
