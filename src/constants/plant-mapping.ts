import { DEMO_COMPANIES } from './demo-companies';

export interface LaseePlantInfo {
  laseeId: number;
  name: string;
  latitude: number;
  longitude: number;
}

/**
 * 계약 건물·발전자산 — 근거: DT정리v0.84_내용정리(260916) "2. 건물" 시트
 * 좌표: 태양광 5개소는 기존 관제 좌표, 연료전지·ORC 는 주소(상개동 427-5 / 사평로 119) 지오코딩 근사값 — 정확 좌표 확인 필요
 */
/** 태양광 6개소는 기업 기준표(demo-companies)에서 — 이름 · 좌표를 여기서 다시 적지 않는다. 순서는 발전소 번호 */
const SOLAR_PLANTS: LaseePlantInfo[] = [...DEMO_COMPANIES]
  .sort((a, b) => a.plantId - b.plantId)
  .map((c) => ({ laseeId: c.plantId, name: c.name, latitude: c.latitude, longitude: c.longitude }));

export const LASEE_PLANTS: LaseePlantInfo[] = [
  ...SOLAR_PLANTS,
  { laseeId: 17601, name: '연료전지', latitude: 35.50376, longitude: 129.31617 }, // 남구 상개동 427-5 (근사)
  { laseeId: 17602, name: 'ORC', latitude: 35.502657, longitude: 129.329262 }, // 남구 사평로 119 (근사)
];

export const LASEE_PLANT_MAP: Record<number, LaseePlantInfo> = Object.fromEntries(
  LASEE_PLANTS.map((p) => [p.laseeId, p]),
);

export function isLaseePlant(plantId: number): boolean {
  return plantId in LASEE_PLANT_MAP;
}

export function getLaseeCoords(laseeId: number): { latitude: number; longitude: number } | null {
  const info = LASEE_PLANT_MAP[laseeId];
  return info ? { latitude: info.latitude, longitude: info.longitude } : null;
}
