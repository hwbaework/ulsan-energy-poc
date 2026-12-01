'use client';

/**
 * EV 충전설비 상세 — 발전소(인버터 · 호기 · 모듈)와 구조가 달라 따로 그린다. 값 근거는 src/lib/ev-chargers.ts
 */
import { useEffect, useMemo, useState } from 'react';
import { SectionCard } from '@/components/features';
import { TABLE, TABLE_HEAD_ROW, TABLE_ROW, TABLE_TD, TABLE_TH } from '@/components/features/DataList';
import { StatusPill } from '@/components/ui/Design';
import { EV_CHARGER_COUNT, EV_KIND_LABEL, EV_STATE_LABEL, EV_V2G_COUNT, evChargersAt } from '@/lib/ev-chargers';

/** 1분마다 다시 계산 */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-accent/20 bg-surface-card p-4">
      <p className="mb-1 text-sm text-slate-300">{label}</p>
      <p className="text-2xl font-bold tabular-nums text-white">{value}</p>
    </div>
  );
}

export function EvChargerDetail() {
  const now = useNow();
  const chargers = useMemo(() => evChargersAt(now), [now]);
  const charging = chargers.filter((c) => c.state === 'CHARGING').length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="충전기" value={`${EV_CHARGER_COUNT}대`} />
        <Kpi label="양방향" value={`${EV_V2G_COUNT}대`} />
        <Kpi label="일반" value={`${EV_CHARGER_COUNT - EV_V2G_COUNT}대`} />
        <Kpi label="충전 중" value={`${charging}대`} />
      </div>

      <SectionCard title={`충전기별 현황 (${chargers.length})`} noPadding>
        <table className={TABLE}>
          <thead>
            <tr className={TABLE_HEAD_ROW}>
              <th className={TABLE_TH}>충전기</th>
              <th className={TABLE_TH}>구분</th>
              <th className={TABLE_TH}>상태</th>
            </tr>
          </thead>
          <tbody>
            {chargers.map((c) => (
              <tr key={c.no} className={TABLE_ROW}>
                <td className={TABLE_TD}>
                  <span className="text-sm font-medium text-white">충전기 #{c.no}</span>
                </td>
                <td className={TABLE_TD}>
                  <span className="text-sm text-slate-300">{EV_KIND_LABEL[c.kind]}</span>
                </td>
                <td className={TABLE_TD}>
                  <StatusPill tone={c.state === 'CHARGING' ? 'normal' : 'muted'} label={EV_STATE_LABEL[c.state]} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </SectionCard>
    </div>
  );
}
