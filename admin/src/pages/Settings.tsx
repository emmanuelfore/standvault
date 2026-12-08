import { useState, type FormEvent } from 'react';
import {
  User,
  Shield,
  Users,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  Building2,
  ShieldCheck,
} from 'lucide-react';
import { cn } from '../lib/utils';
import api from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useProject } from '../contexts/ProjectContext';
import { formatEffectiveRole, PROJECT_ROLE_META, type ProjectRoleType } from '../lib/permissions';
import GlobalAdminTeamManager from '../components/GlobalAdminTeamManager';
import ProjectTeamManager from '../components/ProjectTeamManager';

type TabId = 'account' | 'security' | 'team';

const Settings = () => {
  const { user } = useAuth();
  const { projects, currentProjectRole, can } = useProject();
  const [activeTab, setActiveTab] = useState<TabId>('account');

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');

  const canManageTeam = user?.role === 'SYSTEM_ADMIN' || can('team:manage');

  const tabs: { id: TabId; label: string; icon: typeof User }[] = [
    { id: 'account', label: 'Account & Access', icon: User },
    { id: 'security', label: 'Security & Password', icon: Shield },
    ...(canManageTeam ? [{ id: 'team' as TabId, label: 'Team & Roles', icon: Users }] : []),
  ];

  const handlePasswordChange = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');

    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (new TextEncoder().encode(newPassword).length > 72) {
      setPwError('New password must fit within 72 UTF-8 bytes.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }

    setPwSaving(true);
    try {
      const { data } = await api.post('/auth/change-password', {
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwSuccess(data?.message || 'Password updated successfully.');
    } catch (err: any) {
      setPwError(err.response?.data?.message || err.response?.data?.error || 'Could not update password.');
    } finally {
      setPwSaving(false);
    }
  };

  const initials = (user?.email || 'U').substring(0, 2).toUpperCase();

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-bold">Settings</h1>
        <p className="text-secondary-400 mt-1">
          View your account access, update your password{canManageTeam ? ', and manage team roles' : ''}.
        </p>
      </div>

      <div className="flex flex-col lg:flex-row gap-8">
        {/* Tabs */}
        <div className="w-full lg:w-64 shrink-0 flex flex-col gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'flex items-center gap-3.5 px-5 py-4 rounded-2xl transition-all text-left',
                activeTab === tab.id
                  ? 'bg-primary-600 text-white shadow-xl shadow-primary-600/20'
                  : 'text-secondary-400 hover:bg-white/5 hover:text-white'
              )}
            >
              <tab.icon size={20} />
              <span className="font-bold text-sm">{tab.label}</span>
              {activeTab === tab.id && <ChevronRight size={18} className="ml-auto" />}
            </button>
          ))}
        </div>

        {/* Content Area */}
        <div className="flex-1 min-w-0 glass p-6 md:p-10 rounded-[2rem] border border-white/10">
          {activeTab === 'account' && (
            <div className="flex flex-col gap-8 animate-in">
              <div className="flex flex-wrap items-center gap-5">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center text-2xl font-black text-white shadow-lg shadow-primary-600/25">
                  {initials}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-xl font-bold break-all">{user?.email || 'Unknown user'}</h2>
                    <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                      <Check size={12} /> Active
                    </span>
                  </div>
                  <p className="text-secondary-400 text-sm mt-1">
                    {formatEffectiveRole(user?.role, currentProjectRole)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-secondary-500">Email Address</p>
                  <p className="mt-1.5 text-sm font-semibold text-white break-all">{user?.email}</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-secondary-500">Account Tier</p>
                  <p className="mt-1.5 text-sm font-semibold text-white flex items-center gap-2">
                    <ShieldCheck size={16} className="text-primary-400" />
                    {user?.role === 'SYSTEM_ADMIN' ? 'System Administrator' : 'Project Staff'}
                  </p>
                </div>
              </div>

              {/* Project Access Breakdown */}
              <div className="space-y-3">
                <div>
                  <h3 className="text-base font-bold">Project Access & Roles</h3>
                  <p className="text-xs text-secondary-400 mt-0.5">
                    Permissions are enforced on both the interface and the API for every project you can access.
                  </p>
                </div>

                {user?.role === 'SYSTEM_ADMIN' ? (
                  <div className="rounded-2xl border border-primary-500/25 bg-primary-500/5 p-5 flex items-start gap-3">
                    <ShieldCheck size={20} className="text-primary-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-white">Full System Access</p>
                      <p className="text-xs text-secondary-300 mt-1">
                        As a System Administrator, you have full permissions across all {projects.length} project
                        {projects.length === 1 ? '' : 's'} and can create projects, manage staff roles, and access the Owner dashboard.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {projects.length === 0 ? (
                      <p className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-secondary-400">
                        You are not currently assigned to any projects. Contact your project owner or system administrator.
                      </p>
                    ) : (
                      projects.map((proj) => {
                        const roleKey: ProjectRoleType =
                          proj.project_role && proj.project_role !== 'SYSTEM_ADMIN'
                            ? proj.project_role
                            : 'PROJECT_OWNER';
                        const meta = PROJECT_ROLE_META[roleKey];
                        return (
                          <div
                            key={proj.id}
                            className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <Building2 size={18} className="text-primary-400 shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <p className="font-semibold text-white truncate">{proj.name}</p>
                                <p className="text-xs text-secondary-400 mt-0.5">{meta.summary}</p>
                              </div>
                            </div>
                            <span
                              className={cn(
                                'inline-flex items-center rounded-lg border px-3 py-1 text-xs font-bold uppercase tracking-wider shrink-0',
                                meta.badgeClass
                              )}
                            >
                              {meta.label}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="flex flex-col gap-6 animate-in max-w-xl">
              <div>
                <h2 className="text-2xl font-bold">Change Password</h2>
                <p className="text-secondary-400 text-sm mt-1">
                  Verify your current password before setting a new one (minimum 8 characters).
                </p>
              </div>

              <form onSubmit={handlePasswordChange} className="space-y-5">
                <div className="space-y-1.5">
                  <label htmlFor="current-password" className="text-xs font-bold uppercase tracking-wider text-secondary-400">
                    Current Password
                  </label>
                  <div className="relative">
                    <input
                      id="current-password"
                      type={showCurrent ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Enter your current password"
                      className="w-full bg-secondary-950 border border-white/10 rounded-xl py-3 pl-4 pr-11 text-sm outline-none focus:ring-2 focus:ring-primary-600/50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrent((v) => !v)}
                      aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary-400 hover:text-white"
                    >
                      {showCurrent ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="new-password" className="text-xs font-bold uppercase tracking-wider text-secondary-400">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      id="new-password"
                      type={showNew ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={72}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      className="w-full bg-secondary-950 border border-white/10 rounded-xl py-3 pl-4 pr-11 text-sm outline-none focus:ring-2 focus:ring-primary-600/50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNew((v) => !v)}
                      aria-label={showNew ? 'Hide new password' : 'Show new password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary-400 hover:text-white"
                    >
                      {showNew ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="confirm-password" className="text-xs font-bold uppercase tracking-wider text-secondary-400">
                    Confirm New Password
                  </label>
                  <input
                    id="confirm-password"
                    type={showNew ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={72}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className="w-full bg-secondary-950 border border-white/10 rounded-xl py-3 px-4 text-sm outline-none focus:ring-2 focus:ring-primary-600/50"
                  />
                </div>

                {pwError && (
                  <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
                    {pwError}
                  </p>
                )}
                {pwSuccess && (
                  <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300 flex items-center gap-2">
                    <Check size={16} /> {pwSuccess}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={pwSaving}
                  className="px-6 py-3 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-bold text-sm transition-all shadow-lg shadow-primary-600/20 disabled:opacity-50"
                >
                  {pwSaving ? 'Updating password…' : 'Update Password'}
                </button>
              </form>
            </div>
          )}

          {activeTab === 'team' && canManageTeam && (
            <div className="flex flex-col gap-6 animate-in">
              <div>
                <h2 className="text-2xl font-bold">Team & Roles</h2>
                <p className="text-secondary-400 text-sm mt-1">
                  {user?.role === 'SYSTEM_ADMIN'
                    ? 'Create staff accounts, assign per-project roles, reset passwords, or deactivate access.'
                    : 'Manage staff roles and permissions for your selected project.'}
                </p>
              </div>
              {user?.role === 'SYSTEM_ADMIN' ? <GlobalAdminTeamManager /> : <ProjectTeamManager />}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Settings;
