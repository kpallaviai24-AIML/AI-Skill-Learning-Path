import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { api } from '../../api';
import type {
  AdminSecurityOverview,
  PublicUser,
  StepUpVerificationPayload,
  UserRole,
} from '../../types';

interface AdminSecurityCentrePageProps {
  user: PublicUser;
  onNotify: (msg: string) => void;
  onLogoutAll: () => void;
}

type PendingSensitiveAction =
  | { kind: 'create_admin'; payload: { email: string; displayName: string; role: UserRole; password: string; department?: string } }
  | { kind: 'suspend'; userId: string; status: 'active' | 'suspended'; email: string }
  | { kind: 'revoke_recovery'; userId: string; email: string }
  | { kind: 'require_reset'; userId: string; email: string }
  | { kind: 'update_policy'; policy: AdminSecurityOverview['config'] };

export function AdminSecurityCentrePage({ user, onNotify, onLogoutAll }: AdminSecurityCentrePageProps) {
  const [data, setData] = useState<AdminSecurityOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'overview' | 'admins' | 'sessions' | 'events' | 'policy'>('overview');

  // MFA enrollment
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [mfaUri, setMfaUri] = useState<string | null>(null);
  const [mfaConfirmCode, setMfaConfirmCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  // Create Admin modal
  const [showCreateAdmin, setShowCreateAdmin] = useState(false);
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<UserRole>('platform_admin');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [newAdminDept, setNewAdminDept] = useState('');

  // Policy draft
  const [policyDraft, setPolicyDraft] = useState<AdminSecurityOverview['config'] | null>(null);

  // Step-up modal
  const [pendingAction, setPendingAction] = useState<PendingSensitiveAction | null>(null);
  const [stepUpPassword, setStepUpPassword] = useState('');
  const [stepUpMfaCode, setStepUpMfaCode] = useState('');
  const [stepUpBusy, setStepUpBusy] = useState(false);
  const [stepUpError, setStepUpError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.adminGetSecurityOverview();
      setData(res);
      setPolicyDraft(res.config);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load security overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStartMfa = async () => {
    setError(null);
    try {
      const res = await api.adminStartMfa();
      setMfaSecret(res.secret);
      setMfaUri(res.otpAuthUri);
      setRecoveryCodes(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start MFA setup.');
    }
  };

  const handleConfirmMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.adminConfirmMfa(mfaConfirmCode.trim());
      setRecoveryCodes(res.recoveryCodes);
      setMfaSecret(null);
      setMfaUri(null);
      setMfaConfirmCode('');
      onNotify('Multi-factor authentication enabled. Save your backup recovery codes now.');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    }
  };

  const executeSensitiveAction = async (verification: StepUpVerificationPayload) => {
    if (!pendingAction) return;
    setStepUpBusy(true);
    setStepUpError(null);
    try {
      if (pendingAction.kind === 'create_admin') {
        await api.adminCreateAdmin({ ...pendingAction.payload, verification });
        setShowCreateAdmin(false);
        setNewAdminName('');
        setNewAdminEmail('');
        setNewAdminPassword('');
        setNewAdminDept('');
        onNotify('Administrator account created (password change required on first login).');
      } else if (pendingAction.kind === 'suspend') {
        await api.adminSuspendAdmin(pendingAction.userId, {
          status: pendingAction.status,
          verification,
        });
        onNotify(`Updated ${pendingAction.email} status to ${pendingAction.status}.`);
      } else if (pendingAction.kind === 'revoke_recovery') {
        await api.adminRevokeRecovery(pendingAction.userId, verification);
        onNotify(`Revoked backup recovery codes for ${pendingAction.email}.`);
      } else if (pendingAction.kind === 'require_reset') {
        await api.adminRequireReset(pendingAction.userId, verification);
        onNotify(`Required password reset and signed out ${pendingAction.email}.`);
      } else if (pendingAction.kind === 'update_policy') {
        await api.adminUpdateSecurityPolicy(pendingAction.policy, verification);
        onNotify('Security policy updated.');
      }
      setPendingAction(null);
      setStepUpPassword('');
      setStepUpMfaCode('');
      await loadData();
    } catch (err) {
      setStepUpError(err instanceof Error ? err.message : 'Verification or action failed.');
    } finally {
      setStepUpBusy(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await api.adminRevokeSession(sessionId);
      onNotify('Session revoked.');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke session.');
    }
  };

  const copyText = (text: string) => {
    navigator.clipboard?.writeText(text).then(() => onNotify('Copied to clipboard.')).catch(() => {});
  };

  if (loading && !data) {
    return <p className="text-sm text-slate-500">Loading Security Centre...</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl text-slate-900 dark:text-slate-100">
            Admin Security Centre
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Monitor administrator accounts, MFA status, active sessions, security alerts, and authentication policies.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={async () => {
              await api.adminLogoutAll().catch(() => {});
              onLogoutAll();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out All Sessions
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Summary KPIs */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Admin Accounts</p>
            <p className="font-display font-bold text-2xl mt-1 tabular-nums">{data.admins.length}</p>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5">
              {data.admins.filter((a) => a.mfaEnabled).length} with MFA enabled
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Active Sessions</p>
            <p className="font-display font-bold text-2xl mt-1 tabular-nums">{data.activeSessions.length}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {data.activeSessions.filter((s) => s.isAdminSession).length} privileged sessions
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Failed Login Attempts</p>
            <p className="font-display font-bold text-2xl mt-1 tabular-nums">{data.failedAttempts.length}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Recent recorded events</p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Security Alerts</p>
            <p className="font-display font-bold text-2xl mt-1 tabular-nums">{data.alerts.length}</p>
            <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">
              Warnings & critical events
            </p>
          </div>
        </div>
      )}

      {/* Personal MFA Setup Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <KeyRound className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            <div>
              <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                Your Multi-Factor Authentication (TOTP)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {user.isDemo
                  ? 'Demo accounts do not enrol MFA. Create a dedicated administrator account via /admin/login to test TOTP MFA.'
                  : user.mfaEnabled
                  ? 'MFA is active on your account.'
                  : 'Protect your administrator account by enrolling an authenticator app.'}
              </p>
            </div>
          </div>
          {!user.isDemo && !mfaSecret && (
            <button
              type="button"
              onClick={handleStartMfa}
              className="px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
            >
              {user.mfaEnabled ? 'Rotate MFA Secret' : 'Set Up MFA'}
            </button>
          )}
        </div>

        {mfaSecret && (
          <form onSubmit={handleConfirmMfa} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="text-xs space-y-1">
              <p className="font-semibold">1. Add this secret key to your authenticator app (Google Authenticator, 1Password, Authy):</p>
              <div className="flex items-center gap-2">
                <code className="px-2.5 py-1.5 rounded bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono text-xs break-all">
                  {mfaSecret}
                </code>
                <button
                  type="button"
                  onClick={() => copyText(mfaSecret)}
                  className="p-1.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-900 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
              {mfaUri && (
                <p className="text-[11px] text-slate-500 break-all">URI: {mfaUri}</p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                required
                value={mfaConfirmCode}
                onChange={(e) => setMfaConfirmCode(e.target.value)}
                placeholder="Enter 6-digit code"
                className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 w-44"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
              >
                Verify & Enable MFA
              </button>
              <button
                type="button"
                onClick={() => {
                  setMfaSecret(null);
                  setMfaUri(null);
                }}
                className="px-3 py-2 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {recoveryCodes && (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                Save your one-time backup recovery codes (shown only once):
              </p>
              <button
                type="button"
                onClick={() => copyText(recoveryCodes.join('\n'))}
                className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 dark:text-amber-300 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy All
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {recoveryCodes.map((code) => (
                <code
                  key={code}
                  className="px-2 py-1 text-center font-mono text-xs bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded"
                >
                  {code}
                </code>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
        {(
          [
            { id: 'overview', label: 'Alerts & Recent Logins' },
            { id: 'admins', label: 'Administrators' },
            { id: 'sessions', label: 'Active Sessions' },
            { id: 'events', label: 'Security Events' },
            { id: 'policy', label: 'Security Policy' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              tab === t.id
                ? 'border-blue-700 text-blue-700 dark:text-blue-400 dark:border-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {data && tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="font-semibold text-sm flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Security Alerts & Failed Attempts
            </h3>
            {data.alerts.length === 0 ? (
              <p className="text-xs text-slate-500">No security alerts recorded.</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {data.alerts.map((ev) => (
                  <div
                    key={ev.id}
                    className={`p-3 rounded-lg border text-xs space-y-1 ${
                      ev.severity === 'critical'
                        ? 'bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-900'
                        : 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-semibold">
                      <span className="capitalize">{ev.eventType.replace(/_/g, ' ')}</span>
                      <span className="text-[11px] font-normal text-slate-500">
                        {new Date(ev.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300">{ev.details}</p>
                    {(ev.actorEmail || ev.ipAddress) && (
                      <p className="text-[11px] text-slate-500">
                        {ev.actorEmail || 'Unknown'} {ev.ipAddress ? `· IP ${ev.ipAddress}` : ''}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="font-semibold text-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Recent Administrator Logins
            </h3>
            {data.recentLogins.length === 0 ? (
              <p className="text-xs text-slate-500">No password-based administrator logins yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
                {data.recentLogins.map((ev) => (
                  <div key={ev.id} className="py-2.5 text-xs space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{ev.actorName || ev.actorEmail}</span>
                      <span className="text-[11px] text-slate-500">
                        {new Date(ev.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-slate-500">{ev.details}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {data && tab === 'admins' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <h3 className="font-semibold text-sm">Privileged Accounts</h3>
            <button
              type="button"
              onClick={() => setShowCreateAdmin(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Create Admin
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Account</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">MFA</th>
                  <th className="px-4 py-3">Recovery Codes</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.admins.map((adm) => (
                  <tr key={adm.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{adm.displayName}</p>
                      <p className="text-xs text-slate-500">{adm.email}</p>
                    </td>
                    <td className="px-4 py-3 capitalize text-xs font-medium">
                      {adm.role.replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                          adm.status === 'suspended'
                            ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        }`}
                      >
                        {adm.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {adm.mfaEnabled ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                          <ShieldCheck className="w-3.5 h-3.5" /> Enabled
                        </span>
                      ) : (
                        <span className="text-amber-600">Not enrolled</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums">
                      {adm.recoveryCodesRemaining}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {!adm.isDemo && adm.id !== user.id && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPendingAction({
                                kind: 'require_reset',
                                userId: adm.id,
                                email: adm.email,
                              })
                            }
                            className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Reset Pw
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingAction({
                                kind: 'revoke_recovery',
                                userId: adm.id,
                                email: adm.email,
                              })
                            }
                            className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Revoke Codes
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingAction({
                                kind: 'suspend',
                                userId: adm.id,
                                status: adm.status === 'suspended' ? 'active' : 'suspended',
                                email: adm.email,
                              })
                            }
                            className="px-2 py-1 text-xs rounded border border-red-200 dark:border-red-900 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            {adm.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                          </button>
                        </div>
                      )}
                      {adm.isDemo && (
                        <span className="text-[11px] text-slate-400">Demo account</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {data && tab === 'sessions' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-semibold text-sm">Active Sessions</h3>
          </div>
          {data.activeSessions.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No active cookie sessions recorded.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">IP Address</th>
                    <th className="px-4 py-3">Last Active</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.activeSessions.map((s) => (
                    <tr key={s.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-xs">{s.userName}</p>
                        <p className="text-[11px] text-slate-500">{s.userEmail}</p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {s.isAdminSession ? 'Admin' : 'Learner'} {s.mfaVerified ? '· MFA' : ''}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono">{s.ipAddress}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {new Date(s.lastActivityAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleRevokeSession(s.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-red-200 dark:border-red-900 text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> Revoke
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {data && tab === 'events' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-semibold text-sm">Full Security Event Stream</h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
            {data.events.map((ev) => (
              <div key={ev.id} className="px-5 py-3 flex flex-wrap items-start justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold capitalize">{ev.eventType.replace(/_/g, ' ')}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium uppercase ${
                        ev.severity === 'critical'
                          ? 'bg-red-100 text-red-700'
                          : ev.severity === 'warning'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {ev.severity}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{ev.details}</p>
                </div>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {new Date(ev.timestamp).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {policyDraft && tab === 'policy' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5 max-w-2xl">
          <h3 className="font-semibold text-sm flex items-center gap-2">
            <Shield className="w-4 h-4 text-blue-700" />
            Authentication & Session Policy
          </h3>
          <label className="flex items-center justify-between gap-4 text-sm">
            <span>Require MFA for all administrator roles</span>
            <input
              type="checkbox"
              checked={policyDraft.requireMfaForAllAdmins}
              onChange={(e) =>
                setPolicyDraft({ ...policyDraft, requireMfaForAllAdmins: e.target.checked })
              }
              className="w-4 h-4"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Idle Timeout (minutes)
              </label>
              <input
                type="number"
                min={5}
                max={240}
                value={policyDraft.adminIdleTimeoutMinutes}
                onChange={(e) =>
                  setPolicyDraft({ ...policyDraft, adminIdleTimeoutMinutes: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Session Lifetime (hours)
              </label>
              <input
                type="number"
                min={1}
                max={72}
                value={policyDraft.adminSessionTtlHours}
                onChange={(e) =>
                  setPolicyDraft({ ...policyDraft, adminSessionTtlHours: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Max Failed Attempts Before Lockout
              </label>
              <input
                type="number"
                min={3}
                max={20}
                value={policyDraft.maxFailedAttempts}
                onChange={(e) =>
                  setPolicyDraft({ ...policyDraft, maxFailedAttempts: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Lockout Duration (minutes)
              </label>
              <input
                type="number"
                min={1}
                max={1440}
                value={policyDraft.lockoutMinutes}
                onChange={(e) =>
                  setPolicyDraft({ ...policyDraft, lockoutMinutes: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPendingAction({ kind: 'update_policy', policy: policyDraft })}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            Save Policy (Requires Verification)
          </button>
        </div>
      )}

      {/* Create Admin Modal */}
      {showCreateAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPendingAction({
                kind: 'create_admin',
                payload: {
                  displayName: newAdminName.trim(),
                  email: newAdminEmail.trim(),
                  role: newAdminRole,
                  password: newAdminPassword,
                  department: newAdminDept.trim() || undefined,
                },
              });
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-md w-full space-y-4"
          >
            <h3 className="font-display font-bold text-base">Create Administrator Account</h3>
            <input
              type="text"
              required
              placeholder="Full name"
              value={newAdminName}
              onChange={(e) => setNewAdminName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <input
              type="email"
              required
              placeholder="admin@organisation.org"
              value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <select
              value={newAdminRole}
              onChange={(e) => setNewAdminRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="platform_admin">Platform Admin</option>
              <option value="assessment_manager">Assessment Manager</option>
              <option value="instructor">Instructor</option>
              <option value="org_admin">Organisation Admin</option>
              <option value="super_admin">Super Admin</option>
            </select>
            <input
              type="password"
              required
              placeholder="Temporary strong password (12+ chars)"
              value={newAdminPassword}
              onChange={(e) => setNewAdminPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <input
              type="text"
              placeholder="Department (optional)"
              value={newAdminDept}
              onChange={(e) => setNewAdminDept(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateAdmin(false)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Continue to Verify
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Step-Up Verification Modal */}
      {pendingAction && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-sm w-full space-y-4">
            <div className="flex items-center gap-2.5">
              <Lock className="w-5 h-5 text-blue-700" />
              <h3 className="font-display font-bold text-base">Confirm Your Identity</h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {user.isDemo
                ? 'Demo mode: click Confirm to perform this sensitive security action.'
                : 'Enter your current password or 6-digit MFA code to authorise this sensitive action.'}
            </p>
            {stepUpError && (
              <p className="text-xs text-red-600 bg-red-50 dark:bg-red-950/40 p-2 rounded">
                {stepUpError}
              </p>
            )}
            {!user.isDemo && (
              <div className="space-y-3">
                <input
                  type="password"
                  placeholder="Current password"
                  value={stepUpPassword}
                  onChange={(e) => setStepUpPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <input
                  type="text"
                  placeholder="Or 6-digit MFA code"
                  value={stepUpMfaCode}
                  onChange={(e) => setStepUpMfaCode(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingAction(null);
                  setStepUpError(null);
                }}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={stepUpBusy}
                onClick={() =>
                  executeSensitiveAction({
                    password: stepUpPassword || undefined,
                    mfaCode: stepUpMfaCode || undefined,
                  })
                }
                className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                {stepUpBusy ? 'Verifying...' : 'Confirm Action'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
