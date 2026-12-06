import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useProject } from '../contexts/ProjectContext';

type AdminRole = 'SYSTEM_ADMIN' | 'PROJECT_ADMIN';
type Admin = {
  id: string;
  email: string;
  role: AdminRole;
  admin_assignments: { project_id: string }[];
};

const fieldClass = 'w-full rounded-xl border border-white/10 bg-secondary-950 px-3 py-2.5 text-sm text-white';
const roleLabel = { SYSTEM_ADMIN: 'System admin', PROJECT_ADMIN: 'Project admin' };

export default function AdminUsers() {
  const { user } = useAuth();
  const { projects } = useProject();
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState<Admin | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AdminRole>('PROJECT_ADMIN');
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(false);
    void api.get('/admin-users', { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) setAdmins(data);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [revision]);

  function startForm(admin: Admin | null) {
    setEditing(admin);
    setEmail(admin?.email || '');
    setPassword('');
    setRole(admin?.role || 'PROJECT_ADMIN');
    setProjectIds(admin?.admin_assignments.map(({ project_id }) => project_id) || []);
    setError('');
    setMessage('');
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (role === 'PROJECT_ADMIN' && !projectIds.length) {
      setError('Select at least one project.');
      return;
    }
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const access = { role, projectIds: role === 'PROJECT_ADMIN' ? projectIds : [] };
      const { data } = editing
        ? await api.patch('/admin-users/' + editing.id, access)
        : await api.post('/admin-users', { email: email.trim(), password, ...access });
      setAdmins((items) => [...items.filter(({ id }) => id !== data.id), data]
        .sort((left, right) => left.email.localeCompare(right.email)));
      startForm(null);
      setMessage(editing ? 'Admin access updated.' : 'Admin account created.');
    } catch (error: any) {
      setError(error.response?.data?.message || error.response?.data?.error || 'Could not save the admin account.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Link to="/settings" className="text-sm text-primary-300 hover:underline">Back to settings</Link>
        <h1 className="mt-2 text-3xl font-bold">Admin users</h1>
        <p className="mt-2 text-secondary-400">Create admin accounts and manage who can access each project.</p>
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section className="overflow-hidden rounded-2xl border border-white/10 bg-white/5" aria-label="Admin accounts">
          {loading && <p role="status" className="p-6 text-secondary-400">Loading admins…</p>}
          {loadError && <p role="alert" className="p-6">Could not load admins. <button type="button" onClick={() => setRevision((value) => value + 1)} className="underline">Retry</button></p>}
          {!loading && !loadError && (
            <ul className="divide-y divide-white/10">
              {admins.map((admin) => (
                <li key={admin.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="break-all font-semibold">{admin.email}</p>
                    <p className="text-sm text-secondary-400">
                      {roleLabel[admin.role]} · {admin.role === 'SYSTEM_ADMIN' ? 'All projects' : admin.admin_assignments.length + ' assigned'}
                    </p>
                  </div>
                  {admin.id !== user?.id && <button type="button" disabled={saving} onClick={() => startForm(admin)} className="rounded-lg bg-white/5 px-3 py-2 text-sm text-primary-300 hover:bg-white/10">Edit access</button>}
                </li>
              ))}
            </ul>
          )}
        </section>
        <form onSubmit={save} className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-5">
          <h2 className="text-xl font-bold">{editing ? 'Edit admin access' : 'Add admin'}</h2>
          {editing ? <p className="break-all text-sm text-secondary-400">{editing.email}</p> : (
            <>
              <label className="block text-sm">Email<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className={fieldClass} /></label>
              <label className="block text-sm">Initial password<input required type="password" minLength={12} maxLength={72} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className={fieldClass} /></label>
            </>
          )}
          <label className="block text-sm">Role
            <select value={role} onChange={(event) => setRole(event.target.value as AdminRole)} className={fieldClass}>
              <option value="PROJECT_ADMIN">Project admin</option>
              <option value="SYSTEM_ADMIN">System admin</option>
            </select>
          </label>
          {role === 'PROJECT_ADMIN' && (
            <fieldset className="max-h-56 space-y-2 overflow-auto">
              <legend className="mb-2 text-sm font-semibold">Project access</legend>
              {projects.length === 0 && <p className="text-sm text-secondary-400">Create a project before assigning access.</p>}
              {projects.map((project) => (
                <label key={project.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={projectIds.includes(project.id)} onChange={(event) => {
                    const checked = event.target.checked;
                    setProjectIds((ids) => checked ? [...ids, project.id] : ids.filter((id) => id !== project.id));
                  }} />
                  {project.name}
                </label>
              ))}
            </fieldset>
          )}
          {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
          {message && <p role="status" className="text-sm text-emerald-300">{message}</p>}
          <div className="flex gap-3">
            <button type="submit" disabled={saving} className="rounded-xl bg-primary-600 px-4 py-2.5 text-sm font-bold hover:bg-primary-700 disabled:opacity-50">{saving ? 'Saving…' : editing ? 'Save access' : 'Create admin'}</button>
            {editing && <button type="button" disabled={saving} onClick={() => startForm(null)} className="rounded-xl bg-white/5 px-4 py-2.5 text-sm">Cancel</button>}
          </div>
        </form>
      </div>
    </div>
  );
}
