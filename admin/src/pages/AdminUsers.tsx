import { Link } from 'react-router-dom';
import GlobalAdminTeamManager from '../components/GlobalAdminTeamManager';

export default function AdminUsers() {
  return (
    <div className="space-y-6">
      <div>
        <Link to="/settings" className="text-sm text-primary-300 hover:underline">
          Back to settings
        </Link>
        <h1 className="mt-2 text-3xl font-bold">Admin users & roles</h1>
        <p className="mt-2 text-secondary-400">
          Create admin accounts, assign granular per-project roles, reset passwords, or deactivate access.
        </p>
      </div>
      <GlobalAdminTeamManager />
    </div>
  );
}
