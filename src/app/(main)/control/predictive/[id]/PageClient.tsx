'use client';

import { BackButton } from '@/components/layout/PageTitle';
import { KstNowChip } from '@/components/features/control/KstNowChip';
import { useParams } from 'next/navigation';
import { Breadcrumb } from '@/components/layout';
import { useMonitoringPlantDetail, useMonitoringPlants } from '@/hooks/monitoring/useMonitoring';
import { useMyPlantMatcher, filterPlantsByOwnership } from '@/hooks/monitoring/useMyPlantFilter';
import { DxPredictiveBoard } from '@/components/features/control/DxPredictiveBoard';

// 예지보전 상세 — 발전소 1곳의 DX 스마트센서 대시보드(요약 카드 · 설비별 상태 · 발전량 추이 · 센서 상세).

export default function PredictiveDetailPage() {
  const { id } = useParams<{ id: string }>();
  // 돌아갈 목록이 있을 때만 뒤로 버튼 — 발전소가 1개인 기업 계정은 목록 없이 바로 여기로 온다(목록 화면과 같은 규칙, 2026-12-01)
  const { data: allPlants = [] } = useMonitoringPlants();
  const myPlantMatcher = useMyPlantMatcher();
  const showBack = filterPlantsByOwnership(allPlants, myPlantMatcher).filter((p) => p.type === 'SOLAR').length > 1;
  const numId = Number(id);
  const { data: plant, isLoading } = useMonitoringPlantDetail(numId);

  if (isLoading || !plant) {
    return (
      <div className="space-y-6">
        <Breadcrumb items={[{ label: '통합관제', path: '/dashboard' }, { label: '예지보전', path: '/control/predictive' }]} />
        <p className="text-sm text-slate-400">불러오는 중…</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[
          { label: '통합관제', path: '/dashboard' },
          { label: '예지보전', path: '/control/predictive' },
          { label: plant.name },
        ]}
      />
      <div className="flex flex-wrap items-center gap-3">
        {showBack && (
          <BackButton href="/control/predictive" label="예지보전 목록으로" />
        )}
        <h1 className="text-xl font-bold text-white">{plant.name}</h1>
        <KstNowChip />
      </div>

      {/* DX 스마트센서 대시보드(아이티공간 연계 v1.1 7장) — 값이 없으면 미수신 · 미산출 */}
      {plant.type === 'SOLAR' && <DxPredictiveBoard plantId={plant.plantId} />}
    </div>
  );
}
