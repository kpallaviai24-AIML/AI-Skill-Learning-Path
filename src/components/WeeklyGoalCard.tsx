import React, { useState } from 'react';
import { CheckCircle2, Clock, Edit3, Plus, Target } from 'lucide-react';
import { api } from '../api';
import { computeWeeklyProgress } from '../utils/navigation';
import type { LearnerProfile } from '../types';

interface WeeklyGoalCardProps {
  learner: LearnerProfile;
  onLearnerUpdated: (updated: LearnerProfile) => Promise<void> | void;
  compact?: boolean;
}

export function WeeklyGoalCard({ learner, onLearnerUpdated, compact = false }: WeeklyGoalCardProps) {
  const progress = computeWeeklyProgress(learner);
  const [editing, setEditing] = useState(false);
  const [logging, setLogging] = useState(false);

  const [targetSkills, setTargetSkills] = useState(progress.targetSkills);
  const [targetHours, setTargetHours] = useState(progress.targetHours);
  const [logHours, setLogHours] = useState('1');
  const [logNote, setLogNote] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await api.updateLearningGoals(learner.id, {
        skillsPerWeek: Math.max(1, Math.min(20, Number(targetSkills) || 2)),
        hoursPerWeek: Math.max(1, Math.min(60, Number(targetHours) || 6)),
      });
      await onLearnerUpdated(res.learner);
      setEditing(false);
      setNotice('Weekly goals updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update weekly goals.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogStudy = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const hrs = Number(logHours);
    if (!Number.isFinite(hrs) || hrs <= 0 || hrs > 24) {
      setError('Enter study time between 0.5 and 24 hours.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.addStudyLog(learner.id, {
        hours: hrs,
        note: logNote.trim() || undefined,
      });
      await onLearnerUpdated(res.learner);
      setLogNote('');
      setLogHours('1');
      setLogging(false);
      setNotice(`Logged ${hrs} hour(s) of study time.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not log study session.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
            Weekly Learning Goals
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setLogging((v) => !v);
              setEditing(false);
              setError(null);
              setNotice(null);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Log Study Time
          </button>
          <button
            type="button"
            onClick={() => {
              setTargetSkills(progress.targetSkills);
              setTargetHours(progress.targetHours);
              setEditing((v) => !v);
              setLogging(false);
              setError(null);
              setNotice(null);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 rounded-lg cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            Edit Goals
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {notice}
        </p>
      )}

      {editing && (
        <form
          onSubmit={handleSaveGoal}
          className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
        >
          <div className="space-y-1">
            <label htmlFor="goal-skills" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
              Skills per week
            </label>
            <input
              id="goal-skills"
              type="number"
              min={1}
              max={20}
              value={targetSkills}
              onChange={(e) => setTargetSkills(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="goal-hours" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
              Study hours per week
            </label>
            <input
              id="goal-hours"
              type="number"
              min={1}
              max={60}
              value={targetHours}
              onChange={(e) => setTargetHours(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 tabular-nums"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Saving...' : 'Save Goals'}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {logging && (
        <form
          onSubmit={handleLogStudy}
          className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
        >
          <div className="sm:col-span-3 space-y-1">
            <label htmlFor="log-hours" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
              Hours studied
            </label>
            <input
              id="log-hours"
              type="number"
              step="0.5"
              min="0.5"
              max="24"
              required
              value={logHours}
              onChange={(e) => setLogHours(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 tabular-nums"
            />
          </div>
          <div className="sm:col-span-6 space-y-1">
            <label htmlFor="log-note" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
              What did you study? (optional)
            </label>
            <input
              id="log-note"
              type="text"
              value={logNote}
              onChange={(e) => setLogNote(e.target.value)}
              placeholder="e.g., Practised Python functions"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
            />
          </div>
          <div className="sm:col-span-3 flex items-center gap-2">
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Saving...' : 'Add'}
            </button>
            <button
              type="button"
              onClick={() => setLogging(false)}
              className="px-2 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className={`grid grid-cols-1 ${compact ? '' : 'sm:grid-cols-2'} gap-4`}>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600 dark:text-slate-300 font-medium">
              Skills completed this week
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {progress.completedSkillsThisWeek} / {progress.targetSkills}
            </span>
          </div>
          <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full transition-all duration-300"
              style={{ width: `${progress.skillsPercent}%` }}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600 dark:text-slate-300 font-medium flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              Study hours logged this week
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {progress.loggedHoursThisWeek} / {progress.targetHours} hrs
            </span>
          </div>
          <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-700 dark:bg-blue-500 rounded-full transition-all duration-300"
              style={{ width: `${progress.hoursPercent}%` }}
            />
          </div>
        </div>
      </div>

      {progress.completedSkillsThisWeek === 0 && progress.loggedHoursThisWeek === 0 && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          No activity logged this week yet. Complete a skill on your learning path or log your study time above to track actual progress.
        </p>
      )}
    </section>
  );
}
