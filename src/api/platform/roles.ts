import { getApiClient } from '@/api/client';
import { ENDPOINTS } from '@/api/endpoints';
import type { Role, RoleMenu, AssignRoleRequest } from '@/types';

export interface MenuResponse {
  id: number;
  parentId: number | null;
  menuCode: string;
  name: string;
  path: string | null;
  icon: string | null;
  depth: number;
  sortOrder: number;
  isVisible: boolean;
}

export async function getRoles(): Promise<Role[]> {
  return getApiClient().get(ENDPOINTS.roles.list);
}

export async function assignRole(data: AssignRoleRequest): Promise<void> {
  return getApiClient().post(ENDPOINTS.roles.assign, data);
}

export async function revokeRole(userId: number, roleId: number): Promise<void> {
  const qs = new URLSearchParams({ userId: String(userId), roleId: String(roleId) }).toString();
  return getApiClient().delete(`${ENDPOINTS.roles.revoke}?${qs}`);
}

export async function assignRoleByCode(userId: number, roleCode: string): Promise<void> {
  return getApiClient().post(ENDPOINTS.roles.assignByCode, { userId, roleCode });
}

export async function getRoleMenus(roleId: number): Promise<RoleMenu[]> {
  return getApiClient().get(ENDPOINTS.roles.menus(roleId));
}

export async function getMenus(): Promise<MenuResponse[]> {
  return getApiClient().get(ENDPOINTS.menus.list);
}
