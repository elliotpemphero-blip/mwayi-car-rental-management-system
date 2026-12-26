import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';

import { getAuthErrorMessage } from '../features/auth/errorMessage';
import { useAuth } from '../features/auth/useAuth';

type LoginLocationState = { from?: { pathname?: string }; message?: string };

function safeDestination(state: LoginLocationState | null) {
  const pathname = state?.from?.pathname;
  return pathname && pathname.startsWith('/') && !pathname.startsWith('//')
    ? pathname
    : '/dashboard';
}

export function LoginPage() {
  const { login, isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LoginLocationState | null) ?? null;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  if (!isLoading && isAuthenticated) return <Navigate to="/dashboard" replace />;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!username.trim() || !password) {
      setError('Enter both your username and password.');
      return;
    }
    setError(undefined);
    setSubmitting(true);
    try {
      await login({ username: username.trim(), password });
      navigate(safeDestination(state), { replace: true });
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError, 'We could not sign you in. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="login-title">
        <div className="auth-card__heading"><p className="eyebrow">MCRMS account</p><h1 id="login-title">Welcome back</h1><p>Sign in to continue to your rental workspace.</p></div>
        {state?.message && <div className="form-success" role="status">{state.message}</div>}
        {error && <div className="form-error" role="alert">{error}</div>}
        <form className="auth-form" onSubmit={handleSubmit}>
          <label>Username<input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} /></label>
          <label>Password<div className="password-field"><input autoComplete="current-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} /><button type="button" className="password-toggle" onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? 'Hide' : 'Show'}</button></div></label>
          <button className="button" disabled={submitting || isLoading} type="submit">{submitting ? 'Signing in…' : 'Sign in'}</button>
        </form>
        <p className="auth-card__footer">New customer? <Link to="/register">Create an account</Link></p>
      </section>
    </main>
  );
}
