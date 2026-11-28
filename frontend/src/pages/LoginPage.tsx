import React, { useState, useCallback } from 'react';
import { useNavigate, Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AuthShell } from '../components/layout/AuthShell';
import { AppleInput } from '../components/ui/AppleInput';
import { AppleButton } from '../components/ui/AppleButton';
import { Lock, Mail, ShieldCheck, UserCheck, GraduationCap, Briefcase } from 'lucide-react';

const demoAccounts = [
  { email: 'admin@iudwas.edu', label: 'Super Admin', detail: 'University-wide control', icon: ShieldCheck, color: 'text-[#d70015] dark:text-[#ff6961]' },
  { email: 'deptadmin.cs@iudwas.edu', label: 'Department Admin', detail: 'Computer Science', icon: Briefcase, color: 'text-apple-purple' },
  { email: 'faculty.smith@iudwas.edu', label: 'Faculty', detail: 'Approval desk', icon: UserCheck, color: 'text-apple-blue' },
  { email: 'student.alex@iudwas.edu', label: 'Student', detail: 'Request workspace', icon: GraduationCap, color: 'text-apple-teal' },
];

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, user, token } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  if (user && token) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleLogin = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      showToast('warning', 'Missing fields', 'Enter your email and password to continue.');
      return;
    }
    setLoading(true);
    try {
      await login({ email, password });
      showToast('success', 'Signed in', 'Welcome back.');
      navigate('/dashboard');
    } catch (err: any) {
      showToast('error', 'Sign-in failed', err.message || 'The email or password is incorrect.');
    } finally {
      setLoading(false);
    }
  }, [email, password, login, showToast, navigate]);

  const handleQuickDemo = async (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword('Password@123');
    setLoading(true);
    try {
      await login({ email: demoEmail, password: 'Password@123' });
      showToast('success', 'Signed in', `Signed in as ${demoEmail}`);
      navigate('/dashboard');
    } catch (err: any) {
      showToast('error', 'Sign-in failed', err.message || 'The email or password is incorrect.');
    } finally {
      setLoading(false);
    }
  };

  const showDemoAccounts = !import.meta.env.PROD || import.meta.env.VITE_ENABLE_DEMO_ACCOUNTS === 'true';

  return (
    <AuthShell
      title="Sign in"
      description="Use your university account to request, review, or issue official documents."
      footer={
        <p className="pb-2 text-center text-[12px] text-[color:var(--label-tertiary)]">
          © {new Date().getFullYear()} IUDWAS · University document service
        </p>
      }
    >
      <form onSubmit={handleLogin} className="space-y-4">
        <AppleInput
          label="University email"
          type="email"
          placeholder="name@iudwas.edu"
          icon={<Mail className="h-[18px] w-[18px]" />}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          autoFocus
        />

        <div className="space-y-2">
          <AppleInput
            label="Password"
            type="password"
            placeholder="Enter your password"
            icon={<Lock className="h-[18px] w-[18px]" />}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
          />
          <div className="flex justify-end">
            <Link
              to="/forgot-password"
              className="rounded-md text-[12px] font-medium text-apple-blue transition-colors hover:text-apple-blue-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-apple-blue/40"
            >
              Forgot password?
            </Link>
          </div>
        </div>

        <AppleButton
          type="submit"
          variant="primary"
          size="lg"
          className="mt-1 w-full"
          loading={loading}
          disabled={loading}
        >
          Sign in
        </AppleButton>
      </form>

      {showDemoAccounts && (
        <section className="mt-8" aria-labelledby="demo-accounts-heading">
          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-[color:var(--separator)]" />
            <h2 id="demo-accounts-heading" className="eyebrow text-[color:var(--label-tertiary)]">
              Demo accounts
            </h2>
            <div className="h-px flex-1 bg-[color:var(--separator)]" />
          </div>

          <div className="mt-4 overflow-hidden rounded-2xl border border-[color:var(--separator)] bg-[color:var(--panel)]">
            {demoAccounts.map((account, index) => {
              const Icon = account.icon;
              return (
                <button
                  key={account.email}
                  type="button"
                  onClick={() => handleQuickDemo(account.email)}
                  disabled={loading}
                  className={`apple-press flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[color:var(--fill)] disabled:pointer-events-none disabled:opacity-50 ${
                    index > 0 ? 'border-t border-[color:var(--separator)]' : ''
                  }`}
                >
                  <Icon className={`h-[18px] w-[18px] flex-shrink-0 ${account.color}`} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold leading-tight text-[color:var(--label-primary)]">
                      {account.label}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] leading-tight text-[color:var(--label-tertiary)]">
                      {account.detail}
                    </span>
                  </span>
                  <span className="text-[11px] font-medium text-apple-blue">Use</span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 px-1 text-[11px] leading-relaxed text-[color:var(--label-tertiary)]">
            Demo accounts share the password <span className="font-medium text-[color:var(--label-secondary)]">Password@123</span>.
          </p>
        </section>
      )}

      <p className="mt-8 text-center text-[13px] text-[color:var(--label-secondary)]">
        New student?{' '}
        <Link
          to="/register"
          className="rounded-md font-semibold text-apple-blue transition-colors hover:text-apple-blue-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-apple-blue/40"
        >
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
};
