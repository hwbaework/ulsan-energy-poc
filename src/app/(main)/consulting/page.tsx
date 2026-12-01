'use client';

import { useRouter } from 'next/navigation';
import { simHeadline } from '@/components/features/consulting/SimReport';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';
import { TABLE, TABLE_HEAD_ROW, TABLE_TH, TABLE_ROW, TABLE_TD } from '@/components/features/DataList';
import { useAuthStore } from '@/stores/useAuthStore';
import { useDiagnosesByCompany } from '@/hooks/consulting/useConsultations';
import { EOK, F1 } from '@/lib/solar-sim';
import type { Diagnosis } from '@/types/consultation';

// 현 단계 showcase = RE100 단일 도메인 (탄소감축·분산에너지는 추후)

export default function ConsultingPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const companyId = user?.companyId ?? 0;
  // 관리자도 내 기업 기록만 — 다른 기업 검토서는 보지 않는다
  const { data: diagnoses } = useDiagnosesByCompany(companyId);
  const diagnosisList = (diagnoses ?? []) as Diagnosis[];
  // 진단 결과 — 행을 누르면 내 컨설팅에서 그 검토서를 연다
  const openReview = (id: number) => router.push(`/consulting/status?review=${id}`);

  // 관리자도 같은 컨설팅 홈을 본다 — 전에는 프로젝트 목록으로 튕겨서 메뉴 "컨설팅 홈"과 화면이 어긋났다

  return (
    <div className="space-y-10">
      <div className="space-y-10">
        {/* 메뉴 이름과 같은 제목 — 다른 RE100 화면과 같은 꼴 */}
        <div className="space-y-6">
          <Breadcrumb items={[{ label: 'RE100', path: '/consulting' }, { label: '컨설팅 홈' }]} />
          <h1 className="text-2xl font-bold text-white">컨설팅 홈</h1>
        </div>
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary/10 via-[#0d1520] to-[#0d1520] ring-1 ring-white/[0.06] p-8 lg:p-12">
          <div className="absolute -top-20 -right-20 h-60 w-60 rounded-full bg-primary/5 blur-3xl" />
          <div className="relative max-w-2xl">
            <Badge variant="primary" className="mb-4 px-3 py-1 text-sm">
              에너지 컨설팅 플랫폼
            </Badge>
            <h2 className="text-2xl lg:text-3xl font-bold text-white leading-tight">
              RE100 달성을 위한
              <br />
              에너지 컨설팅 서비스
            </h2>
            <p className="mt-4 text-sm lg:text-base text-slate-400 leading-relaxed">
              AI 기반 진단으로 우리 기업에 맞는 RE100 이행 방안을 찾아드립니다. 무료진단부터 시작하세요.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button size="lg" onClick={() => router.push('/consulting/diagnosis')}>
                무료 진단 시작하기
                <ArrowRight size={16} className="ml-1" />
              </Button>
            </div>
          </div>
        </div>

        {/* 진단 결과 — 무료진단으로 남긴 검토서 목록. 행을 누르면 내 컨설팅에서 그 검토서를 연다 */}
        <div className="rounded-xl bg-[#0d1520] ring-1 ring-white/[0.06] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.06] flex items-center gap-2">
            <h2 className="text-lg font-semibold text-white">진단 결과</h2>
          </div>
          {diagnosisList.length === 0 ? (
            <p className="px-6 py-6 text-sm text-slate-500">진단 결과 없음 — 무료진단을 받으면 여기에 쌓입니다</p>
          ) : (
            <table className={TABLE}>
              <thead>
                <tr className={TABLE_HEAD_ROW}>
                  <th className={TABLE_TH}>진단일</th>
                  <th className={TABLE_TH}>기업</th>
                  <th className={TABLE_TH}>방식</th>
                  <th className={TABLE_TH}>설치용량</th>
                  <th className={TABLE_TH}>연간 발전량 (1차년)</th>
                  <th className={TABLE_TH}>20년 누적 절감</th>
                  <th className={TABLE_TH} />
                </tr>
              </thead>
              <tbody>
                {diagnosisList.map((d) => {
                  const h = d.sim ? simHeadline(d.sim) : null;
                  return (
                    <tr
                      key={d.id}
                      onClick={() => openReview(d.id)}
                      className={cn(TABLE_ROW, 'cursor-pointer transition-colors hover:bg-white/[0.03]')}
                    >
                      <td className={cn(TABLE_TD, 'tabular-nums')}>{d.createdAt?.slice(0, 10)}</td>
                      <td className={cn(TABLE_TD, 'font-medium')}>{d.sim?.site ?? ''}</td>
                      <td className={TABLE_TD}>{h?.mode ?? ''}</td>
                      <td className={cn(TABLE_TD, 'tabular-nums')}>{h ? `${h.cap.toLocaleString()} kW` : ''}</td>
                      <td className={cn(TABLE_TD, 'tabular-nums')}>{h ? `${F1(h.gen1 / 1000)} MWh` : ''}</td>
                      <td className={cn(TABLE_TD, 'font-bold tabular-nums')}>{h ? `${EOK(h.save20)} 억원` : ''}</td>
                      <td className={cn(TABLE_TD, 'text-right')}>
                        <ChevronRight size={16} className="ml-auto text-slate-500" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
