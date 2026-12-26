import React, { useEffect, useMemo, useState } from 'react';
import { Bookmark, CheckCircle2, ClipboardCheck, Plus, Search } from 'lucide-react';
import { api } from '../api';
import type { LearnerProfile, Skill } from '../types';

interface MySkillsPageProps {
  learner: LearnerProfile;
  skills: Skill[];
  onLearnerUpdated: (updated: LearnerProfile) => Promise<void> | void;
  onStartSkillTest: (skillIds: string[]) => void;
  onNotify: (msg: string) => void;
}

const LEVEL_LABELS: Record<number, string> = {
  0: 'Not started',
  1: 'Beginner',
  2: 'Elementary',
  3: 'Intermediate',
  4: 'Proficient',
  5: 'Expert',
};

export function MySkillsPage({
  learner,
  skills,
  onLearnerUpdated,
  onStartSkillTest,
  onNotify,
}: MySkillsPageProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [bookmarked, setBookmarked] = useState<string[]>([]);
  const [addingSkillId, setAddingSkillId] = useState('');
  const [addingLevel, setAddingLevel] = useState(2);
  const [addingNote, setAddingNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .getMeHome()
      .then((res) => setBookmarked(res.bookmarkedSkillIds || []))
      .catch(() => {});
  }, [learner.id]);

  const skillMap = useMemo(() => new Map(skills.map((s) => [s.id, s])), [skills]);
  const learnerSkillMap = useMemo(
    () => new Map(learner.skills.map((s) => [s.skillId, s])),
    [learner.skills],
  );

  const categories = useMemo(
    () => ['all', ...Array.from(new Set(skills.map((s) => s.category))).sort()],
    [skills],
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return learner.skills
      .map((rec) => ({ rec, meta: skillMap.get(rec.skillId) }))
      .filter(({ rec, meta }) => {
        if (!meta) return false;
        if (category !== 'all' && meta.category !== category) return false;
        if (q && !meta.name.toLowerCase().includes(q) && !meta.category.toLowerCase().includes(q)) {
          return false;
        }
        return rec.selfAssessedLevel > 0 || rec.assessedLevel !== null;
      });
  }, [learner.skills, skillMap, search, category]);

  const unaddedSkills = useMemo(
    () => skills.filter((s) => {
      const existing = learnerSkillMap.get(s.id);
      return !existing || (existing.selfAssessedLevel === 0 && existing.assessedLevel === null);
    }),
    [skills, learnerSkillMap],
  );

  const handleToggleBookmark = async (skillId: string) => {
    try {
      const res = await api.toggleSkillBookmark(skillId);
      setBookmarked(res.bookmarkedSkillIds);
    } catch {
      onNotify('Unable to update bookmark.');
    }
  };

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addingSkillId) return;
    setBusy(true);
    try {
      const existing = learner.skills.filter((s) => s.skillId !== addingSkillId);
      const nextSkills = [
        ...existing.map((s) => ({
          skillId: s.skillId,
          selfAssessedLevel: s.selfAssessedLevel,
          evidenceSource: s.evidenceSource,
          evidenceNote: s.evidenceNote,
          projectUrlOrSummary: s.projectUrlOrSummary,
          certificateTitle: s.certificateTitle,
        })),
        {
          skillId: addingSkillId,
          selfAssessedLevel: addingLevel,
          evidenceSource: 'self_reported' as const,
          evidenceNote: addingNote.trim() || undefined,
        },
      ];
      const res = await api.updateLearner(learner.id, { skills: nextSkills });
      await onLearnerUpdated(res.learner);
      setAddingSkillId('');
      setAddingNote('');
      onNotify('Skill saved to your competency profile.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save skill.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display font-bold text-xl">My Skills & Competency Profile</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Review self-reported skills vs verified assessment levels and add supporting evidence.
        </p>
      </div>

      {/* Add / Update Skill */}
      <form
        onSubmit={handleAddSkill}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
      >
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-500">Skill</label>
          <select
            value={addingSkillId}
            onChange={(e) => setAddingSkillId(e.target.value)}
            required
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            <option value="">Select skill...</option>
            {unaddedSkills.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-500">Self-Reported Level</label>
          <select
            value={addingLevel}
            onChange={(e) => setAddingLevel(Number(e.target.value))}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            {[1, 2, 3, 4, 5].map((lv) => (
              <option key={lv} value={lv}>
                {lv} - {LEVEL_LABELS[lv]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-500">Evidence Note (optional)</label>
          <input
            type="text"
            value={addingNote}
            onChange={(e) => setAddingNote(e.target.value)}
            placeholder="Course, project, or certificate"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
        </div>
        <button
          type="submit"
          disabled={busy || !addingSkillId}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Add Skill
        </button>
      </form>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your skills..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c === 'all' ? 'All Categories' : c}
            </option>
          ))}
        </select>
      </div>

      {rows.length === 0 ? (
        <div className="p-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-center text-sm text-slate-500">
          No recorded skills yet. Add skills above or take a diagnostic skill test.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {rows.map(({ rec, meta }) => {
            if (!meta) return null;
            const verified = rec.assessedLevel !== null;
            const isBookmarked = bookmarked.includes(rec.skillId);
            return (
              <div
                key={rec.skillId}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {meta.name}
                    </h3>
                    <p className="text-xs text-slate-500">{meta.category}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[11px] font-medium px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                        verified
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                      }`}
                    >
                      {verified && <CheckCircle2 className="w-3 h-3" />}
                      {verified ? 'Verified' : 'Self-reported'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleBookmark(rec.skillId)}
                      className={`p-1.5 rounded border cursor-pointer ${
                        isBookmarked
                          ? 'border-blue-600 text-blue-700 bg-blue-50 dark:bg-blue-950/40'
                          : 'border-slate-200 dark:border-slate-700 text-slate-400'
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/60">
                    <p className="text-[10px] text-slate-500">Self-Reported</p>
                    <p className="font-semibold tabular-nums">{rec.selfAssessedLevel}/5</p>
                  </div>
                  <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/60">
                    <p className="text-[10px] text-slate-500">Assessed</p>
                    <p className="font-semibold tabular-nums">
                      {rec.assessedLevel !== null ? `${rec.assessedLevel}/5` : '—'}
                    </p>
                  </div>
                  <div className="p-2 rounded bg-blue-50/70 dark:bg-blue-950/30">
                    <p className="text-[10px] text-blue-700 dark:text-blue-400">Effective</p>
                    <p className="font-semibold text-blue-800 dark:text-blue-200 tabular-nums">
                      {rec.effectiveLevel}/5
                    </p>
                  </div>
                </div>

                {rec.evidenceNote && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 italic">
                    Evidence: {rec.evidenceNote}
                  </p>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onStartSkillTest([rec.skillId])}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    {verified ? 'Re-verify with Skill Test' : 'Request Verification Test'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
