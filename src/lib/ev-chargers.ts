/**
 * EV 충전설비 — 통합관제에 보이는 설비(발전원이 아니라 충전 설비라 총 설비 용량 · 발전량 · 감축량 합계에 넣지 않는다).
 *
 * | 무엇 | 값 | 근거 |
 * |---|---|---|
 * | 대수 | 6대 | 26년도 연차평가 발표자료 p.29 'EV 충전설비 6대 납품 · 설치' |
 * | 양방향 | 2대 | 같은 자료 p.12 성과지표 10-5 '양방향 EV 충전기 2대' |
 * | 설치 예정지 | 울산국가산단 통합안전관리센터 | 같은 자료 p.29 구축 배치도 |
 * | 수행기관 | 울산테크노파크 | 같은 자료 p.12 |
 *
 * 자료에 없는 것 — 한 대당 용량(kW), 충전량, 좌표. 그래서 용량은 넣지 않고 지도에도 표시하지 않는다(목록 · 상세에만).
 * 상태(충전 중 / 대기)는 실제 수집 항목이 정해지기 전의 **가정**이다 — 시각으로 정해지는 데모 값이고, 수집 항목이 정해지면 이 파일만 고친다.
 */

/** 충전기 구분 — 양방향(V2G: 차에서 전기를 되받을 수 있다) / 일반 */
export type EvChargerKind = 'V2G' | 'NORMAL';
export const EV_KIND_LABEL: Record<EvChargerKind, string> = { V2G: '양방향', NORMAL: '일반' };

export const EV_CHARGER_COUNT = 6;
export const EV_V2G_COUNT = 2;

export interface EvCharger {
  no: number;
  kind: EvChargerKind;
}
/** 1 · 2번이 양방향, 3~6번이 일반 */
export const EV_CHARGERS: EvCharger[] = Array.from({ length: EV_CHARGER_COUNT }, (_, i) => ({
  no: i + 1,
  kind: i < EV_V2G_COUNT ? 'V2G' : 'NORMAL',
}));

export type EvChargerState = 'CHARGING' | 'IDLE';
export const EV_STATE_LABEL: Record<EvChargerState, string> = { CHARGING: '충전 중', IDLE: '대기' };

/** 그 시각의 충전기 상태(가정) — 30분마다 바뀌는 결정적 값. 근무 시간(08~19시)에 충전 중이 많다 */
export function evChargersAt(t: Date): (EvCharger & { state: EvChargerState })[] {
  const slot = Math.floor(t.getTime() / 1_800_000);
  const hour = t.getHours();
  const busy = hour >= 8 && hour < 19 ? 0.55 : 0.15;
  return EV_CHARGERS.map((c) => {
    const x = Math.sin(slot * 12.9898 + c.no * 78.233) * 43758.5453;
    const r = x - Math.floor(x);
    return { ...c, state: r < busy ? 'CHARGING' : 'IDLE' };
  });
}
