/**
 * 일출 · 일몰 시각 — 날짜와 위도 · 경도로 계산한다(API 없이 나오는 실제 값, NOAA 태양 위치 식).
 * 관제 홈 상단에 고정으로 적혀 있던 '06시 09분 / 18시 29분'을 대신한다(2026-12-01 사용자: 화면에 나가는 가짜 값을 실제 값으로).
 * 정확도는 1~2분 안 — 기상청 발표값과 그 정도 차이가 날 수 있다(대기 굴절은 표준값 0.833° 로 둔다).
 */

/** 울산미포 국가산업단지 — 관제 지도의 중심(app/(main)/monitoring 의 지도 center 와 같은 자리) */
export const ULSAN_MIPO = { latitude: 35.508, longitude: 129.35 } as const;

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** 그 날의 일출 · 일몰(한국 시각 'HH:mm'). 해가 뜨지 않거나 지지 않는 날은 null(한국에서는 없다) */
export function sunTimes(date: Date, latitude: number = ULSAN_MIPO.latitude, longitude: number = ULSAN_MIPO.longitude): { sunrise: string; sunset: string } | null {
  // 한국 시각 기준 그 날의 연중 날짜
  const kst = new Date(date.getTime() + 9 * 3600_000);
  const start = Date.UTC(kst.getUTCFullYear(), 0, 0);
  const dayOfYear = Math.floor((Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate()) - start) / 86_400_000);
  // 연중 각(라디안) — 정오 기준
  const g = ((2 * Math.PI) / 365) * (dayOfYear - 1 + 0.5);
  // 균시차(분) · 태양 적위(라디안)
  const eqTime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl =
    0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  // 해가 지평선(굴절 포함 90.833°)에 걸리는 시간각
  const cosH = Math.cos(rad(90.833)) / (Math.cos(rad(latitude)) * Math.cos(decl)) - Math.tan(rad(latitude)) * Math.tan(decl);
  if (cosH < -1 || cosH > 1) return null;
  const h = deg(Math.acos(cosH));
  // UTC 분 → 한국 시각(+540분)
  const toKst = (utcMinutes: number) => {
    const m = Math.round((((utcMinutes + 540) % 1440) + 1440) % 1440);
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };
  return { sunrise: toKst(720 - 4 * (longitude + h) - eqTime), sunset: toKst(720 - 4 * (longitude - h) - eqTime) };
}
