import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, LogOut, ShieldCheck, Trash2 } from 'lucide-react';
import { api } from '../api';
import { PageHeader } from '../components/PageHeader';
import type { ActiveSessionRow, LearnerProfile, PublicUser } from '../types';

interface SettingsPageProps {
  user: PublicUser;
  learner: LearnerProfile;
  onLearnerUpdated: (updated: LearnerProfile) => Promise<void> | void;
  onSignOut: () => void;
  onGoDashboard?: () => void;
  onBack?: () => void;
}

export function SettingsPage({
  user,
  learner,
  onLearnerUpdated,
  onSignOut,
  onGoDashboard,
  onBack,
}: SettingsPageProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState(false);

  const [preferredLanguage, setPreferredLanguage] = useState(learner.preferredLanguage || 'English');
  const [hoursPerWeek, setHoursPerWeek] = useState(learner.hoursPerWeek || 6);
  const [prefBusy, setPrefBusy] = useState(false);
  const [prefSuccess, setPrefSuccess] = useState(false);
  const [prefError, setPrefError] = useState<string | null>(null);

  const [sessions, setSessions] = useState<ActiveSessionRow[]>([]);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    api
      .getMySessions()
      .then((res) => setSessions(res.sessions))
      .catch(() => {});
  }, [user.id]);

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await api.revokeMySession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } catch {
      // ignore
    }
  };

  const handleExportData = async () => {
    const data = await api.exportMyData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `skillpath-my-data-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError(null);
    setDeleting(true);
    try {
      await api.deleteMyAccount(deletePassword);
      onSignOut();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete account.');
    } finally {
      setDeleting(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(false);
    if (newPassword.length < 6) {
      setPwError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match.');
      return;
    }
    setPwBusy(true);
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwSuccess(true);
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Could not update password.');
    } finally {
      setPwBusy(false);
    }
  };

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setPrefError(null);
    setPrefSuccess(false);
    setPrefBusy(true);
    try {
      const res = await api.updateLearner(learner.id, {
        preferredLanguage,
        hoursPerWeek: Math.max(1, Math.min(40, Number(hoursPerWeek) || 6)),
      });
      await onLearnerUpdated(res.learner);
      setPrefSuccess(true);
    } catch (err) {
      setPrefError(err instanceof Error ? err.message : 'Could not save preferences.');
    } finally {
      setPrefBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <PageHeader
        sectionLabel="Account"
        title="Settings"
        subtitle="Manage your account details, study preferences, and password."
        breadcrumbs={[
          { label: 'Dashboard', onClick: onGoDashboard },
          { label: 'Settings' },
        ]}
        onBack={onBack}
      />
      {/* Account Summary */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
          Account Information
        </h3>

        <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
          <div className="py-2.5 flex items-center justify-between gap-4">
            <dt className="text-slate-500 dark:text-slate-400">Name</dt>
            <dd className="font-medium text-slate-900 dark:text-slate-100">{user.displayName}</dd>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-4">
            <dt className="text-slate-500 dark:text-slate-400">Email</dt>
            <dd className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
              <span>{user.email}</span>
              {user.emailVerified && !user.isDemo && (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Verified
                </span>
              )}
            </dd>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-4">
            <dt className="text-slate-500 dark:text-slate-400">Account type</dt>
            <dd className="font-medium text-slate-900 dark:text-slate-100 capitalize">
              {user.isDemo ? 'Demo Student' : 'Student'}
            </dd>
          </div>
        </dl>
      </section>

      {/* Study Preferences */}
      <form
        onSubmit={handleSavePrefs}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
      >
        <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
          Study Preferences
        </h2>

        {prefError && (
          <p className="text-sm text-red-700 dark:text-red-300">{prefError}</p>
        )}
        {prefSuccess && (
          <p className="text-sm text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            Preferences saved.
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="pref-lang" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Preferred Language
            </label>
            <select
              id="pref-lang"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="English">English</option>
              <option value="Hindi">Hindi</option>
              <option value="Kannada">Kannada</option>
              <option value="Tamil">Tamil</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pref-hours" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Weekly Study Hours
            </label>
            <input
              id="pref-hours"
              type="number"
              min={1}
              max={40}
              value={hoursPerWeek}
              onChange={(e) => setHoursPerWeek(Number(e.target.value))}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={prefBusy}
          className="px-4 py-2 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
        >
          {prefBusy ? 'Saving...' : 'Save Preferences'}
        </button>
      </form>

      {/* Password Update */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
          Change Password
        </h2>

        {user.isDemo ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Password changes are disabled for the sample demo account.
          </p>
        ) : (
          <form onSubmit={handleChangePassword} className="space-y-4">
            {pwError && <p className="text-sm text-red-700 dark:text-red-300">{pwError}</p>}
            {pwSuccess && (
              <p className="text-sm text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                Password updated.
              </p>
            )}
            <div className="space-y-3">
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (at least 6 characters)"
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <button
              type="submit"
              disabled={pwBusy}
              className="px-4 py-2 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              {pwBusy ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        )}
      </section>

      {/* Active Sessions */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
        <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
          Active Sessions
        </h2>
        {sessions.length === 0 ? (
          <p className="text-xs text-slate-500">
            No additional active cookie sessions found.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sessions.map((s) => (
              <div key={s.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-medium">
                    {s.ipAddress} {s.isCurrent ? '(Current)' : ''}
                  </p>
                  <p className="text-slate-500 truncate max-w-xs">{s.userAgent}</p>
                </div>
                {!s.isCurrent && (
                  <button
                    type="button"
                    onClick={() => handleRevokeSession(s.id)}
                    className="px-2.5 py-1 rounded border border-red-200 text-red-600 cursor-pointer"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Privacy & Data Export */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
            Export Personal Data
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Download a JSON copy of your profile, progress, notes, calendar, and certificates.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportData}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Download JSON
        </button>
      </section>

      {/* Account Deletion */}
      {!user.isDemo && (
        <form
          onSubmit={handleDeleteAccount}
          className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-xl p-6 space-y-3"
        >
          <h2 className="font-display font-semibold text-base text-red-700 dark:text-red-400">
            Delete Account
          </h2>
          <p className="text-xs text-slate-500">
            Permanently remove your account, learning progress, notes, and calendar events. Enter your password to confirm.
          </p>
          {deleteError && <p className="text-xs text-red-600">{deleteError}</p>}
          <div className="flex flex-wrap gap-2">
            <input
              type="password"
              required
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Confirm password"
              className="flex-1 min-w-[200px] px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <button
              type="submit"
              disabled={deleting}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-60 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {deleting ? 'Deleting...' : 'Delete Permanently'}
            </button>
          </div>
        </form>
      )}

      {/* Sign Out */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
            Sign Out
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Sign out of SkillPath AI on this device.
          </p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </section>
    </div>
  );
}
