import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as roleApi from '@/api/platform/roles';
import { roleKeys, userKeys } from '@/api/queryKeys';
import type { AssignRoleRequest } from '@/types';

export const useRoles = () => {
  return useQuery({
    queryKey: roleKeys.lists(),
    queryFn: () => roleApi.getRoles(),
    staleTime: 60_000,
  });
};

export const useAssignRole = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: AssignRoleRequest) => roleApi.assignRole(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: roleKeys.all });
      queryClient.invalidateQueries({ queryKey: userKeys.lists() });
    },
  });
};

export const useAssignRoleByCode = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, roleCode }: { userId: number; roleCode: string }) =>
      roleApi.assignRoleByCode(userId, roleCode),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userKeys.lists() });
    },
  });
};

export const useRevokeRole = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, roleId }: { userId: number; roleId: number }) =>
      roleApi.revokeRole(userId, roleId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: roleKeys.all });
      queryClient.invalidateQueries({ queryKey: userKeys.lists() });
    },
  });
};

export const useRoleMenus = (roleId: number) => {
  return useQuery({
    queryKey: roleKeys.menus(roleId),
    queryFn: () => roleApi.getRoleMenus(roleId),
    enabled: !!roleId,
  });
};

export const useMenus = () => {
  return useQuery({
    queryKey: ['menus'],
    queryFn: () => roleApi.getMenus(),
    staleTime: 300_000,
  });
};
