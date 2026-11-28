import React, { useState, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { AuthShell } from '../components/layout/AuthShell';
import { AppleInput } from '../components/ui/AppleInput';
import { AppleButton } from '../components/ui/AppleButton';
import { Mail, ArrowLeft, CheckCircle, KeyRound } from 'lucide-react';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [issuedToken, setIssuedToken] = useState<string | null>(null);
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      showToast('warning', 'Email required', 'Enter the email address on your account.');
      return;
    }

    setLoading(true);
    try {
      const res: any = await api.auth.forgotPassword(email);
      setIssuedToken(res.data?.reset_token ?? null);
      setSubmitted(true);
      showToast('success', 'Recovery code issued', 'Use the code below to set a new password.');
    } catch (err: any) {
      showToast('error', 'Request failed', err.message);
    } finally {
      setLoading(false);
    }
  }, [email, showToast]);

  return (
    <AuthShell
      title={submitted ? 'Check your recovery code' : 'Reset your password'}
      description={
        submitted
          ? 'A recovery code has been generated for your account. It expires in 15 minutes.'
          : 'Enter your university email and we will issue a single-use recovery code.'
      }
      footer={
        <div className="flex flex-col items-center gap-3 pb-2">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 rounded-md text-[12px] font-medium text-apple-blue transition-colors hover:text-apple-blue-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-apple-blue/40"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to sign in
          </Link>
        </div>
      }
    >
      {submitted ? (
        <div className="space-y-5 animate-apple-fade-in">
          <div className="flex items-center gap-3 rounded-2xl border border-apple-green/20 bg-apple-green/10 px-4 py-3">
            <CheckCircle className="h-5 w-5 flex-shrink-0 text-[#248A3D] dark:text-[#5BE07C]" />
            <p className="text-[12px] leading-relaxed text-[color:var(--label-secondary)]">
              If an account exists for{' '}
              <span className="font-semibold text-[color:var(--label-primary)]">{email}</span>, a
              recovery code has been created.
            </p>
          </div>

          {issuedToken ? (
            <>
              <div className="rounded-2xl border border-[color:var(--separator)] bg-[color:var(--panel)] p-4">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-apple-blue">
                  <KeyRound className="h-4 w-4" />
                  Recovery code · valid 15 minutes
                </p>
                <p className="mt-2 select-all break-all rounded-lg bg-[color:var(--fill)] px-3 py-2 font-mono text-[12px] text-[color:var(--label-primary)]">
                  {issuedToken}
                </p>
                <p className="mt-2.5 text-[11px] leading-relaxed text-[color:var(--label-tertiary)]">
                  Email delivery is not configured in this build, so the code is shown here. In
                  production it is sent to the account inbox instead.
                </p>
              </div>

              <AppleButton
                variant="primary"
                size="lg"
                className="w-full"
                onClick={() =>
                  navigate('/reset-password', {
                    state: { email, reset_token: issuedToken },
                  })
                }
              >
                Continue to new password
              </AppleButton>
            </>
          ) : (
            <AppleButton
              variant="secondary"
              size="lg"
              className="w-full"
              onClick={() => {
                setSubmitted(false);
                setEmail('');
              }}
            >
              Try a different email
            </AppleButton>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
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

          <AppleButton
            type="submit"
            variant="primary"
            size="lg"
            className="w-full"
            loading={loading}
            disabled={loading}
          >
            Send recovery code
          </AppleButton>
        </form>
      )}
    </AuthShell>
  );
};

interface ResetLocationState {
  email?: string;
  reset_token?: string;
}

export const ResetPasswordPage: React.FC = () => {
  const location = useLocation();
  const state = (location.state as ResetLocationState | null) ?? null;
  const [email, setEmail] = useState(state?.email ?? '');
  const [resetToken, setResetToken] = useState(state?.reset_token ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [mismatch, setMismatch] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { showToast } = useToast();

  const handleReset = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setMismatch('Passwords do not match');
      showToast('error', 'Passwords do not match', 'Re-enter both fields so they match.');
      return;
    }
    setMismatch(null);
    if (newPassword.length < 6) {
      showToast('warning', 'Password too short', 'Use at least 6 characters.');
      return;
    }
    if (!resetToken.trim()) {
      showToast('warning', 'Recovery code required', 'Paste the code issued when you requested the reset.');
      return;
    }
    if (!email.trim()) {
      showToast('warning', 'Email required', 'Enter the email for the account you are recovering.');
      return;
    }

    setLoading(true);
    try {
      await api.auth.resetPassword(email.trim(), newPassword, resetToken.trim());
      showToast('success', 'Password updated', 'Sign in with your new password.');
      window.location.href = '/login';
    } catch (err: any) {
      showToast('error', 'Reset failed', err.message);
    } finally {
      setLoading(false);
    }
  }, [email, resetToken, newPassword, confirmPassword, showToast]);

  return (
    <AuthShell
      title="Set a new password"
      description="Your recovery code proves ownership of the account. Choose a password you have not used before."
      footer={
        <div className="flex flex-col items-center gap-3 pb-2">
          <p className="text-center text-[11px] text-[color:var(--label-tertiary)]">
            No code yet? Request one first — it is required to verify your identity.
          </p>
          <Link
            to="/forgot-password"
            className="inline-flex items-center gap-1.5 rounded-md text-[12px] font-medium text-apple-blue transition-colors hover:text-apple-blue-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-apple-blue/40"
          >
            <Mail className="h-3.5 w-3.5" />
            Request a recovery code
          </Link>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 rounded-md text-[12px] font-medium text-[color:var(--label-secondary)] transition-colors hover:text-[color:var(--label-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-apple-blue/40"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to sign in
          </Link>
        </div>
      }
    >
      <form onSubmit={handleReset} className="space-y-4">
        <AppleInput
          label="University email"
          type="email"
          placeholder="name@iudwas.edu"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
        />

        <AppleInput
          label="Recovery code"
          type="text"
          placeholder="Paste the code from the reset request"
          icon={<KeyRound className="h-[18px] w-[18px]" />}
          value={resetToken}
          onChange={(e) => setResetToken(e.target.value)}
          required
          autoComplete="off"
          autoFocus={!resetToken}
        />

        <AppleInput
          label="New password"
          type="password"
          placeholder="At least 6 characters"
          value={newPassword}
          onChange={(e) => { setNewPassword(e.target.value); setMismatch(null); }}
          error={mismatch ?? undefined}
          required
          autoComplete="new-password"
        />

        <AppleInput
          label="Confirm new password"
          type="password"
          placeholder="Repeat the new password"
          value={confirmPassword}
          onChange={(e) => { setConfirmPassword(e.target.value); setMismatch(null); }}
          error={mismatch ?? undefined}
          required
          autoComplete="new-password"
        />

        <AppleButton
          type="submit"
          variant="primary"
          size="lg"
          className="mt-2 w-full"
          loading={loading}
          disabled={loading}
        >
          Update password
        </AppleButton>
      </form>
    </AuthShell>
  );
};
