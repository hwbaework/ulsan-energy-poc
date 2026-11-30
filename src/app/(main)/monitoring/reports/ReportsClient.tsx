'use client';

/**
 * 보고서 2단계 — 선택한 발전소(또는 전체)의 월별 보고서 문서 목록 + 문서 본문 + PDF(미리보기와 같은 문서).
 * 1단계(발전소 목록)는 reports/page.tsx. 근거: 3차년도 사업계획서 p.42 정기보고, p.139, WBS 1.5.1
 * - 종류 2가지: 발전 실적 · 이상감지. 매월 1건씩 자동 생성
 * - 외부 제출 양식은 없다(내부 보고·검증용)
 */
import { LIST_PREVIEW_GRID } from '@/components/features/DataList';
import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useQueries } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, FileText, Search } from 'lucide-react';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { LIMIT } from '@/lib/field-limits';
import { Button } from '@/components/ui/Button';
import { SectionCard } from '@/components/features';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { CONTRACT_KIND, isAnomaly, sourceOf } from '@/lib/design';
import { cn } from '@/lib/utils';
import { generateReportHtml, type ReportPreviewDoc, type ReportPreviewSection } from '@/lib/utils';
import { printGhgStatement as printDoc } from '@/lib/utils/ghgStatementForm';
import * as monitoringApi from '@/api/monitoring/monitoring';
import type { PlantHistoryPoint } from '@/api/monitoring/monitoring';
import { monitoringKeys } from '@/api/queryKeys';
import { useMonitoringPlants } from '@/hooks/monitoring/useMonitoring';
import { useAnomalies } from '@/hooks/monitoring/useAnomalies';
import { useMyPlantMatcher, filterPlantsByOwnership } from '@/hooks/monitoring/useMyPlantFilter';
import { contractHref, expandByContract } from '@/lib/contract-plants';
import type { PlantContractKind } from '@/types/monitoring';

/* ── 문서 정의 ── */

type ReportKind = 'generation' | 'anomaly';
const KIND_LABEL: Record<ReportKind, string> = { generation: '발전 실적', anomaly: '이상감지' };

interface ReportDoc {
  id: string;
  kind: ReportKind;
  month: string; // YYYY-MM
  title: string;
  period: string;
  from: string;
  to: string;
  days: string[];
  createdAt: string; // 익월 1일 (월 마감 후 생성)
}

const now = new Date();
const THIS_YEAR = now.getFullYear();
const THIS_MONTH = `${THIS_YEAR}-${String(now.getMonth() + 1).padStart(2, '0')}`;

function monthDoc(kind: ReportKind, year: number, m: number): ReportDoc {
  const month = `${year}-${String(m).padStart(2, '0')}`;
  const last = new Date(year, m, 0).getDate();
  const days = Array.from({ length: last }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const next = m === 12 ? `${year + 1}-01-01` : `${year}-${String(m + 1).padStart(2, '0')}-01`;
  return {
    id: `${kind}-${month}`,
    kind,
    month,
    title: `${year}년 ${m}월 ${KIND_LABEL[kind]} 보고서`,
    period: `${year}년 ${m}월 (1일 ~ ${last}일)`,
    from: days[0]!,
    to: days[last - 1]!,
    days,
    createdAt: month === THIS_MONTH ? '작성 중' : next,
  };
}

/** 이상감지 보고서는 발전소당 1건(전체 기간 누적) — 매달 만들 만큼 이상이 생기지 않는다 */
const ANOMALY_DOC: ReportDoc = {
  id: 'anomaly-all',
  kind: 'anomaly',
  month: '',
  title: '이상감지 보고서',
  period: '전체 기간',
  from: '',
  to: '',
  days: [],
  createdAt: '이상 발생 시 갱신',
};

/** 해당 연도의 문서: 발전 실적은 월별(1월 ~ 금년면 금월, 최신순) + 이상감지 1건 */
function docsOfYear(year: number): ReportDoc[] {
  const lastMonth = year === THIS_YEAR ? now.getMonth() + 1 : year < THIS_YEAR ? 12 : 0;
  const docs: ReportDoc[] = [ANOMALY_DOC];
  for (let m = lastMonth; m >= 1; m--) docs.push(monthDoc('generation', year, m));
  return docs;
}

/** 이력 점(시간별) → 일별 발전량·발전시간. dailyEnergy 는 그날 누적값이라 하루 최댓값이 그날 발전량 */
function summarizeDays(points: PlantHistoryPoint[]) {
  const byDay = new Map<string, { energy: number; hours: number }>();
  for (const p of points) {
    const day = p.time.slice(0, 10);
    const d = byDay.get(day) ?? { energy: 0, hours: 0 };
    d.energy = Math.max(d.energy, p.dailyEnergy);
    if (p.acPower > 0) d.hours += 1;
    byDay.set(day, d);
  }
  return byDay;
}

const MONTH_OPTIONS = [{ value: 'all', label: '전체' }, ...Array.from({ length: 12 }, (_, i) => ({ value: String(12 - i).padStart(2, '0'), label: `${12 - i}월` }))];
const KIND_OPTIONS = [
  { value: 'all', label: '전체 종류' },
  { value: 'generation', label: KIND_LABEL.generation },
  { value: 'anomaly', label: KIND_LABEL.anomaly },
];

/* ── 화면 ── */

export default function ReportsClient() {
  const router = useRouter();
  // 발전소 목록 화면도 '전체'도 없다 — 보고서 메뉴를 누르면 첫 기업이 골라진 채로 열리고, 기업은 오른쪽 셀렉트로 바꾼다.
  // 여러 기업을 한 목록에 섞으면 줄마다 기업 칸이 필요해져서, 관리자 대시보드처럼 항상 기업 하나를 본다(2026-11-25 사용자)
  const routeScope = useParams<{ plantId?: string }>().plantId; // 주소의 발전소 ID(없으면 첫 기업)
  const routeContract = useSearchParams().get('contract') as PlantContractKind | null;
  const [year, setYear] = useState(THIS_YEAR);
  const [monthFilter, setMonthFilter] = useState('all');
  const [kindFilter, setKindFilter] = useState('all');
  // 문서 검색 — 보고서 목록 카드 제목 줄 오른쪽(온실가스 보고서와 같은 자리, 2026-11-25 사용자)
  const [query, setQuery] = useState('');

  /* 범위: 발전소 하나 */
  const { data: allPlants } = useMonitoringPlants();
  const myPlantMatcher = useMyPlantMatcher();
  const myPlants = useMemo(() => filterPlantsByOwnership(allPlants ?? [], myPlantMatcher), [allPlants, myPlantMatcher]);
  // 기업 셀렉트 — 계약 하나가 선택지 하나, 보고서가 있는 태양광만(연료전지 · ORC 는 보고서 항목이 아직 없다)
  const companyChoices = useMemo(() => expandByContract(myPlants.filter((p) => p.type === 'SOLAR')), [myPlants]);
  // 지금 보는 계약 — 주소에 있으면 그것, 없으면 첫 기업. 계약이 둘인 발전소인데 주소에 계약이 없으면 그 발전소의 첫 계약
  const current =
    companyChoices.find((c) => String(c.plantId) === routeScope && (!routeContract || c.contractKind === routeContract)) ??
    (routeScope ? undefined : companyChoices[0]);
  const scope = current ? String(current.plantId) : (routeScope ?? '');
  const contract = current ? (current.contractKind ?? null) : routeContract;
  // 계약 하나 = 항목 하나 — 이름은 "한일튜브(PPA)", 값은 계약 용량 몫(share)
  const plants = useMemo(() => {
    const items = expandByContract(myPlants.filter((p) => String(p.plantId) === scope));
    const picked = items.filter((c) => c.contractKind === contract);
    return picked.length > 0 ? picked : items;
  }, [myPlants, scope, contract]);
  // 연료전지·ORC 는 아직 보고서 항목이 정해지지 않아 문서를 만들지 않는다(빈 상태)
  const hasReport = plants.length > 0 && plants.every((p) => p.type === 'SOLAR');

  const docs = useMemo(
    () =>
      hasReport
        ? docsOfYear(year).filter(
            (d) =>
              (kindFilter === 'all' || d.kind === kindFilter) &&
              (d.kind === 'anomaly' || monthFilter === 'all' || d.month.endsWith(`-${monthFilter}`)) &&
              (!query.trim() || d.title.toLowerCase().includes(query.trim().toLowerCase())),
          )
        : [],
    [hasReport, year, monthFilter, kindFilter, query],
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // 처음부터 맨 위 문서가 열려 있고, 다른 행을 누르면 오른쪽이 그 문서로 바뀐다
  const selected = docs.find((d) => d.id === selectedId) ?? docs[0] ?? null;
  const scopeName = plants[0]?.displayName ?? '';
  const titleSuffix = scopeName ? ` · ${scopeName}` : '';
  const capacityTotal = plants.reduce((s, p) => s + p.capacity, 0);
  const scopeLabel = scopeName;

  /* 선택 문서의 발전 이력 */
  const historyQueries = useQueries({
    queries: plants.map((p) => ({
      queryKey: monitoringKeys.plantHistory(p.plantId, selected?.from ?? '', selected?.to ?? ''),
      queryFn: () => monitoringApi.getPlantHistory(p.plantId, selected!.from, selected!.to),
      enabled: !!selected && selected.kind === 'generation',
      staleTime: 60_000,
    })),
  });

  /* 선택 문서의 이상 목록 */
  const { data: anomalyData } = useAnomalies({ size: 100 });
  const anomalies = useMemo(() => {
    if (!selected) return [];
    const raw: any[] = anomalyData ? (Array.isArray(anomalyData) ? anomalyData : ((anomalyData as any)?.content ?? [])) : [];
    const mine = new Set(plants.map((p) => p.plantId));
    return raw
      .filter((a: any) => !a.resolvedAt) // 보고서의 이상 건수는 진행 중인 것만
      .map((a: any) => ({
        id: a.id as number,
        plantId: (a.plantId ?? a.powerStationId ?? 0) as number,
        plantName: (a.plantName ?? a.powerStationName ?? '') as string,
        plantType: (a.detectionType ?? 'SOLAR') as string,
        title: (a.title ?? '') as string,
        severity: (a.severity ?? 'normal') as string,
        status: (a.status ?? 'NORMAL') as string,
        detectedAt: (a.detectedAt ?? a.createdAt ?? '') as string,
      }))
      // 이상감지 보고서는 전체 기간, 발전 실적 보고서는 그 달만
      .filter((a) => isAnomaly(a.severity, a.status) && (selected.kind === 'anomaly' || a.detectedAt.startsWith(selected.month)) && mine.has(a.plantId))
      .sort((x, y) => (x.detectedAt < y.detectedAt ? 1 : -1));
  }, [anomalyData, plants, selected]);

  /* 발전 실적 집계 */
  const generationRows = useMemo(
    () =>
      plants.map((plant, i) => {
        let energy = 0;
        let hours = 0;
        summarizeDays(historyQueries[i]?.data ?? []).forEach((d) => {
          energy += d.energy * plant.share; // 계약 용량 몫
          hours += d.hours;
        });
        return { plant, energy: Math.round(energy), hours, anomalies: anomalies.filter((a) => a.plantId === plant.plantId).length };
      }),
    [plants, historyQueries, anomalies],
  );
  const genTotal = generationRows.reduce((s, r) => s + r.energy, 0);
  const hoursTotal = generationRows.reduce((s, r) => s + r.hours, 0);
  const dailyRows = useMemo(() => {
    if (!selected) return [];
    const total = new Map<string, { energy: number; hours: number }>(selected.days.map((d) => [d, { energy: 0, hours: 0 }]));
    historyQueries.forEach((q, i) => {
      const share = plants[i]?.share ?? 1;
      summarizeDays(q.data ?? []).forEach((v, day) => {
        const t = total.get(day);
        if (t) {
          t.energy += v.energy * share;
          t.hours = Math.max(t.hours, v.hours);
        }
      });
    });
    // 누적 — 1일부터 그날까지 더한 값. 발전이 없는 날은 표에서 뺀다
    let cumulative = 0;
    return selected.days
      .map((d) => ({ day: d, ...total.get(d)! }))
      .filter((r) => r.energy > 0)
      .map((r) => ({ ...r, cumulative: (cumulative += r.energy) }));
  }, [historyQueries, selected]);

  /* 이상감지 집계 — 요약 건수만 */
  const warningTotal = anomalies.filter((a) => a.severity === 'warning').length;
  const commErrorTotal = anomalies.filter((a) => a.status === 'COMM_ERROR').length;
  const powerOffTotal = anomalies.filter((a) => a.status === 'POWER_OFF').length;

  /* 미리보기에 그릴 문서 — PDF 도 이 문서 그대로 */
  const previewDoc = useMemo<ReportPreviewDoc | null>(() => {
    if (!selected) return null;
    const cap = `${capacityTotal.toLocaleString('ko-KR', { maximumFractionDigits: 2 })} kW`; // 1,000 을 넘어도 kW 그대로(대시보드와 같게, 2026-11-30 사용자)
    // 계약 유형 — 발전소 하나(계약 하나)를 볼 때만. 자가소비 / onsite 에 따라 보고서 성격이 다르다
    const kind = plants[0]?.contractKind;
    const meta: [string, string][] = [
      ['기간', selected.period],
      ['대상', `${scopeLabel} · 설비 ${cap}`],
      ...(kind ? ([['계약 유형', CONTRACT_KIND[kind].label]] as [string, string][]) : []),
      ['생성일', selected.createdAt],
    ];
    const title = `${selected.title}${titleSuffix}`;

    // 이상감지 보고서는 요약만 — 개별 이상 목록·편차 수치는 산출 근거가 없어 넣지 않는다
    if (selected.kind === 'anomaly') {
      return {
        title,
        kindLabel: '이상감지 보고서',
        meta,
        sections: [
          {
            heading: '요약',
            rows: [
              ['이상', `${anomalies.length} 건`],
              ['경고', `${warningTotal} 건`],
              ['전원 꺼짐', `${powerOffTotal} 건`],
              ['통신오류', `${commErrorTotal} 건`],
            ],
          },
        ],
        note: '이상감지 관리에 기록된 이상(등급 위험·경고, 전원 꺼짐, 통신오류)을 전체 기간으로 집계한 보고서입니다.',
      };
    }

    const sections: ReportPreviewSection[] = [
      {
        heading: '요약',
        rows: [
          ['총 발전량', `${genTotal.toLocaleString()} kWh`],
          ['총 발전시간', `${hoursTotal.toLocaleString()} h`],
          ['이상', `${anomalies.length} 건`],
        ],
      },
    ];
    if (plants.length === 1) {
      const p = plants[0]!;
      sections.push({
        heading: '실적',
        rows: [
          ['발전소', `${p.displayName} (${sourceOf(p.type).label})`],
          ['설비 용량', `${p.capacity.toLocaleString()} kW`],
          ['발전량', `${genTotal.toLocaleString()} kWh`],
          ['발전시간', `${hoursTotal} h`],
        ],
      });
    } else {
      sections.push({
        heading: '발전소별 실적',
        headers: ['발전소', '설비 용량', '발전량', '발전시간', '이상'],
        rows: [
          ...generationRows.map((r) => [
            `${r.plant.displayName} (${sourceOf(r.plant.type).label})`,
            `${r.plant.capacity.toLocaleString()} kW`,
            `${r.energy.toLocaleString()} kWh`,
            `${r.hours} h`,
            `${r.anomalies} 건`,
          ]),
          ['합계', `${capacityTotal.toLocaleString()} kW`, `${genTotal.toLocaleString()} kWh`, `${hoursTotal} h`, `${anomalies.length} 건`],
        ],
        emphasizeLast: true,
      });
    }
    sections.push({
      heading: '일별 발전량',
      headers: ['일자', '발전량', '누적 발전량', '발전시간'],
      rows: dailyRows.map((r) => [r.day, `${Math.round(r.energy).toLocaleString()} kWh`, `${Math.round(r.cumulative).toLocaleString()} kWh`, `${r.hours} h`]),
    });

    return {
      title,
      kindLabel: '발전 실적 월간 보고서',
      meta,
      sections,
      note: '통합관제에서 수집한 발전 이력을 월 단위로 집계한 보고서입니다. 월 마감 후 자동 생성됩니다.',
    };
  }, [selected, capacityTotal, scopeLabel, titleSuffix, anomalies, warningTotal, commErrorTotal, genTotal, hoursTotal, plants, generationRows, dailyRows]);

  // PDF — 줄의 PDF 는 그 문서를 고른 뒤(미리보기 값이 그 문서로 바뀐 뒤) 인쇄 창을 연다
  const [printId, setPrintId] = useState<string | null>(null);
  const onPdf = (doc: ReportDoc) => (setSelectedId(doc.id), setPrintId(doc.id));
  useEffect(() => {
    if (printId && selected?.id === printId && previewDoc) {
      printDoc(generateReportHtml(previewDoc));
      setPrintId(null);
    }
  }, [printId, selected, previewDoc]);

  const th = 'px-4 py-2.5 text-left text-xs font-medium text-slate-400';
  const td = 'px-4 py-3 text-sm';

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: '통합관제', path: '/dashboard' }, { label: '보고서' }]} />
      {/* 제목은 메뉴 이름 · 지금 보는 기업 이름 — 캡처 한 장만 봐도 어느 기업인지 알게(대시보드 카드 제목과 같은 꼴, 2026-11-25 사용자) */}
      <h1 className="text-2xl font-bold text-white">{scopeName ? `보고서 · ${scopeName}` : '보고서'}</h1>

      {/* 연도 · 월 · 종류 */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[#0d1520] ring-1 ring-white/[0.06] px-5 py-3">
        <span className="text-sm text-slate-400">연도</span>
        <button type="button" onClick={() => setYear((y) => y - 1)} className="rounded-md p-1.5 text-slate-300 hover:bg-white/[0.06] hover:text-white" aria-label="이전 연도">
          <ChevronLeft size={16} />
        </button>
        <span className="text-base font-bold text-white tabular-nums">{year}년</span>
        <button
          type="button"
          onClick={() => setYear((y) => y + 1)}
          disabled={year >= THIS_YEAR}
          className="rounded-md p-1.5 text-slate-300 hover:bg-white/[0.06] hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
          aria-label="다음 연도"
        >
          <ChevronRight size={16} />
        </button>
        <span className="ml-3 text-sm text-slate-400">월</span>
        <div className="w-28">
          <Select options={MONTH_OPTIONS} value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)} />
        </div>
        <div className="w-36">
          <Select options={KIND_OPTIONS} value={kindFilter} onChange={(e) => setKindFilter(e.target.value)} />
        </div>
        {/* 기업 — 계약 하나가 선택지 하나(자가소비 · PPA 가 모두 있으면 따로). 고를 것이 둘 이상일 때만 */}
        {companyChoices.length > 1 && (
          <div className="ml-auto flex items-center gap-3">
            <span className="text-sm text-slate-400">기업</span>
            <div className="w-52">
              <Select
                options={companyChoices.map((c) => ({ value: c.key, label: c.displayName }))}
                value={current?.key ?? ''}
                onChange={(e) => {
                  const c = companyChoices.find((x) => x.key === e.target.value);
                  if (c) router.push(contractHref(`/monitoring/reports/${c.plantId}`, c.contractKind));
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* 목록 왼쪽 · 미리보기 문서 오른쪽 — 창이 좁아도(768px~) 옆에 붙는다 */}
      <div className={LIST_PREVIEW_GRID}>
        {/* 문서 목록 */}
        <SectionCard
          title={`보고서 목록 (${docs.length})`}
          actions={
            <div className="relative w-64">
              <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="문서 검색" maxLength={LIMIT.companyName} className="pl-8" />
            </div>
          }
          noPadding
          className="min-w-0 !h-auto"
        >
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-white/[0.06]">
                <tr>
                  <th className={th}>문서</th>
                  <th className={th}>종류</th>
                  <th className={th}>생성일</th>
                </tr>
              </thead>
              <tbody>
                {docs.map((d) => (
                  <tr
                    key={d.id}
                    onClick={() => setSelectedId(d.id)}
                    className={cn('cursor-pointer border-b border-white/5 transition-colors', selected?.id === d.id ? 'bg-primary/10' : 'hover:bg-white/[0.03]')}
                  >
                    {/* 문서 이름에 기업 이름을 붙이지 않는다 — 이 화면 제목이 이미 '{기업} 보고서'라 줄마다 되풀이된다(2026-11-25 사용자). PDF 문서 제목에는 그대로 들어간다 */}
                    <td className={cn(td, 'font-medium text-white whitespace-nowrap')}>{d.title}</td>
                    {/* 종류는 글자만 — 색 박스는 상태 표시처럼 읽힌다(2026-11-25 사용자). 다른 표의 계약 유형 칸과 같은 글자색 */}
                    <td className={cn(td, 'text-slate-300 whitespace-nowrap')}>{KIND_LABEL[d.kind]}</td>
                    <td className={cn(td, 'text-slate-400 tabular-nums whitespace-nowrap')}>{d.createdAt}</td>
                    {/* PDF 칸은 없다 — 받기는 오른쪽 미리보기 위 [PDF] 하나(명세서와 같다, 2026-11-25 사용자) */}
                  </tr>
                ))}
                {docs.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-4 py-10 text-center text-sm text-slate-500">{hasReport ? '보고서가 없습니다' : '보고서 항목이 아직 정해지지 않았습니다'}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </SectionCard>

        {/* 문서 미리보기 — 실제 문서(종이) 모습 그대로. 행을 누르면 이 자리가 그 문서로 바뀐다 */}
        {selected && previewDoc && (
          <div className="min-w-0 rounded-xl bg-[#0d1520] ring-1 ring-white/[0.06] overflow-hidden md:sticky md:top-4">
            <div className="flex items-center justify-between gap-4 border-b border-white/[0.06] px-5 py-3">
              <div className="min-w-0">
                <p className="text-xs text-slate-400">미리보기</p>
                <p className="truncate text-sm font-semibold text-white">{selected.title}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button size="sm" variant="secondary" onClick={() => onPdf(selected)}>
                  <FileText size={14} className="mr-1" /> PDF
                </Button>
              </div>
            </div>
            {/* 문서는 iframe 안에서 흰 종이로 — 화면 테마와 섞이지 않는다 */}
            <iframe
              srcDoc={generateReportHtml(previewDoc)}
              title="보고서 미리보기"
              className="w-full bg-white"
              style={{ height: '72vh', minHeight: 560, border: 'none' }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
