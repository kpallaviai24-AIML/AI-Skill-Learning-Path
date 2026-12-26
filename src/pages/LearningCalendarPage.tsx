import React, { useEffect, useMemo, useState } from 'react';
import { Calendar as CalendarIcon, CheckCircle2, Lock, Plus, Trash2 } from 'lucide-react';
import { api } from '../api';
import type { CalendarEvent } from '../types';

interface LearningCalendarPageProps {
  onNotify: (msg: string) => void;
}

type ViewMode = 'month' | 'week' | 'day' | 'agenda';

export function LearningCalendarPage({ onNotify }: LearningCalendarPageProps) {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<ViewMode>('agenda');
  const [showAdd, setShowAdd] = useState(false);

  const [title, setTitle] = useState('');
  const [type, setType] = useState<'study_session' | 'lesson' | 'goal' | 'event'>('study_session');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [notes, setNotes] = useState('');
  const [reminderEnabled, setReminderEnabled] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getMyCalendar();
      setEvents(res.events);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.createCalendarEvent({
        title,
        type,
        startDate: new Date(startDate).toISOString(),
        durationMinutes,
        notes: notes.trim() || undefined,
        reminderEnabled,
      });
      setEvents((prev) =>
        [...prev, res.event].sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()),
      );
      setShowAdd(false);
      setTitle('');
      setNotes('');
      onNotify('Scheduled on your learning calendar.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to add event.');
    }
  };

  const handleToggleDone = async (ev: CalendarEvent) => {
    if (ev.isOfficial) return;
    try {
      const res = await api.updateCalendarEvent(ev.id, { completed: !ev.completed });
      setEvents((prev) => prev.map((e) => (e.id === ev.id ? res.event : e)));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update event.');
    }
  };

  const handleDelete = async (ev: CalendarEvent) => {
    if (ev.isOfficial) return;
    try {
      await api.deleteCalendarEvent(ev.id);
      setEvents((prev) => prev.filter((e) => e.id !== ev.id));
      onNotify('Event removed.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Official deadlines cannot be deleted.');
    }
  };

  const now = new Date();
  const filteredEvents = useMemo(() => {
    if (view === 'agenda') return events;
    return events.filter((ev) => {
      const d = new Date(ev.startDate);
      const diffDays = (d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
      if (view === 'day') return d.toDateString() === now.toDateString();
      if (view === 'week') return diffDays >= -1 && diffDays <= 7;
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    });
  }, [events, view]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl">Learning Calendar</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Schedule personal study sessions alongside official assessment and assignment deadlines.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Schedule Session
        </button>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
        {(['agenda', 'day', 'week', 'month'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setView(m)}
            className={`px-4 py-2 text-sm font-medium capitalize border-b-2 cursor-pointer ${
              view === m
                ? 'border-blue-700 text-blue-700 dark:text-blue-400 dark:border-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {m}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading calendar...</p>
      ) : filteredEvents.length === 0 ? (
        <div className="p-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-center space-y-2">
          <CalendarIcon className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm text-slate-500">No events in this timeframe.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredEvents.map((ev) => (
            <div
              key={ev.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                      ev.isOfficial
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
                        : 'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                    }`}
                  >
                    {ev.isOfficial ? 'Official Deadline' : ev.type.replace('_', ' ')}
                  </span>
                  <h3
                    className={`font-semibold text-sm ${
                      ev.completed ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {ev.title}
                  </h3>
                </div>
                <p className="text-xs text-slate-500">
                  {new Date(ev.startDate).toLocaleString()} · {ev.durationMinutes} min
                  {ev.notes ? ` · ${ev.notes}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {ev.isOfficial ? (
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                    <Lock className="w-3.5 h-3.5" /> Read-only
                  </span>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleToggleDone(ev)}
                      className={`p-2 rounded-lg border cursor-pointer ${
                        ev.completed
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50'
                      }`}
                      aria-label="Toggle completed"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(ev)}
                      className="p-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 hover:bg-red-50 cursor-pointer"
                      aria-label="Delete event"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-md w-full space-y-4"
          >
            <h3 className="font-display font-bold text-base">Schedule Learning Session</h3>
            <input
              type="text"
              required
              placeholder="Session title (e.g., Linear Algebra practice)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={type}
                onChange={(e) => setType(e.target.value as typeof type)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="study_session">Study Session</option>
                <option value="lesson">Lesson</option>
                <option value="goal">Milestone Goal</option>
                <option value="event">Learning Event</option>
              </select>
              <input
                type="number"
                min={15}
                max={480}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <input
              type="datetime-local"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <textarea
              rows={2}
              placeholder="Optional notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(e) => setReminderEnabled(e.target.checked)}
              />
              Enable reminder flag
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
              >
                Add to Calendar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
