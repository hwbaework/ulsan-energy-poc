'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { User, Eye, Pencil, Trash2, KeyRound, Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Badge } from '@/components/ui/Badge';
import { SignupReviewModal, useSignupApplicants, type Applicant } from '@/components/features/org/SignupReview';
import { Select } from '@/components/ui/Select';
import { DataTable, type Column } from '@/components/features/DataList';
import { SectionCard } from '@/components/features/SectionCard';
import { useUsers, useCreateUser, useUpdateUser, useDeleteUser, useResetPassword } from '@/hooks/platform/useUsers';
import { useAssignRoleByCode } from '@/hooks/platform/useRoles';
import { useCompanies } from '@/hooks/platform/useCompanies';
import type { CreateUserRequest } from '@/types';
import { useToastStore } from '@/stores/useToastStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { getPersona, usePersonaOverride } from '@/lib/persona';

import { LIMIT } from '@/lib/field-limits';
import { formatPhone } from '@/lib/validation';
// 계정 유형 셋 — 플랫폼 관리자 · 기업 관리자 · 기업 회원(이름은 2026-12-02 사용자, 전에는 '관리자'). 관리자는 관리자 소속 회원의 유형이다(기업 관리자가 아니다, 2026-11-25 사용자)
type AccountType = 'ADMIN' | 'COMPANY_ADMIN' | 'COMPANY_MEMBER';
const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = { ADMIN: '플랫폼 관리자', COMPANY_ADMIN: '기업 관리자', COMPANY_MEMBER: '기업 회원' };
/** 관리자 소속(플랫폼을 운영하는 곳)의 기업 번호 — 소속이 여기면 계정 유형이 플랫폼 관리자로 따라간다 */
const ADMIN_COMPANY_ID = '1';
const ADMIN_TYPE_OPTIONS = [{ value: 'ADMIN', label: '플랫폼 관리자' }];
const COMPANY_TYPE_OPTIONS = [
  { value: 'COMPANY_MEMBER', label: '기업 회원' },
  { value: 'COMPANY_ADMIN', label: '기업 관리자' },
];

interface UserRow {
  id: number;
  name: string;
  email: string;
  companyId: number | null;
  company: string;
  accountType: AccountType;
  status: 'ACTIVE' | 'PENDING' | 'SUSPENDED';
  lastLogin: string;
  phone: string;
  department: string;
}

/** 관리자가 비밀번호를 초기화하면 이 값으로 바뀐다. 회원은 로그인 후 직접 변경 */
const RESET_PASSWORD = 'a123456789';

export default function UsersPage() {
  const showToast = useToastStore((s) => s.add);
  const router = useRouter();
  // 관리자는 모든 기업의 회원, 기업 관리자는 자기 기업의 회원만 관리한다(2026-12-02 사용자). 기업 회원에게는 이 화면이 없다
  const me = useAuthStore((s) => s.user);
  const personaOverride = usePersonaOverride((s) => s.override);
  const isAdmin = (personaOverride ?? getPersona(me)) === 'admin';
  const [search, setSearch] = useState('');

  const [detailRow, setDetailRow] = useState<UserRow | null>(null);
  const [editRow, setEditRow] = useState<UserRow | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editDept, setEditDept] = useState('');
  // 계정 유형 — 회원 수정에서 기업 회원 ↔ 기업 관리자로 바꾼다(2026-12-10 사용자: 기업 관리자가 한 명이 아닐 수도 있다). 플랫폼 관리자는 모든 기업의 회원, 기업 관리자는 자기 기업의 회원.
  // 플랫폼 관리자 회원의 유형은 못 바꾸고, 기업 관리자는 자기 자신의 유형을 못 바꾼다(삭제와 같은 규칙)
  // 자기 자신의 유형은 못 바꾼다 — 칸은 보이되 잠근다(2026-12-14 사용자: 숨기지 않는다. 기업 회원이 되면 이 화면에 못 들어오니 스스로 내리는 길은 두지 않는다).
  // 퇴사 · 인수인계는 다음 사람을 기업 관리자로 올리는 것으로 한다(기업 관리자는 여럿일 수 있다)
  const hasOtherAdmin = (row: UserRow) => users.some((u) => u.id !== row.id && u.companyId === row.companyId && u.accountType === 'COMPANY_ADMIN' && u.status === 'ACTIVE');
  const canEditType = (row: UserRow) => row.accountType !== 'ADMIN' && (isAdmin || row.email !== me?.email);
  const [editType, setEditType] = useState<AccountType>('COMPANY_MEMBER');

  const [deleteRow, setDeleteRow] = useState<UserRow | null>(null);
  const [resetRow, setResetRow] = useState<UserRow | null>(null);

  // 회원 등록 폼
  const [createOpen, setCreateOpen] = useState(false);
  const [cEmail, setCEmail] = useState('');
  const [cName, setCName] = useState('');
  const [cCompanyId, setCCompanyId] = useState('');
  const [cAccountType, setCAccountType] = useState<AccountType>('COMPANY_MEMBER');
  const [cPhone, setCPhone] = useState('');
  const [cDept, setCDept] = useState('');
  const resetCreateForm = () => {
    setCEmail('');
    setCName('');
    setCCompanyId('');
    setCAccountType('COMPANY_MEMBER');
    setCPhone('');
    setCDept('');
  };

  const { data: apiData, isError } = useUsers({ keyword: search || undefined });
  const { data: companyData } = useCompanies({ size: 100 } as any);
  const companies: { id: number; name: string }[] = ((companyData as any)?.content ?? []).map((c: any) => ({ id: c.id, name: c.name }));
  const createUserMut = useCreateUser();
  const updateUserMut = useUpdateUser();
  const assignRoleByCodeMut = useAssignRoleByCode();
  const deleteUserMut = useDeleteUser();
  const resetPasswordMut = useResetPassword();

  // 가입 대기 기업 회원 — 줄에서 바로 가입 검토(승인 관리 메뉴를 없애고 옮김, 2026-11-09). 기업 가입(기업 관리자)은 기업 관리에서
  const signup = useSignupApplicants();
  const [reviewSignup, setReviewSignup] = useState<Applicant | null>(null);

  const users: UserRow[] =
    !isError && apiData?.content
      ? apiData.content.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          companyId: u.companyId ?? null,
          company: u.companyName ?? '',
          accountType: ((u as any).accountType ?? 'COMPANY_MEMBER') as AccountType,
          status: (u.status as UserRow['status']) ?? 'ACTIVE',
          lastLogin: u.lastLoginAt?.replace('T', ' ').slice(5, 16) ?? '-',
          phone: u.phone ?? '',
          department: (u as any).department ?? '',
        }))
      : [];

  // 기업 관리자인지 — 회원 목록에서 내 줄의 계정 유형. 번호가 아니라 이메일로 찾는다(로그인 계정과 회원 목록의 번호가 다른 계정이 있다)
  const loaded = !isError && !!apiData?.content;
  const isCompanyAdmin = !isAdmin && users.some((u) => u.email === me?.email && u.accountType === 'COMPANY_ADMIN');
  // 기업 회원이 주소로 들어오면 기업 정보로 돌려보낸다
  useEffect(() => {
    if (loaded && !isAdmin && !isCompanyAdmin) router.replace('/org');
  }, [loaded, isAdmin, isCompanyAdmin, router]);

  const filtered = users.filter((u) => {
    if (!isAdmin && u.companyId !== (me?.companyId ?? null)) return false;
    if (search && !u.name.includes(search) && !u.email.includes(search) && !u.company.includes(search)) return false;
    return true;
  });

  function openEdit(row: UserRow) {
    setEditRow(row);
    setEditName(row.name);
    setEditPhone(row.phone);
    setEditDept(row.department);
    setEditType(row.accountType);
  }

  const allColumns: Column<UserRow>[] = [
    // 칸 하나에 값 하나 — 회원 이름 · 아이디는 따로(2026-11-09)
    {
      key: 'name',
      header: '회원 이름',
      width: '170px',
      // 이름 앞 네모 아이콘 — 기업 관리의 기업 칸과 같은 모양(2026-11-16)
      render: (row) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/10">
            <User size={14} className="text-blue-400" />
          </div>
          <span className="truncate text-sm font-medium text-white">{row.name}</span>
        </div>
      ),
    },
    {
      key: 'email',
      header: '아이디 (이메일)',
      width: '240px',
      render: (row) => <span className="text-sm text-slate-300">{row.email}</span>,
    },
    {
      key: 'company',
      header: '소속',
      render: (row) => <span className="text-sm text-slate-300">{row.company || '-'}</span>,
    },
    {
      key: 'accountType',
      header: '계정 유형',
      width: '110px',
      render: (row) => <span className="text-sm text-slate-300">{ACCOUNT_TYPE_LABEL[row.accountType]}</span>,
    },
    {
      key: 'lastLogin',
      header: '최근 로그인',
      width: '120px',
      render: (row) => <span className="text-sm text-slate-300 tabular-nums">{row.lastLogin}</span>,
    },
    {
      key: 'status',
      header: '상태',
      width: '90px',
      render: (row) => (
        <Badge variant={row.status === 'ACTIVE' ? 'success' : row.status === 'SUSPENDED' ? 'danger' : 'warning'}>
          {row.status === 'ACTIVE' ? '활성' : row.status === 'SUSPENDED' ? '정지' : '대기'}
        </Badge>
      ),
    },
    {
      key: 'actions' as keyof UserRow,
      header: '',
      // 아이콘 4개(26px) + 사이 + 셀 여백 32px — 130px 이면 삭제 아이콘이 잘린다
      width: '170px',
      render: (row) =>
        row.status === 'PENDING' ? (
          <div className="flex items-center justify-end gap-1">
            {/* 회원 관리에서는 기업 회원의 가입만 검토한다. 기업 관리자(기업의 첫 계정)는 기업 가입이라 기업 관리에서 등록증과 함께 검토한다(2026-12-02 사용자) */}
            {row.accountType === 'COMPANY_MEMBER' && (
              <Button size="sm" onClick={() => setReviewSignup(signup.byUser(row.id) ?? null)} disabled={!signup.byUser(row.id)}>
                가입 검토
              </Button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDeleteRow(row);
              }}
              className="rounded-md p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-red-400 transition-colors"
              title="삭제"
            >
              <Trash2 size={14} />
            </button>
          </div>
        ) : (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setDetailRow(row); // 보기 팝업 — 상세 페이지로 가지 않는다(기업 관리와 같음, 2026-11-09)
            }}
            className="rounded-md p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white transition-colors"
            title="상세"
          >
            <Eye size={14} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openEdit(row);
            }}
            className="rounded-md p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-blue-400 transition-colors"
            title="수정"
          >
            <Pencil size={14} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setResetRow(row);
            }}
            className="rounded-md p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-amber-400 transition-colors"
            title="비밀번호 초기화"
          >
            <KeyRound size={14} />
          </button>
          {/* 관리자 회원은 삭제 불가 — 버튼 자체를 두지 않는다. 기업 관리자는 기업 관리자(자기 자신 포함)를 지우지 못한다 */}
          {row.accountType !== 'ADMIN' && (isAdmin || row.accountType !== 'COMPANY_ADMIN') && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDeleteRow(row);
              }}
              className="rounded-md p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-red-400 transition-colors"
              title="삭제"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
        ),
    },
  ];
  // 기업 관리자에게는 소속 칸이 없다 — 전부 자기 기업이라 줄마다 같은 값이다
  const columns = isAdmin ? allColumns : allColumns.filter((c) => c.key !== 'company');

  if (!isAdmin && !isCompanyAdmin) return null;

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: isAdmin ? '관리' : '설정' }, { label: '회원 관리' }]} />

      <h1 className="text-2xl font-bold text-white">회원 관리</h1>

      <SectionCard
        title="회원 목록"
        actions={
          /* /guide 표기 규칙: 필터 → 검색 → 등록 */
          <div className="flex items-center gap-2">
            <div className="w-64">
              <Input
                placeholder={isAdmin ? '이름, 이메일 또는 기업 검색' : '이름 또는 이메일 검색'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Button
              size="sm"
              onClick={() => {
                // 기업 관리자는 자기 기업의 회원만 등록한다 — 소속은 고르지 않고, 계정 유형(기업 회원 / 기업 관리자)은 수정처럼 고른다(2026-12-14 사용자). 처음 값은 기업 회원
                if (!isAdmin) {
                  setCCompanyId(String(me?.companyId ?? ''));
                  setCAccountType('COMPANY_MEMBER');
                }
                setCreateOpen(true);
              }}
            >
              <Plus size={14} className="mr-1" /> 회원 등록
            </Button>
          </div>
        }
      >
        <DataTable columns={columns} data={filtered} rowKey={(row) => row.id} emptyMessage="회원이 없습니다" />
      </SectionCard>

      {/* 상세 모달 */}
      {/* 회원 상세 — 보기만(기업 상세와 같은 꼴). 수정은 목록의 연필 아이콘으로만 */}
      <Modal open={!!detailRow} onClose={() => setDetailRow(null)} title="회원 상세" size="md">
        {detailRow && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="mb-1 text-sm font-medium text-accent">회원 이름</p>
                <p className="text-sm text-white font-medium">{detailRow.name}</p>
              </div>
              <div>
                <p className="mb-1 text-sm font-medium text-accent">아이디 (이메일)</p>
                <p className="text-sm text-white">{detailRow.email}</p>
              </div>
              <div>
                <p className="mb-1 text-sm font-medium text-accent">소속</p>
                <p className="text-sm text-white">{detailRow.company || '-'}</p>
              </div>
              <div>
                <p className="mb-1 text-sm font-medium text-accent">계정 유형</p>
                <p className="text-sm text-white">{ACCOUNT_TYPE_LABEL[detailRow.accountType]}</p>
              </div>
              <div>
                <p className="mb-1 text-sm font-medium text-accent">연락처</p>
                <p className="text-sm text-white tabular-nums">{detailRow.phone || '-'}</p>
              </div>
              <div>
                <p className="mb-1 text-sm font-medium text-accent">부서</p>
                <p className="text-sm text-white">{detailRow.department || '-'}</p>
              </div>
              <div>
                <p className="mb-1 text-sm font-medium text-accent">최근 로그인</p>
                <p className="text-sm text-white tabular-nums">{detailRow.lastLogin}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-white/[0.06]">
              <Button variant="secondary" size="sm" onClick={() => setDetailRow(null)}>
                닫기
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* 수정 모달 */}
      <Modal open={!!editRow} onClose={() => setEditRow(null)} title="회원 수정" size="md">
        {editRow && (
          <div className="space-y-4">
            {/* 아이디는 변경 불가 — 라벨 + 텍스트로만 노출 */}
            <div>
              <p className="mb-1 text-sm font-medium text-accent">아이디</p>
              <p className="text-sm text-white">{editRow.email}</p>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg bg-white/[0.02] ring-1 ring-white/[0.06] px-3 py-2.5">
              <div>
                <p className="mb-0.5 text-sm font-medium text-accent">비밀번호</p>
                <p className="text-sm text-slate-300">
                  초기화하면 <span className="font-semibold text-white tabular-nums">{RESET_PASSWORD}</span> 로 바뀝니다
                </p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => setResetRow(editRow)}>
                <KeyRound size={14} className="mr-1" /> 비밀번호 초기화
              </Button>
            </div>
            {/* 이름 옆에 계정 유형(2026-12-10 사용자) — 못 바꾸는 줄(플랫폼 관리자 회원 · 기업 관리자 자기 자신)도 칸은 보이고 고르지만 못 한다(2026-12-14 사용자: 숨기지 않는다) */}
            <div className="grid grid-cols-2 gap-3">
              <Input maxLength={LIMIT.personName} label="이름" value={editName} onChange={(e) => setEditName(e.target.value)} />
              <Select
                label="계정 유형"
                value={editType}
                disabled={!canEditType(editRow)}
                onChange={(e) => setEditType(e.target.value as AccountType)}
                options={editRow.accountType === 'ADMIN' ? ADMIN_TYPE_OPTIONS : COMPANY_TYPE_OPTIONS}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input maxLength={LIMIT.phone} label="연락처" value={editPhone} onChange={(e) => setEditPhone(formatPhone(e.target.value))} />
              <Input maxLength={LIMIT.department} label="부서" value={editDept} onChange={(e) => setEditDept(e.target.value)} />
            </div>
            <div className="flex justify-end items-center gap-2 pt-2 border-t border-white/[0.06]">
              <Button variant="secondary" onClick={() => setEditRow(null)}>
                취소
              </Button>
              <Button
                disabled={updateUserMut.isPending}
                onClick={async () => {
                  const typeChanged = canEditType(editRow) && editType !== editRow.accountType;
                  // 기업 관리자를 기업 회원으로 바꿀 때 — 그 기업에 다른 기업 관리자(활성)가 없으면 막는다(회원 가입을 검토할 사람이 없어진다)
                  if (typeChanged && editType === 'COMPANY_MEMBER' && !hasOtherAdmin(editRow)) {
                    showToast('error', `${editRow.company}의 기업 관리자가 한 명은 있어야 합니다`);
                    return;
                  }
                  try {
                    const profileChanged =
                      typeChanged ||
                      editName !== editRow.name ||
                      (editPhone || '') !== (editRow.phone || '') ||
                      (editDept || '') !== (editRow.department || '');

                    if (profileChanged) {
                      await updateUserMut.mutateAsync({
                        id: editRow.id,
                        data: {
                          name: editName,
                          phone: editPhone || undefined,
                          department: editDept || undefined,
                          ...(typeChanged ? { accountType: editType } : {}),
                        },
                      });
                    }

                    showToast('success', `${editName}님 정보가 수정되었습니다`);
                    setEditRow(null);
                  } catch {
                    showToast('error', '수정에 실패했습니다');
                  }
                }}
              >
                {updateUserMut.isPending ? '저장 중...' : '저장'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* 회원 등록 */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="회원 등록" size="md">
        <div className="space-y-4">
          <Input maxLength={LIMIT.email} label="아이디 (이메일)" required type="email" value={cEmail} onChange={(e) => setCEmail(e.target.value)} placeholder="user@company.co.kr" />
          <div className="rounded-lg bg-white/[0.02] ring-1 ring-white/[0.06] px-3 py-2.5">
            <p className="mb-0.5 text-sm font-medium text-accent">초기 비밀번호</p>
            <p className="text-sm text-slate-300">
              <span className="font-semibold text-white tabular-nums">{RESET_PASSWORD}</span> 로 등록됩니다. 회원은 로그인 후 직접 변경합니다.
            </p>
          </div>
          {isAdmin && (
          <Select
            label="소속"
            required
            value={cCompanyId}
            // 소속을 고르면 계정 유형이 따라간다 — 관리자 소속이면 관리자, 기업이면 기업 회원(기업 관리자로 바꿀 수 있다)
            onChange={(e) => {
              const id = e.target.value;
              setCCompanyId(id);
              if (id === ADMIN_COMPANY_ID) setCAccountType('ADMIN');
              else if (id) setCAccountType((t) => (t === 'ADMIN' ? 'COMPANY_MEMBER' : t));
            }}
            options={[{ value: '', label: '선택' }, ...companies.map((c) => ({ value: String(c.id), label: c.name }))]}
          />
          )}
          {/* 이름 옆에 계정 유형 — 회원 수정 팝업과 같은 자리(2026-12-14 사용자). 플랫폼 관리자는 소속을 먼저 고른다(소속이 계정 유형의 선택지를 정한다) */}
          <div className="grid grid-cols-2 gap-3">
            <Input maxLength={LIMIT.personName} label="이름" required value={cName} onChange={(e) => setCName(e.target.value)} />
            <Select
              label="계정 유형"
              required
              value={cAccountType}
              onChange={(e) => setCAccountType(e.target.value as AccountType)}
              options={cCompanyId === ADMIN_COMPANY_ID ? ADMIN_TYPE_OPTIONS : COMPANY_TYPE_OPTIONS}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input maxLength={LIMIT.phone} label="연락처" value={cPhone} onChange={(e) => setCPhone(formatPhone(e.target.value))} placeholder="010-0000-0000" />
            <Input maxLength={LIMIT.department} label="부서" value={cDept} onChange={(e) => setCDept(e.target.value)} />
          </div>
          <div className="flex justify-end items-center gap-2 pt-2 border-t border-white/[0.06]">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              취소
            </Button>
            <Button
              disabled={createUserMut.isPending || assignRoleByCodeMut.isPending}
              onClick={async () => {
                // 필수 — 아이디 · 이름 · 소속 · 계정 유형(2026-11-09). 연락처 · 부서만 선택
                const missing = [
                  !cEmail.trim() && '아이디 (이메일)',
                  !cName.trim() && '이름',
                  !cCompanyId && '소속',
                  !cAccountType && '계정 유형',
                ].filter(Boolean) as string[];
                if (missing.length) {
                  showToast('error', `${missing.join(', ')}을(를) 입력해 주세요`);
                  return;
                }
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cEmail.trim())) {
                  showToast('error', '아이디는 이메일 형식으로 입력해 주세요');
                  return;
                }
                try {
                  const created = await createUserMut.mutateAsync({
                    email: cEmail.trim(),
                    password: RESET_PASSWORD,
                    name: cName.trim(),
                    companyId: Number(cCompanyId),
                    phone: cPhone || undefined,
                    department: cDept || undefined,
                    accountType: cAccountType,
                  } as CreateUserRequest);
                  // 화면을 가르는 안쪽 코드 — 관리자 소속이면 SYSTEM_ADMIN, 기업이면 COMPANY(역할 목록의 역할과 다른 값)
                  await assignRoleByCodeMut.mutateAsync({ userId: created.id, roleCode: cCompanyId === ADMIN_COMPANY_ID ? 'SYSTEM_ADMIN' : 'COMPANY' });
                  showToast('success', `${cName.trim()}님이 등록되었습니다 · 초기 비밀번호 ${RESET_PASSWORD}`);
                  resetCreateForm();
                  setCreateOpen(false);
                } catch {
                  showToast('error', '회원 등록에 실패했습니다');
                }
              }}
            >
              {createUserMut.isPending || assignRoleByCodeMut.isPending ? '등록 중...' : '등록'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* 비밀번호 초기화 — 공통 확인창(2026-11-09) */}
      <ConfirmDialog
        open={!!resetRow}
        onClose={() => setResetRow(null)}
        onConfirm={async () => {
          if (!resetRow) return;
          try {
            await resetPasswordMut.mutateAsync({ id: resetRow.id, newPassword: RESET_PASSWORD });
            showToast('success', `${resetRow.name}님 비밀번호가 ${RESET_PASSWORD} 로 초기화되었습니다`);
            setResetRow(null);
          } catch {
            showToast('error', '비밀번호 초기화에 실패했습니다');
          }
        }}
        title="비밀번호 초기화"
        message={`${resetRow?.name ?? ''} (${resetRow?.email ?? ''})의 비밀번호를 ${RESET_PASSWORD} 로 초기화합니다. 회원은 로그인 후 비밀번호를 직접 바꿔야 합니다.`}
        confirmLabel="초기화"
        loading={resetPasswordMut.isPending}
      />

      {/* 가입 검토 — 대기 회원(승인 관리에서 옮김) */}
      {reviewSignup && <SignupReviewModal applicant={reviewSignup} companies={signup.companies} onClose={() => setReviewSignup(null)} />}

      {/* 회원 삭제 — 공통 확인창(2026-11-09) */}
      <ConfirmDialog
        open={!!deleteRow}
        onClose={() => setDeleteRow(null)}
        onConfirm={async () => {
          if (!deleteRow) return;
          try {
            await deleteUserMut.mutateAsync(deleteRow.id);
            showToast('success', `${deleteRow.name}님이 삭제되었습니다`);
            setDeleteRow(null);
          } catch {
            showToast('error', '삭제에 실패했습니다');
          }
        }}
        title="회원 삭제"
        message={`${deleteRow?.name ?? ''} (${deleteRow?.email ?? ''})을 삭제합니다.`}
        confirmLabel="삭제"
        variant="danger"
        loading={deleteUserMut.isPending}
      />
    </div>
  );
}
