import { Link } from 'react-router-dom';

export function AccessDeniedPage() {
  return (
    <section className="auth-card auth-card--compact">
      <p className="eyebrow">Access denied</p>
      <h1>You do not have permission to view this page.</h1>
      <p className="form-help">Your account role does not grant access to the requested area.</p>
      <Link className="button" to="/">Return to home</Link>
    </section>
  );
}
