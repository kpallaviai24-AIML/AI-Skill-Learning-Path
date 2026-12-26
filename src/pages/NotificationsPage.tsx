import React, { useState } from 'react';
import { Bell, CheckCheck, Save } from 'lucide-react';
import { api } from '../api';
import type { NotificationPreferences, PlatformNotification, PublicUser } from '../types';

interface NotificationsPageProps {
  user: PublicUser;
  notifications: PlatformNotification[];
  onMarkRead: (n: PlatformNotification) => void;
  onMarkAllRead: () => void;
  onUserPrefsUpdated: (prefs: NotificationPreferences) => void;
  onNotify: (msg: string) => void;
}

const DEFAULT_PREFS: NotificationPreferences = {
  inApp: true,
  email: false,
  assessmentReminders: true,
  deadlineAlerts: true,
  courseAnnouncements: true,
  roadmapUpdates: true,
};

export function NotificationsPage({
  user,
  notifications,
  onMarkRead,
  onMarkAllRead,
  onUserPrefsUpdated,
  onNotify,
}: NotificationsPageProps) {
  const [prefs, setPrefs] = useState<NotificationPreferences>(
    user.notificationPreferences || DEFAULT_PREFS,
  );
  const [saving, setSaving] = useState(false);

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateNotificationPrefs(prefs);
      onUserPrefsUpdated(res.notificationPreferences);
      onNotify('Notification preferences saved.');
    } catch {
      onNotify('Unable to save notification preferences.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl">Notification Centre</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Stay up to date on assessments, deadlines, evaluations, and roadmap updates.
          </p>
        </div>
        {notifications.some((n) => !n.readAt) && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" /> Mark all as read
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
          {notifications.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Bell className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm text-slate-500">No notifications yet.</p>
            </div>
          ) : (
            notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onMarkRead(n)}
                className={`w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer space-y-1 ${
                  !n.readAt ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-sm">{n.title}</span>
                  {!n.readAt && <span className="w-2 h-2 rounded-full bg-blue-600 mt-1.5 shrink-0" />}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
                <p className="text-[11px] text-slate-400">{new Date(n.createdAt).toLocaleString()}</p>
              </button>
            ))
          )}
        </div>

        <form
          onSubmit={handleSavePrefs}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 h-fit"
        >
          <h3 className="font-semibold text-sm">Preferences</h3>
          {(
            [
              ['inApp', 'In-app notifications'],
              ['email', 'Email notifications (when configured)'],
              ['assessmentReminders', 'Assessment reminders'],
              ['deadlineAlerts', 'Assignment deadline alerts'],
              ['courseAnnouncements', 'Course announcements'],
              ['roadmapUpdates', 'Learning path updates'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center justify-between gap-3 text-xs cursor-pointer">
              <span>{label}</span>
              <input
                type="checkbox"
                checked={prefs[key]}
                onChange={(e) => setPrefs({ ...prefs, [key]: e.target.checked })}
                className="w-4 h-4"
              />
            </label>
          ))}
          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </form>
      </div>
    </div>
  );
}
