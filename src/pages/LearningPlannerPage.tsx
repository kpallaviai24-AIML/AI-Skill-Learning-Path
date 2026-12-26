import React, { useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw } from 'lucide-react';
import { api } from '../api';
import type { StudyPlan } from '../types';

interface LearningPlannerPageProps {
  onNotify: (msg: string) => void;
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function LearningPlannerPage({ onNotify }: LearningPlannerPageProps) {
  const [plan, setPlan] = useState<StudyPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [weeklyHours, setWeeklyHours] = useState(6);
  const [preferredDays, setPreferredDays] = useState<string[]>(['Monday', 'Wednesday', 'Friday']);
  const [preferredTime, setPreferredTime] = useState('Evening (19:00)');

  useEffect(() => {
    api
      .getMyPlanner()
      .then((res) => {
        setPlan(res.plan);
        setWeeklyHours(res.plan.weeklyHours);
        setPreferredDays(res.plan.preferredDays);
        setPreferredTime(res.plan.preferredTime);
      })
      .finally(() => setLoading(false));
  }, []);

  const toggleDay = (day: string) => {
    setPreferredDays((prev) =>
      prev.includes(day) ? (prev.length > 1 ? prev.filter((d) => d !== day) : prev) : [...prev, day],
    );
  };

  const handleRegenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.saveMyPlanner({
        weeklyHours,
        preferredDays,
        preferredTime,
        regenerate: true,
      });
      setPlan(res.plan);
      onNotify('Weekly learning plan updated from your roadmap.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update planner.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSlot = async (slotId: string) => {
    try {
      const res = await api.togglePlannerSlot(slotId);
      setPlan(res.plan);
    } catch {
      onNotify('Unable to toggle study slot.');
    }
  };

  const completedSlots = plan?.schedule.filter((s) => s.completed).length || 0;
  const totalSlots = plan?.schedule.length || 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display font-bold text-xl">Personal Learning Planner</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Generate an adaptive weekly study schedule aligned with your remaining career roadmap skills.
        </p>
      </div>

      <form
        onSubmit={handleRegenerate}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Weekly Study Hours ({weeklyHours} hrs/week)
            </label>
            <input
              type="range"
              min={2}
              max={30}
              value={weeklyHours}
              onChange={(e) => setWeeklyHours(Number(e.target.value))}
              className="w-full"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Preferred Time
            </label>
            <input
              type="text"
              value={preferredTime}
              onChange={(e) => setPreferredTime(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">
            Study Days
          </span>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((day) => {
              const active = preferredDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(day)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                    active
                      ? 'bg-blue-700 border-blue-700 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {day.slice(0, 3)}
                </button>
              );
            })}
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          {saving ? 'Generating...' : 'Update Adaptive Schedule'}
        </button>
      </form>

      {loading ? (
        <p className="text-sm text-slate-500">Loading study plan...</p>
      ) : plan ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>{plan.adaptedReason}</span>
            <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
              {completedSlots}/{totalSlots} completed this week
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {plan.schedule.map((slot) => (
              <button
                key={slot.id}
                type="button"
                onClick={() => handleToggleSlot(slot.id)}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                  slot.completed
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-blue-400'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-blue-700 dark:text-blue-400">
                    {slot.day}
                  </span>
                  <CheckCircle2
                    className={`w-4 h-4 ${slot.completed ? 'text-emerald-600' : 'text-slate-300'}`}
                  />
                </div>
                <p className={`text-sm font-semibold ${slot.completed ? 'line-through text-slate-500' : ''}`}>
                  {slot.title}
                </p>
                <p className="text-xs text-slate-500 capitalize">
                  {slot.activityType} · {slot.durationMinutes} min
                </p>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
