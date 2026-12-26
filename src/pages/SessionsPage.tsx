import React, { useState } from 'react';
import { Video, Calendar, Clock, CheckCircle2, UserCheck } from 'lucide-react';
import { api } from '../api';
import type { LmsWorkspace } from '../types';

interface SessionsPageProps {
  learnerId: string;
  lmsWorkspace: LmsWorkspace | null;
  onWorkspaceUpdated: (workspace: LmsWorkspace, toastMsg?: string) => void;
}

export const SessionsPage: React.FC<SessionsPageProps> = ({
  learnerId,
  lmsWorkspace,
  onWorkspaceUpdated,
}) => {
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [scope, setScope] = useState<'career' | 'all'>('career');

  if (!lmsWorkspace) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-sm text-slate-500">
        Loading scheduled workshops &amp; live clinics…
      </div>
    );
  }

  const handleMarkAttended = async (sessionId: string) => {
    setMarkingId(sessionId);
    try {
      const res = await api.markSessionAttended(sessionId, learnerId);
      onWorkspaceUpdated(
        res.workspace,
        res.awardedXp > 0
          ? `Session attendance logged (+${res.awardedXp} XP).`
          : 'Session already recorded as attended.',
      );
    } finally {
      setMarkingId(null);
    }
  };

  const hasCareerSessions = lmsWorkspace.sessions.some((s) => s.recommendedForCareer);
  const visibleSessions =
    scope === 'career' && hasCareerSessions
      ? lmsWorkspace.sessions.filter((s) => s.recommendedForCareer)
      : lmsWorkspace.sessions;

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400">
            <Video className="w-4 h-4" />
            <span>Guided Workshops &amp; Lab Briefings</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Join Learning Sessions
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Career-aligned workshops and placement clinics. Log attendance to earn +20 XP once per session.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setScope('career')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              scope === 'career'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            For My Career
          </button>
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              scope === 'all'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            All Domains ({lmsWorkspace.sessions.length})
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {visibleSessions.map((ses) => (
          <div
            key={ses.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between space-y-4"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">
                    {ses.mode}
                  </span>
                  {ses.recommendedForCareer && (
                    <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-medium">
                      Career Match
                    </span>
                  )}
                </div>
                {ses.attended && (
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Attended
                  </span>
                )}
              </div>

              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {ses.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Instructor: {ses.instructor} · Skill: {ses.skillName}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {ses.sessionNotes}
              </p>

              <div className="pt-2 space-y-1 text-xs font-mono text-slate-600 dark:text-slate-300">
                <p className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  {new Date(ses.scheduledAt).toLocaleString()}
                </p>
                <p className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  {ses.durationMinutes} minutes
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              {ses.meetingUrl ? (
                <a
                  href={ses.meetingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="block w-full text-center py-2 px-3 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800"
                >
                  Open Configured Meeting Link
                </a>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  In-person / offline lab briefing schedule (no external video link configured).
                </p>
              )}

              <button
                type="button"
                disabled={ses.attended || markingId === ses.id}
                onClick={() => handleMarkAttended(ses.id)}
                className={`w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-lg cursor-pointer transition-colors ${
                  ses.attended
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 cursor-default'
                    : 'bg-slate-900 dark:bg-blue-700 text-white hover:bg-slate-800 dark:hover:bg-blue-600'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                {ses.attended
                  ? 'Attendance Verified'
                  : markingId === ses.id
                    ? 'Recording…'
                    : 'Mark Session Attended (+20 XP)'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
