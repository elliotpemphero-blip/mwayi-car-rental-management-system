import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { getAuthErrorMessage, getFieldError } from '../features/auth/errorMessage';
import { useAuth } from '../features/auth/useAuth';
import type { RegistrationInput } from '../features/auth/types';

const initialForm: RegistrationInput = {
  username: '', first_name: '', last_name: '', email: '', password: '', phone_number: '', address: '',
};

export function RegisterPage() {
  const { register, isLoading } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(initialForm);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  function updateField(field: keyof RegistrationInput, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: '' }));
  }

  function validate() {
    const next: Record<string, string> = {};
    (['username', 'first_name', 'last_name', 'email', 'password', 'phone_number'] as const).forEach((field) => {
      if (!form[field].trim()) next[field] = 'This field is required.';
    });
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) next.email = 'Enter a valid email address.';
    if (form.password && form.password.length < 8) next.password = 'Use at least 8 characters.';
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validate()) return;
    setError(undefined);
    setSubmitting(true);
    try {
      await register(form);
      navigate('/login', { replace: true, state: { message: 'Registration successful. You can now sign in.' } });
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError, 'We could not create your account. Please review the form.'));
      const nextErrors: Record<string, string> = {};
      for (const field of Object.keys(form)) {
        const message = getFieldError(requestError, field);
        if (message) nextErrors[field] = message;
      }
      setFieldErrors(nextErrors);
    } finally {
      setSubmitting(false);
    }
  }

  const field = (name: keyof RegistrationInput, label: string, type = 'text', required = true) => (
    <label>{label}{required && <span aria-hidden="true"> *</span>}<input autoComplete={name === 'password' ? 'new-password' : name} type={type} value={form[name] ?? ''} onChange={(event) => updateField(name, event.target.value)} aria-invalid={Boolean(fieldErrors[name])} />{fieldErrors[name] && <small className="field-error">{fieldErrors[name]}</small>}</label>
  );

  return (
    <main className="auth-page">
      <section className="auth-card auth-card--wide" aria-labelledby="register-title">
        <div className="auth-card__heading"><p className="eyebrow">Customer registration</p><h1 id="register-title">Create your account</h1><p>Register as a customer to use Mwayi Car Rentals.</p></div>
        {error && <div className="form-error" role="alert">{error}</div>}
        <form className="auth-form auth-form--grid" onSubmit={handleSubmit}>
          {field('username', 'Username')}{field('first_name', 'First name')}{field('last_name', 'Last name')}{field('email', 'Email', 'email')}{field('phone_number', 'Phone number')}
          <label>Password <span aria-hidden="true">*</span><div className="password-field"><input autoComplete="new-password" type={showPassword ? 'text' : 'password'} value={form.password} onChange={(event) => updateField('password', event.target.value)} aria-invalid={Boolean(fieldErrors.password)} /><button type="button" className="password-toggle" onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? 'Hide' : 'Show'}</button></div>{fieldErrors.password && <small className="field-error">{fieldErrors.password}</small>}</label>
          <label className="auth-form__full">Address <span className="optional">(optional)</span><textarea value={form.address} onChange={(event) => updateField('address', event.target.value)} rows={3} /></label>
          <button className="button auth-form__full" disabled={submitting || isLoading} type="submit">{submitting ? 'Creating account…' : 'Create customer account'}</button>
        </form>
        <p className="auth-card__footer">Already registered? <Link to="/login">Sign in</Link></p>
      </section>
    </main>
  );
}
