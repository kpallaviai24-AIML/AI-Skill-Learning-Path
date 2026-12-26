import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { api, setAuthToken } from '../../api';
import type { AdminAuthStatus, PublicUser } from '../../types';

interface AdminLoginPageProps {
  onAuthenticated: (user: PublicUser, opts?: { openSecurity?: boolean }) => Promise<void> | void;
  onBackToPortal: () => void;
}

type Stage = 'loading' | 'setup' | 'login' | 'mfa' | 'change_password';

export function AdminLoginPage({ onAuthenticated, onBackToPortal }: AdminLoginPageProps) {
  const [stage, setStage] = useState<Stage>('loading');
  const [status, setStatus] = useState<AdminAuthStatus | null>(null);

  // Login fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Setup fields
  const [bootstrapSecret, setBootstrapSecret] = useState('');
  const [setupName, setSetupName] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');

  // MFA challenge fields
  const [mfaChallengeToken, setMfaChallengeToken] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [pendingUser, setPendingUser] = useState<PublicUser | null>(null);

  // Forced password change fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .adminAuthStatus()
      .then((res) => {
        if (cancelled) return;
        setStatus(res);
        setStage(res.needsSetup ? 'setup' : 'login');
      })
      .catch(() => {
        if (!cancelled) setStage('login');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (setupPassword !== setupConfirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await api.adminSetup({
        bootstrapSecret: bootstrapSecret.trim(),
        displayName: setupName.trim(),
        email: setupEmail.trim(),
        password: setupPassword,
      });
      setNotice('Initial Super Administrator account created. Please sign in to continue.');
      setEmail(setupEmail.trim());
      setPassword('');
      setBootstrapSecret('');
      setSetupPassword('');
      setSetupConfirm('');
      const next = await api.adminAuthStatus().catch(() => null);
      if (next) setStatus(next);
      setStage('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete administrator setup.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      // Admin sessions use HttpOnly cookies; ensure no stale bearer token interferes
      setAuthToken(null);
      const res = await api.adminLogin({ email: email.trim(), password });
      if (res.mfaRequired && res.mfaChallengeToken) {
        setMfaChallengeToken(res.mfaChallengeToken);
        setPendingUser(res.user);
        setCurrentPassword(password);
        setStage('mfa');
        return;
      }
      if (res.mustChangePassword) {
        setPendingUser(res.user);
        setCurrentPassword(password);
        setStage('change_password');
        return;
      }
      await onAuthenticated(res.user, { openSecurity: Boolean(res.mfaSetupRequired) });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid administrator credentials.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await api.adminVerifyMfa({
        challengeToken: mfaChallengeToken,
        code: mfaCode.trim(),
      });
      if (res.mustChangePassword) {
        setPendingUser(res.user);
        setStage('change_password');
        return;
      }
      await onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleForcedPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirmNewPassword) {
      setError('New passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.adminChangePassword({ currentPassword, newPassword });
      await onAuthenticated(res.user || pendingUser!, {
        openSecurity: !(res.user || pendingUser)?.mfaEnabled,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <button
          type="button"
          onClick={onBackToPortal}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Student Sign In
        </button>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display font-bold text-lg text-white leading-tight">
                SkillPath AI Admin Access
              </h1>
              <p className="text-xs text-slate-400">
                Protected session with HttpOnly cookies and MFA
              </p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-950/60 border border-red-900 text-xs text-red-200 flex items-start gap-2"
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="p-3 rounded-lg bg-emerald-950/50 border border-emerald-900 text-xs text-emerald-200 flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              <span>{notice}</span>
            </div>
          )}

          {stage === 'loading' && (
            <p className="text-sm text-slate-400 py-6 text-center">Checking security status...</p>
          )}

          {stage === 'setup' && (
            <form onSubmit={handleSetup} className="space-y-4">
              <div className="p-3 rounded-lg bg-amber-950/40 border border-amber-900/70 text-xs text-amber-200 space-y-1">
                <p className="font-semibold">One-Time Super Admin Bootstrap</p>
                <p>
                  {status?.bootstrapSecretConfigured
                    ? 'Enter your server ADMIN_BOOTSTRAP_SECRET to create the first Super Administrator. Setup locks automatically once complete.'
                    : 'Set ADMIN_BOOTSTRAP_SECRET on the server to enable initial setup, or return to the portal and sign in as Demo Admin.'}
                </p>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Bootstrap Secret</label>
                <input
                  type="password"
                  required
                  value={bootstrapSecret}
                  onChange={(e) => setBootstrapSecret(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-950 border border-slate-700 text-white"
                  placeholder="Server environment bootstrap secret"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Full Name</label>
                <input
                  type="text"
                  required
                  value={setupName}
                  onChange={(e) => setSetupName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-950 border border-slate-700 text-white"
                  placeholder="Platform Administrator"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Administrator Email</label>
                <input
                  type="email"
                  required
                  value={setupEmail}
                  onChange={(e) => setSetupEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-950 border border-slate-700 text-white"
                  placeholder="admin@organisation.org"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">Strong Password</label>
                  <input
                    type="password"
                    required
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-950 border border-slate-700 text-white"
                    placeholder="12+ chars"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">Confirm Password</label>
                  <input
                    type="password"
                    required
                    value={setupConfirm}
                    onChange={(e) => setSetupConfirm(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-950 border border-slate-700 text-white"
                    placeholder="Re-enter"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Creating account...' : 'Complete Initial Setup'}
              </button>
              <button
                type="button"
                onClick={() => setStage('login')}
                className="w-full text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                Already configured? Sign in instead
              </button>
            </form>
          )}

          {stage === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1">
                <label htmlFor="admin-email" className="text-xs font-medium text-slate-300">
                  Administrator Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="admin@organisation.org"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="admin-pass" className="text-xs font-medium text-slate-300">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="admin-pass"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-3 pr-10 py-2.5 text-sm rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Enter administrator password"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-lg disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                {busy ? 'Verifying...' : 'Sign In Securely'}
              </button>
              <p className="text-[11px] text-slate-400 text-center leading-relaxed">
                Failed attempts are logged and accounts lock automatically after repeated invalid tries.
              </p>
            </form>
          )}

          {stage === 'mfa' && (
            <form onSubmit={handleVerifyMfa} className="space-y-4">
              <div className="flex items-start gap-2.5 text-xs text-slate-300">
                <KeyRound className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <span>
                  Enter the 6-digit code from your authenticator app or an 8-character backup recovery code for{' '}
                  <strong className="text-white">{pendingUser?.email}</strong>.
                </span>
              </div>
              <input
                type="text"
                autoComplete="one-time-code"
                required
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="123456 or backup code"
                className="w-full px-3 py-2.5 text-center tracking-widest font-mono text-base rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Verifying code...' : 'Verify & Continue'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStage('login');
                  setMfaCode('');
                  setMfaChallengeToken('');
                }}
                className="w-full text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Cancel and sign in again
              </button>
            </form>
          )}

          {stage === 'change_password' && (
            <form onSubmit={handleForcedPasswordChange} className="space-y-4">
              <div className="p-3 rounded-lg bg-amber-950/40 border border-amber-900/70 text-xs text-amber-200">
                Password rotation is required before accessing the Admin Control Centre. Use 12+ characters with upper, lower, number, and symbol.
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Current Password</label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">New Strong Password</label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Confirm New Password</label>
                <input
                  type="password"
                  required
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Updating password...' : 'Update Password & Enter'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
