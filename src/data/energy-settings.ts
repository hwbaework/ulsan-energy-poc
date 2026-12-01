import { ELEC_FACTOR } from '@/lib/constants/emission-factor';

/**
 * 에너지 설정 기본값 — 관리 › 시스템 › 에너지 설정이 처음 보여 주는 값. 화면에서 고치면 브라우저에 저장되어 이 값을 덮는다.
 * 대시보드 · 무료진단 · 온실가스 · 운전 일정이 읽는다. 값은 모두 글자(숫자도 '9.0' 처럼)
 */
export const ENERGY_SETTINGS_SEED: Record<string, string> = {
  CO2_EMISSION_FACTOR: String(ELEC_FACTOR), // tCO₂/MWh — 국가 전력배출계수
  CO2_FACTOR_YEAR: '2023', // 배출계수 기준 연도
  CO2_FACTOR_PUBLISHED: '2025-12-17', // 기후에너지환경부 공표일
  CLIMATE_CHG: '9.0', // ₩/kWh — 기후환경요금
  PPA_WEEKEND_OFF: '1', // 무료진단 PPA — 주말 인버터 OFF
  PPA_HOLIDAY_OFF: '1', // 무료진단 PPA — 공휴일 인버터 OFF
  PPA_OFF_START: '17:00', // PPA 인버터 매일 OFF 시각
  PPA_ON_TIME: '10:00', // PPA 인버터 매일 ON 시각
  FUEL_ADJ: '5.0', // ₩/kWh — 연료비조정요금 (2026 3분기)
  KEPCO_UNIT_PRICE: '152.3', // ₩/kWh — 한전 산업용 단가. 자가소비 절감액 = 발전량 × 이 값
  PPA_UNIT_PRICE: '138.0', // ₩/kWh — 온사이트 PPA 계약 단가. PPA 요금 = 발전량 × 이 값
};

/**
 * 태양광 설치 단가(원/kW) — 무료진단의 기본값과 전력거래 계약 시드가 같은 값을 쓴다(2026-12-01 사용자: 무료진단에서 본 숫자와 계약 조건이 다르면 설명하기 어렵다).
 * 135만 원 — 원본 시뮬레이터의 기본값. 2026-10-12 에 무료진단만 150만 원('보수적으로 높게 잡은 임의 값')으로 올려 두어 계약 샘플과 어긋났었다.
 * PPA 단가의 기본값은 위 표의 PPA_UNIT_PRICE(138원/kWh) 하나다.
 */
export const INSTALL_UNIT_PRICE = 1_350_000;
