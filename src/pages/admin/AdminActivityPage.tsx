import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search, Shield } from 'lucide-react';
import { api } from '../../api';
import type { ActivityLogEntry } from '../../types';

export function AdminActivityPage() {
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [disclosure, setDisclosure] = useState('');
  const [search, setSearch] = useState('');
  const [eventType, setEventType] = useState('all');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.adminGetActivity({ search: search || undefined, eventType });
      setLogs(res.logs);
      setTotal(res.total);
      setDisclosure(res.privacyDisclosure);
    } finally {
      setLoading(false);
    }
  }, [search, eventType]);

  useEffect(() => {
    const t = window.setTimeout(load, 180);
    return () => window.clearTimeout(t);
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-xl text-slate-900 dark:text-slate-100">
            User Activity Monitoring
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Chronological feed of real learner and administrator events ({total} recorded).
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {disclosure && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 text-xs text-blue-900 dark:text-blue-200">
          <Shield className="w-4 h-4 shrink-0 mt-0.5 text-blue-700 dark:text-blue-400" />
          <span>{disclosure}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search actor, action, or details..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>
        <select
          value={eventType}
          onChange={(e) => setEventType(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="all">All Event Types</option>
          <option value="sign">Sign-in & Sign-out</option>
          <option value="profile">Profile Updates</option>
          <option value="assessment">Assessments</option>
          <option value="course">Courses</option>
          <option value="progress">Learning Progress</option>
          <option value="account">Account Status</option>
        </select>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {logs.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 p-8 text-center">
            No matching activity events found.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {logs.map((log) => (
              <div key={log.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {log.action}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {log.role}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{log.actorName}</span> · {log.details}
                  </p>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                  {new Date(log.timestamp).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
