import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, UserCheck, UserX, Pencil, ShieldCheck } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useProject } from '../contexts/ProjectContext';
import { PROJECT_ROLES, PROJECT_ROLE_META, type ProjectRoleType } from '../lib/permissions';
import { cn } from '../lib/utils';

type AdminRole = 'SYSTEM_ADMIN' | 'PROJECT_ADMIN';

interface AdminRecord {
  id: string;
  email: string;
  role: AdminRole;
  is_active: boolean;
  admin_assignments: { project_id: string; role: ProjectRoleType }[];
}

const fieldClass =
  'w-full rounded-xl border border-white/10 bg-secondary-950 px-3 py-2.5 text-sm text-white outline-none focus:ring-2 focus:ring-primary-600/50';

export default function GlobalAdminTeamManager() {
  const { user } = useAuth();
  const { projects } = useProject();
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);

  const [editing, setEditing] = useState<AdminRecord | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AdminRole>('PROJECT_ADMIN');
  const [assignments, setAssignments] = useState<Record<string, ProjectRoleType>>({});
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(false);
    void api
      .get('/admin-users', { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setAdmins(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [revision]);

  const projectNameById = new Map(projects.map((p) => [p.id, p.name]));

  function startForm(admin: AdminRecord | null) {
    setEditing(admin);
    setEmail(admin?.email || '');
    setPassword('');
    setRole(admin?.role || 'PROJECT_ADMIN');
    const nextMap: Record<string, ProjectRoleType> = {};
    for (const a of admin?.admin_assignments || []) {
      nextMap[a.project_id] = a.role || 'PROJECT_OWNER';
    }
    setAssignments(nextMap);
    setError('');
    setMessage('');
  }

  function toggleProject(projectId: string, checked: boolean) {
    setAssignments((prev) => {
      const next = { ...prev };
      if (checked) {
        next[projectId] = next[projectId] || 'VIEWER';
      } else {
        delete next[projectId];
      }
      return next;
    });
  }

  function setProjectRole(projectId: string, projectRole: ProjectRoleType) {
    setAssignments((prev) => ({ ...prev, [projectId]: projectRole }));
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const projectAssignments = Object.entries(assignments).map(([projectId, projectRole]) => ({
      projectId,
      role: projectRole,
    }));

    if (role === 'PROJECT_ADMIN' && projectAssignments.length === 0) {
      setError('Select at least one project and role.');
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');
    try {
      const payload = {
        role,
        projectAssignments: role === 'PROJECT_ADMIN' ? projectAssignments : [],
      };
      const { data } = editing
        ? await api.patch('/admin-users/' + editing.id, payload)
        : await api.post('/admin-users', { email: email.trim(), password, ...payload });
      setAdmins((items) =>
        [...items.filter(({ id }) => id !== data.id), data].sort((a, b) => a.email.localeCompare(b.email))
      );
      startForm(null);
      setMessage(editing ? 'Admin access updated.' : 'Admin account created.');
    } catch (err: any) {
      setError(err.response?.data?.message || err.response?.data?.error || 'Could not save the admin account.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(admin: AdminRecord) {
    setBusyId(admin.id);
    setError('');
    setMessage('');
    try {
      const { data } = await api.patch(`/admin-users/${admin.id}/status`, { isActive: !admin.is_active });
      setAdmins((items) => items.map((item) => (item.id === data.id ? data : item)));
      setMessage(data.is_active ? `${admin.email} reactivated.` : `${admin.email} deactivated.`);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not update account status.');
    } finally {
      setBusyId(null);
    }
  }

  async function sendReset(admin: AdminRecord) {
    setBusyId(admin.id);
    setError('');
    setMessage('');
    try {
      const { data } = await api.post(`/admin-users/${admin.id}/send-reset`);
      setMessage(data?.message || `Password reset email sent to ${admin.email}.`);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not send password reset email.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Role Reference Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {PROJECT_ROLES.map((r) => (
          <div key={r} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <span
              className={cn(
                'inline-flex items-center rounded-lg border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider',
                PROJECT_ROLE_META[r].badgeClass
              )}
            >
              {PROJECT_ROLE_META[r].label}
            </span>
            <p className="mt-2 text-xs text-secondary-400 leading-relaxed">{PROJECT_ROLE_META[r].summary}</p>
          </div>
        ))}
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {message}
        </p>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <section className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]" aria-label="Admin accounts">
          {loading && <p role="status" className="p-6 text-secondary-400">Loading admin accounts…</p>}
          {loadError && (
            <p role="alert" className="p-6 text-rose-300">
              Could not load admin accounts.{' '}
              <button type="button" onClick={() => setRevision((v) => v + 1)} className="underline font-semibold">
                Retry
              </button>
            </p>
          )}
          {!loading && !loadError && (
            <ul className="divide-y divide-white/10">
              {admins.map((admin) => {
                const isSelf = admin.id === user?.id;
                const isBusy = busyId === admin.id;
                return (
                  <li key={admin.id} className="p-5 flex flex-col gap-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="break-all font-semibold text-white">{admin.email}</p>
                          {isSelf && (
                            <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-secondary-300">
                              You
                            </span>
                          )}
                          <span
                            className={cn(
                              'rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                              admin.is_active
                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                            )}
                          >
                            {admin.is_active ? 'Active' : 'Deactivated'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-secondary-400 flex items-center gap-1.5">
                          <ShieldCheck size={14} className="text-primary-400 shrink-0" />
                          {admin.role === 'SYSTEM_ADMIN'
                            ? 'System Admin · Full access across all projects'
                            : `Project Staff · ${admin.admin_assignments.length} assigned project${admin.admin_assignments.length === 1 ? '' : 's'}`}
                        </p>
                      </div>

                      {!isSelf && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={saving || isBusy}
                            onClick={() => startForm(admin)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-semibold text-primary-300 hover:bg-white/10 disabled:opacity-50"
                          >
                            <Pencil size={13} /> Edit
                          </button>
                          <button
                            type="button"
                            disabled={saving || isBusy}
                            onClick={() => void sendReset(admin)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-semibold text-secondary-200 hover:bg-white/10 disabled:opacity-50"
                          >
                            <KeyRound size={13} /> Reset password
                          </button>
                          <button
                            type="button"
                            disabled={saving || isBusy}
                            onClick={() => void toggleStatus(admin)}
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50',
                              admin.is_active
                                ? 'bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                                : 'bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                            )}
                          >
                            {admin.is_active ? (
                              <>
                                <UserX size={13} /> Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck size={13} /> Reactivate
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>

                    {admin.role === 'PROJECT_ADMIN' && admin.admin_assignments.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {admin.admin_assignments.map((a) => {
                          const meta = PROJECT_ROLE_META[a.role] || PROJECT_ROLE_META.PROJECT_OWNER;
                          return (
                            <span
                              key={a.project_id}
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs',
                                meta.badgeClass
                              )}
                            >
                              <span className="font-semibold text-white/90">
                                {projectNameById.get(a.project_id) || 'Project'}
                              </span>
                              <span className="opacity-60">·</span>
                              <span className="font-bold">{meta.label}</span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <form onSubmit={handleSave} className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div>
            <h3 className="text-lg font-bold">{editing ? 'Edit admin access' : 'Add team member'}</h3>
            <p className="text-xs text-secondary-400 mt-0.5">
              {editing
                ? 'Update system role or per-project permissions.'
                : 'Create a new staff login and assign project roles.'}
            </p>
          </div>

          {editing ? (
            <p className="rounded-xl bg-secondary-950/70 border border-white/10 px-3 py-2.5 break-all text-sm text-secondary-200">
              {editing.email}
            </p>
          ) : (
            <>
              <label className="block space-y-1.5 text-xs font-bold uppercase tracking-wider text-secondary-400">
                Email
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@company.com"
                  className={fieldClass}
                />
              </label>
              <label className="block space-y-1.5 text-xs font-bold uppercase tracking-wider text-secondary-400">
                Initial password (12+ characters)
                <input
                  required
                  type="password"
                  minLength={12}
                  maxLength={72}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 12 characters"
                  className={fieldClass}
                />
              </label>
            </>
          )}

          <label className="block space-y-1.5 text-xs font-bold uppercase tracking-wider text-secondary-400">
            Account tier
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as AdminRole)}
              className={fieldClass}
            >
              <option value="PROJECT_ADMIN">Project Staff (Scoped to selected projects)</option>
              <option value="SYSTEM_ADMIN">System Admin (All projects & global settings)</option>
            </select>
          </label>

          {role === 'PROJECT_ADMIN' && (
            <fieldset className="space-y-2.5">
              <legend className="text-xs font-bold uppercase tracking-wider text-secondary-400 mb-2">
                Project assignments & roles
              </legend>
              {projects.length === 0 && (
                <p className="text-sm text-secondary-400">Create a project before assigning access.</p>
              )}
              <div className="max-h-64 space-y-2 overflow-auto pr-1">
                {projects.map((project) => {
                  const checked = Boolean(assignments[project.id]);
                  return (
                    <div
                      key={project.id}
                      className={cn(
                        'flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors',
                        checked
                          ? 'border-primary-500/40 bg-primary-500/5'
                          : 'border-white/10 bg-secondary-950/60'
                      )}
                    >
                      <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer flex-1 min-w-[140px]">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => toggleProject(project.id, e.target.checked)}
                          className="rounded border-white/20 bg-secondary-900 accent-primary-600"
                        />
                        <span className="truncate">{project.name}</span>
                      </label>
                      {checked && (
                        <select
                          aria-label={`Role for ${project.name}`}
                          value={assignments[project.id]}
                          onChange={(e) => setProjectRole(project.id, e.target.value as ProjectRoleType)}
                          className="rounded-lg border border-white/15 bg-secondary-900 px-2.5 py-1.5 text-xs font-semibold text-white outline-none focus:ring-2 focus:ring-primary-600/50"
                        >
                          {PROJECT_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {PROJECT_ROLE_META[r].label}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>
            </fieldset>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-primary-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-primary-700 disabled:opacity-50"
            >
              {saving ? 'Saving…' : editing ? 'Save access' : 'Create account'}
            </button>
            {editing && (
              <button
                type="button"
                disabled={saving}
                onClick={() => startForm(null)}
                className="rounded-xl bg-white/5 px-4 py-2.5 text-sm font-semibold hover:bg-white/10"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
