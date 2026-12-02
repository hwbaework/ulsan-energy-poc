export interface Role {
  id: number;
  name: string;
  code?: string;
  description?: string;
  defaultPath?: string;
}

export interface RoleMenu {
  id: number;
  roleId: number;
  menuId: number;
  menuName: string;
  canRead: boolean;
  canWrite: boolean;
  canDelete: boolean;
}

export interface AssignRoleRequest {
  userId: number;
  roleId: number;
}

