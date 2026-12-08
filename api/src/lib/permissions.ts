export type ProjectRoleType = 'PROJECT_OWNER' | 'FINANCE' | 'SALES' | 'VIEWER';

export type ProjectPermission =
  | 'dashboard:view'
  | 'reports:export'
  | 'stands:view'
  | 'stands:create'
  | 'stands:status'
  | 'buyers:view'
  | 'buyers:manage'
  | 'buyers:delete'
  | 'buyers:reset_password'
  | 'payments:view'
  | 'payments:record'
  | 'pop:review'
  | 'fees:manage'
  | 'reconciliation:manage'
  | 'announcements:manage'
  | 'migration:manage'
  | 'team:manage';

const ALL_PERMISSIONS: ReadonlySet<ProjectPermission> = new Set([
  'dashboard:view',
  'reports:export',
  'stands:view',
  'stands:create',
  'stands:status',
  'buyers:view',
  'buyers:manage',
  'buyers:delete',
  'buyers:reset_password',
  'payments:view',
  'payments:record',
  'pop:review',
  'fees:manage',
  'reconciliation:manage',
  'announcements:manage',
  'migration:manage',
  'team:manage',
]);

export const ROLE_PERMISSIONS: Record<ProjectRoleType, ReadonlySet<ProjectPermission>> = {
  PROJECT_OWNER: ALL_PERMISSIONS,
  FINANCE: new Set<ProjectPermission>([
    'dashboard:view',
    'reports:export',
    'stands:view',
    'buyers:view',
    'payments:view',
    'payments:record',
    'pop:review',
    'fees:manage',
    'reconciliation:manage',
  ]),
  SALES: new Set<ProjectPermission>([
    'dashboard:view',
    'stands:view',
    'stands:status',
    'buyers:view',
    'buyers:manage',
    'payments:view',
    'announcements:manage',
  ]),
  VIEWER: new Set<ProjectPermission>([
    'dashboard:view',
    'reports:export',
    'stands:view',
    'buyers:view',
    'payments:view',
  ]),
};

export function hasProjectPermission(
  systemRole: string | undefined,
  projectRole: ProjectRoleType | 'SYSTEM_ADMIN' | null | undefined,
  permission: ProjectPermission
): boolean {
  if (systemRole === 'SYSTEM_ADMIN' || projectRole === 'SYSTEM_ADMIN') return true;
  if (systemRole !== 'PROJECT_ADMIN') return false;
  const resolvedRole: ProjectRoleType =
    projectRole && projectRole in ROLE_PERMISSIONS ? (projectRole as ProjectRoleType) : 'PROJECT_OWNER';
  return ROLE_PERMISSIONS[resolvedRole].has(permission);
}
