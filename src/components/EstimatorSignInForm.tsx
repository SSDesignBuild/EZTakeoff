import { useState, type FormEvent } from 'react';
import { signInEstimator } from '../lib/consultationCloud';

export function EstimatorSignInForm({ workspace = false }: { workspace?: boolean } = {}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const credentials = new FormData(form);
    setBusy(true);
    setError('');
    try {
      await signInEstimator(String(credentials.get('email') ?? ''), String(credentials.get('password') ?? ''));
      form.reset();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign in to Estimator.');
    } finally {
      setBusy(false);
    }
  }

  return <form className="consultation-form" aria-label={workspace ? 'EZTakeoff sign-in' : 'Estimator sign-in'} onSubmit={submit}>
    <div className="consultation-form-two">
      <label>{workspace ? 'Email' : 'Estimator account email'}<input type="email" name="email" required autoComplete="username" /></label>
      <label>Password<input type="password" name="password" required autoComplete="current-password" /></label>
    </div>
    {error && <p role="alert">{error}</p>}
    <button type="submit" className={workspace ? 'primary-btn' : 'secondary-btn'} disabled={busy}>
      {busy ? 'Signing in…' : workspace ? 'Sign in' : 'Sign in to Estimator cloud'}
    </button>
  </form>;
}
