import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { Button } from '../components/ui/Button.jsx';
import { AlertBanner } from '../components/ui/AlertBanner.jsx';

export function LoginPage() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Sign in failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-sm py-8 sm:py-12">
      <div className="rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)]">
        <div className="border-b border-[var(--border-default)] px-5 py-4">
          <div className="flex items-center gap-2 text-[#173D30] dark:text-[#B9E889]">
            <Lock className="h-4 w-4" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em]">
              Authorized Access
            </span>
          </div>
          <h1 className="mt-2 text-lg font-bold tracking-[-0.01em]">
            Scorer & Admin Sign In
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Public match scorecards require no login. Sign in only to create or score matches.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-5">
          <AlertBanner variant="error" message={error} onDismiss={() => setError('')} />

          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-semibold text-[var(--text-primary)]"
            >
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="scorer@club.local"
              className="mt-1.5 h-10 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[#173D30] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-semibold text-[var(--text-primary)]"
            >
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="mt-1.5 h-10 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[#173D30] focus:outline-none"
            />
          </div>

          <Button type="submit" loading={submitting} className="w-full">
            Sign In
          </Button>
        </form>
      </div>
    </div>
  );
}
