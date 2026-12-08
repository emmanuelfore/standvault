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

export const PROJECT_ROLES: ProjectRoleType[] = ['PROJECT_OWNER', 'FINANCE', 'SALES', 'VIEWER'];

export const PROJECT_ROLE_META: Record<
  ProjectRoleType,
  { label: string; summary: string; badgeClass: string }
> = {
  PROJECT_OWNER: {
    label: 'Project Owner',
    summary: 'Full access to stands, purchasers, payments, fees, migration, reports, and project team.',
    badgeClass: 'bg-primary-500/15 text-primary-300 border-primary-500/30',
  },
  FINANCE: {
    label: 'Finance',
    summary: 'Record & reverse payments, review PoPs, apply fees, run reconciliation, and export reports.',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  SALES: {
    label: 'Sales',
    summary: 'Allocate & manage purchasers, update stand statuses, send access emails, and post announcements.',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  VIEWER: {
    label: 'Viewer',
    summary: 'Read-only visibility across stands, purchasers, ledger balances, and report exports.',
    badgeClass: 'bg-secondary-500/20 text-secondary-300 border-white/15',
  },
};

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
  if (!projectRole || !(projectRole in ROLE_PERMISSIONS)) return false;
  return ROLE_PERMISSIONS[projectRole as ProjectRoleType].has(permission);
}

export function formatEffectiveRole(
  systemRole: string | undefined,
  projectRole?: ProjectRoleType | 'SYSTEM_ADMIN' | null
): string {
  if (systemRole === 'SYSTEM_ADMIN') return 'System Admin';
  if (systemRole === 'BUYER') return 'Purchaser';
  if (projectRole && projectRole in PROJECT_ROLE_META) {
    return PROJECT_ROLE_META[projectRole as ProjectRoleType].label;
  }
  return systemRole === 'PROJECT_ADMIN' ? 'Project Staff' : 'User';
}
