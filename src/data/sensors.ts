/**
 * DX 센서 목록 — 센서 1개 = 인버터 1대. 통합관제 발전소의 인버터 수, 예지보전 · 안전 화면의 '인버터 #n' 이 모두 이 표에서 나온다.
 * plantId 는 data/companies.ts 의 발전소 번호
 */
/** 대상 DX 센서 — 문서 3장 9대 + 한길 · 건호이엔씨(들어온다고 가정) */
export interface DxSensor {
  /** 우리 발전소 id(LASEE) — 회사 단위 */
  plantId: number;
  /** DX 쪽 발전소 코드 — 용인금속은 17511 · 17558 두 개 */
  plantCode: number;
  deviceName: string;
  clientId: string;
  mac: string;
}
export const DX_SENSORS: DxSensor[] = [
  { plantId: 17514, plantCode: 17514, deviceName: '한일튜브1', clientId: 'ictm_d53812d1', mac: 'F4:69:D5:38:12:D1' },
  { plantId: 17514, plantCode: 17514, deviceName: '한일튜브2', clientId: 'ictm_d53812df', mac: 'F4:69:D5:38:12:DF' },
  { plantId: 17514, plantCode: 17514, deviceName: '한일튜브3', clientId: 'ictm_d53812d3', mac: 'F4:69:D5:38:12:D3' },
  { plantId: 17514, plantCode: 17514, deviceName: '한일튜브4', clientId: 'ictm_d53812cf', mac: 'F4:69:D5:38:12:CF' },
  { plantId: 17511, plantCode: 17511, deviceName: '용인금속01', clientId: 'USG_YI01', mac: 'F4:69:D5:38:12:CA' },
  { plantId: 17511, plantCode: 17511, deviceName: '용인금속02', clientId: 'USG_YI02', mac: 'F4:69:D5:38:12:CE' },
  { plantId: 17511, plantCode: 17558, deviceName: '용인금속03', clientId: 'USG_YI03', mac: 'F4:69:D5:38:12:C3' },
  { plantId: 17511, plantCode: 17558, deviceName: '용인금속04', clientId: 'USG_YI04', mac: 'F4:69:D5:38:12:C8' },
  { plantId: 17512, plantCode: 17512, deviceName: '태성산업', clientId: 'USG_TS01', mac: 'F4:69:D5:38:12:D4' },
  // 한길(17515) · 건호이엔씨(17513) — 연계 문서 v1.1 센서 목록에 아직 없음. 들어온다고 가정한 자리이며
  // clientId · MAC 은 아이티공간에서 받으면 교체(지금 값은 자리표시)
  { plantId: 17515, plantCode: 17515, deviceName: '한길', clientId: 'USG_HG01', mac: 'PENDING:17515:01' },
  { plantId: 17513, plantCode: 17513, deviceName: '건호이엔씨', clientId: 'USG_GH01', mac: 'PENDING:17513:01' },
];
