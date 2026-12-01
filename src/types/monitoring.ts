export type PlantStatus = 'NORMAL' | 'WARNING' | 'ANOMALY' | 'MAINTENANCE' | 'OFFLINE';
export type AnomalyActionStatus =
  | 'DETECTED'
  | 'ACKNOWLEDGED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'FALSE_ALARM';
/** 통합관제 설비 종류 — 발전원 셋(태양광 · ORC · 연료전지) + EV 충전설비(발전원이 아니라 충전 설비, lib/ev-chargers) */
export type EnergySource = 'SOLAR' | 'ORC' | 'FUEL_CELL' | 'EV_CHARGER';
/** 계약 유형 — 울산 에자자는 자가소비·온사이트 PPA 두 가지만 운영 */
export type PlantContractKind = 'SELF_CONSUMPTION' | 'ONSITE';
/** 계약 하나의 몫 — 유형 + 계약 용량 kW */
export interface PlantContractSplit {
  kind: PlantContractKind;
  capacityKw: number;
}
export interface InverterStatus {
  number: number;
  capacity: number;
  connectionState: 'NORMAL' | 'ERROR';
  lastDataAt: string;
  dc: { voltage: number; current: number; power: number };
  ac: {
    voltR: number;
    voltS: number;
    voltT: number;
    currentR: number;
    currentS: number;
    currentT: number;
    power: number;
  };
  powerFactor: number;
  frequency: number;
  dailyEnergy: number;
  totalEnergy: number;
  statusMessages: string[];
}

export interface PlantConnectionStatus {
  rtuPower: 'ON' | 'OFF';
  rtuConnection: 'NORMAL' | 'ERROR';
  inverterConnections: { number: number; state: 'NORMAL' | 'ERROR' }[];
}

export interface MonitoringPlant {
  plantId: number;
  name: string;
  type: string;
  status: PlantStatus;
  address: string;
  capacity: number;
  currentOutput: number;
  dailyEnergy?: number;
  monthlyEnergy?: number;
  totalEnergy?: number;
  utilizationRate?: number;
  dailyCo2Reduction?: number;
  connectionStatus?: PlantConnectionStatus;
  inverters?: InverterStatus[];
  latitude?: number;
  longitude?: number;
  contractType?: PlantContractKind;
  /** 계약 유형 목록 — 혼합 계약(한일튜브: 자가소비 + onsite)은 두 개 */
  contractTypes?: PlantContractKind[];
  /** 계약별 용량 — 혼합 계약은 설비 용량이 계약별로 나뉜다. 없으면 계약 하나가 설비 전체 */
  contracts?: PlantContractSplit[];
  /** 최근 이상감지 요약 (발전소 상세 '이상감지 최근 7일') */
  anomalies?: PlantAnomalySummary[];
}

export interface PlantAnomalySummary {
  id: number;
  title: string;
  severity: string;
  detectedAt: string;
  status: string;
}

export interface MonitoringConsumer {
  id: number;
  companyId: number;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  /** 아래 넷은 근거 자료가 있을 때만(데모 시드에는 없다) */
  reTargetPct?: number;
  reCurrentPct?: number;
  monthlyDemandKwh?: number;
  monthlySupplyKwh?: number;
  todaySupplyKwh?: number;
}

export interface PlantContract {
  id: number;
  powerStationId: number;
  powerStationName: string;
  consumerCompanyId: number;
  consumerCompanyName: string;
  contractType: string;
  contractCapacityKw: number;
  contractStart: string;
  contractEnd: string;
  status: string;
}

export interface AnomalyEvent {
  id: number;
  plantId: number;
  plantName: string;
  severity: string;
  status: string;
  title: string;
  detectedAt: string;
  resolvedAt?: string;
}

export interface ConsumerSupplyImpact {
  companyId: number;
  consumerName: string;
  activeAnomalies: {
    anomalyId: number;
    plantId: number;
    plantName: string;
    title: string;
    severity: string;
    status: string;
    contractCapacityKw: number;
  }[];
  totalContractCapacityKw: number;
  impactedCapacityKw: number;
}

export interface ConsumerSupplyDemand {
  companyId: number;
  consumerName: string;
  monthlyDemandKwh: number;
  monthlySupplyKwh: number;
  todaySupplyKwh: number;
  supplyDemandRatioPct: number;
  reTargetPct: number;
  reCurrentPct: number;
  ppaDetails: {
    contractNumber: string;
    plantName: string;
    contractCapacityKw: number;
    monthlyGenerationKwh: number;
    fulfillmentPct: number;
  }[];
}

export interface AnomalyImpact {
  anomalyId: number;
  title: string;
  severity: string;
  status: string;
  plantId: number;
  plantName: string;
  affectedConsumers: {
    companyId: number;
    companyName: string;
    contractCapacityKw: number;
    contractType: string;
  }[];
  affectedPpaContracts: {
    contractId: number;
    contractNumber: string;
    status: string;
    allocatedCapacityKw: number;
    consumerName: string;
  }[];
}
