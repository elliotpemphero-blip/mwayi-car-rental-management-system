import { Link } from 'react-router-dom';

import { useAuth } from '../features/auth/useAuth';

export function DashboardPlaceholder() {
  const { currentUser } = useAuth();
  const displayName = currentUser?.first_name || currentUser?.username || 'team member';

  return (
    <section className="dashboard-placeholder" aria-labelledby="dashboard-title">
      <p className="eyebrow">Authenticated workspace</p>
      <h2 id="dashboard-title">Welcome, {displayName}.</h2>
      <p>Your authentication session is active.</p>
      <div className="dashboard-placeholder__meta">
        <span>Role</span>
        <strong>{currentUser?.role ?? 'No role assigned'}</strong>
      </div>
      <Link className="button button--secondary" to="/">Return to public home</Link>
    </section>
  );
}
