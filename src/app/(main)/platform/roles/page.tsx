'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Breadcrumb } from '@/components/layout';
import { SectionCard } from '@/components/features/SectionCard';
import { StatusPill } from '@/components/ui/Design';
import { cn } from '@/lib/utils';
import { TABLE, TABLE_HEAD_ROW, TABLE_TH, TABLE_ROW, TABLE_TD } from '@/components/features/DataList';
import { useRoles, useRoleMenus, useMenus } from '@/hooks/platform/useRoles';
import { useMyAccountType } from '@/hooks/org/useCompanyRole';

// 역할·권한 — 역할 목록 + 역할별 메뉴 접근(트리). 보기만 한다(2026-12-02 사용자: 역할 · 권한은 고정).
// 역할은 계정 유형과 같은 셋(플랫폼 관리자 · 기업 관리자 · 기업 회원)이고 추가 · 수정 · 삭제가 없다. 메뉴 접근도 여기서 바꾸지 않는다.

export default function PlatformRolesPage() {
  const myType = useMyAccountType();

  const rolesQ = useRoles();
  const roles = rolesQ.data ?? [];
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const activeId = selectedId ?? roles[0]?.id ?? 0;
  const active = roles.find((r) => r.id === activeId);

  const menusQ = useMenus();
  const allMenus = menusQ.data ?? [];
  const roleMenusQ = useRoleMenus(activeId);
  const roleMenus = useMemo(() => roleMenusQ.data ?? [], [roleMenusQ.data]);

  /* ── 메뉴 트리 ── */
  const childrenOf = useMemo(() => {
    const map = new Map<number | null, typeof allMenus>();
    [...allMenus]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .forEach((m) => {
        const key = m.parentId ?? null;
        map.set(key, [...(map.get(key) ?? []), m]);
      });
    return map;
  }, [allMenus]);

  // 기본은 전부 접힌 상태(대메뉴만 보임)
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  useEffect(() => {
    setCollapsed(new Set(allMenus.filter((m) => allMenus.some((c) => c.parentId === m.id)).map((m) => m.id)));
  }, [allMenus]);
  const toggleCollapse = (id: number) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const visibleRows = useMemo(() => {
    const rows: typeof allMenus = [];
    const walk = (parentId: number | null) => {
      (childrenOf.get(parentId) ?? []).forEach((m) => {
        rows.push(m);
        if (!collapsed.has(m.id)) walk(m.id);
      });
    };
    walk(null);
    return rows;
  }, [childrenOf, collapsed]);

  /* ── 그 역할이 접근하는 메뉴 — 역할에 정해진 값 그대로 ── */
  const access = useMemo(() => new Map(roleMenus.map((rm) => [rm.menuId, rm.canRead])), [roleMenus]);

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: '관리' }, { label: '역할·권한' }]} />
      <h1 className="text-2xl font-bold text-white">역할·권한</h1>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* 역할 목록 */}
        <SectionCard title="역할 목록" noPadding className="!h-auto">
          <ul>
            {roles.map((r) => {
              const mine = !!r.code && r.code === myType;
              const isActive = r.id === activeId;
              return (
                <li key={r.id} className="border-b border-white/[0.04] last:border-b-0">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedId(r.id)}
                    onKeyDown={(e) => e.key === 'Enter' && setSelectedId(r.id)}
                    className={cn('flex items-start justify-between gap-2 px-4 py-3 cursor-pointer transition-colors', isActive ? 'bg-primary/10' : 'hover:bg-white/[0.03]')}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={cn('text-sm', isActive ? 'font-semibold text-white' : 'text-slate-300')}>{r.name}</span>
                        {mine && <StatusPill tone="normal" label="내 역할" />}
                      </div>
                      {r.description && <p className="mt-0.5 text-xs text-slate-300 truncate">{r.description}</p>}
                    </div>
                  </div>
                </li>
              );
            })}
            {!roles.length && (
              <li className="px-4 py-10 text-center text-sm text-slate-500">{rolesQ.isLoading ? '불러오는 중…' : '역할이 없습니다'}</li>
            )}
          </ul>
        </SectionCard>

        {/* 선택 역할의 메뉴 접근 — 보기만 */}
        <div className="lg:col-span-2">
          <SectionCard title={active ? `${active.name} · 메뉴 접근` : '메뉴 접근'} noPadding>
            <table className={TABLE}>
              <thead>
                <tr className={TABLE_HEAD_ROW}>
                  <th className={TABLE_TH}>메뉴</th>
                  <th className={cn(TABLE_TH, 'w-24 text-center')}>접근</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((menu) => {
                  const hasChildren = (childrenOf.get(menu.id) ?? []).length > 0;
                  const depth = menu.depth ?? 0;
                  return (
                    <tr key={menu.id} className={cn(TABLE_ROW, depth === 0 && 'bg-white/[0.02]')}>
                      <td className={TABLE_TD}>
                        <div className="flex items-center gap-1.5" style={{ paddingLeft: depth * 20 }}>
                          {hasChildren ? (
                            <button
                              type="button"
                              onClick={() => toggleCollapse(menu.id)}
                              className="rounded p-0.5 text-slate-500 hover:bg-white/[0.06] hover:text-white"
                              aria-label={collapsed.has(menu.id) ? '펼치기' : '접기'}
                            >
                              {collapsed.has(menu.id) ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                            </button>
                          ) : (
                            <span className="w-[22px]" />
                          )}
                          <span className={cn('text-sm', depth === 0 ? 'font-semibold text-white' : depth === 1 ? 'text-white' : 'text-slate-300')}>{menu.name}</span>
                        </div>
                      </td>
                      <td className={cn(TABLE_TD, 'text-center')}>
                        <input
                          type="checkbox"
                          checked={access.get(menu.id) ?? false}
                          disabled
                          readOnly
                          className="h-4 w-4 accent-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed"
                          aria-label={`${menu.name} 접근`}
                        />
                      </td>
                    </tr>
                  );
                })}
                {!allMenus.length && (
                  <tr>
                    <td colSpan={2} className={cn(TABLE_TD, 'py-10 text-center text-slate-500')}>{menusQ.isLoading ? '불러오는 중…' : '메뉴가 없습니다'}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
