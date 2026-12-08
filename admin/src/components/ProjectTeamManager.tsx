import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Trash2, UserPlus, Building2 } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useProject } from '../contexts/ProjectContext';
import { PROJECT_ROLES, PROJECT_ROLE_META, type ProjectRoleType } from '../lib/permissions';
import { cn } from '../lib/utils';

interface ProjectTeamMember {
  id: string;
  email: string;
  systemRole: string;
  projectRole: ProjectRoleType;
  isActive: boolean;
  assignedAt: string;
}

const fieldClass =
  'w-full rounded-xl border border-white/10 bg-secondary-950 px-3 py-2.5 text-sm text-white outline-none focus:ring-2 focus:ring-primary-600/50';

export default function ProjectTeamManager() {
  const { user } = useAuth();
  const { selectedProject } = useProject();
  const [members, setMembers] = useState<ProjectTeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [projectRole, setProjectRole] = useState<ProjectRoleType>('VIEWER');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!selectedProject) {
      setMembers([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    void api
      .get(`/projects/${selectedProject.id}/team`, { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setMembers(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setLoadError(err.response?.data?.message || 'Could not load project team.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [selectedProject?.id]);

  if (!selectedProject) {
    return (
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center">
        <Building2 size={32} className="mx-auto text-secondary-500" />
        <p className="mt-3 font-semibold text-white">Select a project first</p>
        <p className="mt-1 text-sm text-secondary-400">
          Use the project selector in the top bar to manage team members and roles for a specific project.
        </p>
      </div>
    );
  }

  async function handleAddMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedProject) return;
    setSubmitting(true);
    setError('');
    setMessage('');
    try {
      const payload: { email: string; projectRole: ProjectRoleType; password?: string } = {
        email: email.trim(),
        projectRole,
      };
      if (password.trim()) {
        payload.password = password;
      }
      const { data } = await api.post(`/projects/${selectedProject.id}/team`, payload);
      setMembers((prev) => [...prev, data].sort((a, b) => a.email.localeCompare(b.email)));
      setEmail('');
      setPassword('');
      setProjectRole('VIEWER');
      setMessage(`${data.email} added as ${PROJECT_ROLE_META[data.projectRole as ProjectRoleType].label}.`);
    } catch (err: any) {
      setError(err.response?.data?.message || err.response?.data?.error || 'Could not add team member.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRoleChange(memberId: string, nextRole: ProjectRoleType) {
    if (!selectedProject) return;
    setBusyId(memberId);
    setError('');
    setMessage('');
    try {
      const { data } = await api.patch(`/projects/${selectedProject.id}/team/${memberId}`, {
        projectRole: nextRole,
      });
      setMembers((prev) => prev.map((m) => (m.id === memberId ? data : m)));
      setMessage(`Updated ${data.email} to ${PROJECT_ROLE_META[nextRole].label}.`);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not update member role.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemove(member: ProjectTeamMember) {
    if (!selectedProject) return;
    setBusyId(member.id);
    setError('');
    setMessage('');
    try {
      await api.delete(`/projects/${selectedProject.id}/team/${member.id}`);
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
      setConfirmRemoveId(null);
      setMessage(`Removed ${member.email} from ${selectedProject.name}.`);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not remove team member.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSendReset(member: ProjectTeamMember) {
    if (!selectedProject) return;
    setBusyId(member.id);
    setError('');
    setMessage('');
    try {
      const { data } = await api.post(`/projects/${selectedProject.id}/team/${member.id}/send-reset`);
      setMessage(data?.message || `Password reset email sent to ${member.email}.`);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not send password reset email.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-lg font-bold">
            Team for <span className="text-primary-400">{selectedProject.name}</span>
          </h3>
          <p className="text-xs text-secondary-400 mt-0.5">
            Assign Finance, Sales, Viewer, or Project Owner access for this project.
          </p>
        </div>
      </div>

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
        <section className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]" aria-label="Project team members">
          {loading && <p role="status" className="p-6 text-secondary-400">Loading project team…</p>}
          {loadError && <p role="alert" className="p-6 text-rose-300">{loadError}</p>}
          {!loading && !loadError && members.length === 0 && (
            <p className="p-6 text-sm text-secondary-400">No project staff assigned yet.</p>
          )}
          {!loading && !loadError && members.length > 0 && (
            <ul className="divide-y divide-white/10">
              {members.map((member) => {
                const isSelf = member.id === user?.id;
                const isBusy = busyId === member.id;
                return (
                  <li key={member.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="break-all font-semibold text-white">{member.email}</p>
                        {isSelf && (
                          <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-secondary-300">
                            You
                          </span>
                        )}
                        {!member.isActive && (
                          <span className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-300">
                            Deactivated
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-secondary-400">
                        {PROJECT_ROLE_META[member.projectRole]?.summary}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Project role for ${member.email}`}
                        disabled={isSelf || isBusy}
                        value={member.projectRole}
                        onChange={(e) => void handleRoleChange(member.id, e.target.value as ProjectRoleType)}
                        className="rounded-lg border border-white/15 bg-secondary-950 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        {PROJECT_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {PROJECT_ROLE_META[r].label}
                          </option>
                        ))}
                      </select>

                      {!isSelf && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSendReset(member)}
                            title="Send password reset email"
                            className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-secondary-200 hover:bg-white/10 disabled:opacity-50"
                          >
                            <KeyRound size={13} /> Reset
                          </button>

                          {confirmRemoveId === member.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleRemove(member)}
                                className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveId(null)}
                                className="rounded-lg bg-white/5 px-2 py-1.5 text-xs text-secondary-300 hover:bg-white/10"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmRemoveId(member.id)}
                              title="Remove from project"
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                            >
                              <Trash2 size={13} /> Remove
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <form onSubmit={handleAddMember} className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="flex items-center gap-2">
            <UserPlus size={18} className="text-primary-400" />
            <h4 className="text-base font-bold">Add member to project</h4>
          </div>

          <label className="block space-y-1.5 text-xs font-bold uppercase tracking-wider text-secondary-400">
            Email address
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="finance@company.com"
              className={fieldClass}
            />
          </label>

          <label className="block space-y-1.5 text-xs font-bold uppercase tracking-wider text-secondary-400">
            Project role
            <select
              value={projectRole}
              onChange={(e) => setProjectRole(e.target.value as ProjectRoleType)}
              className={fieldClass}
            >
              {PROJECT_ROLES.map((r) => (
                <option key={r} value={r}>
                  {PROJECT_ROLE_META[r].label}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5 text-xs font-bold uppercase tracking-wider text-secondary-400">
            Initial password (for new users)
            <input
              type="password"
              minLength={12}
              maxLength={72}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Leave blank if user already has an account"
              className={fieldClass}
            />
            <span className="block text-[11px] font-normal normal-case tracking-normal text-secondary-500">
              Required (12+ characters) when creating a brand-new staff account. Leave empty to add an existing staff email.
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-primary-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-primary-700 disabled:opacity-50"
          >
            {submitting ? 'Adding…' : 'Add to project'}
          </button>
        </form>
      </div>
    </div>
  );
}
