import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, ClipboardCheck, GitBranch, GraduationCap, Search } from 'lucide-react';
import { api } from '../api';
import type { PageId, Skill, SkillGapReport, SkillRelationship } from '../types';

interface SkillExplorerPageProps {
  skills: Skill[];
  gapReport?: SkillGapReport | null;
  onNavigate?: (page: PageId) => void;
}

export const SkillExplorerPage: React.FC<SkillExplorerPageProps> = ({
  skills,
  gapReport,
  onNavigate,
}) => {
  const [search, setSearch] = useState('');
  const [domainFilter, setDomainFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [selectedSkillId, setSelectedSkillId] = useState<string>(skills[0]?.id || '');
  const [detail, setDetail] = useState<{
    skill: Skill;
    approvedPrerequisites: Skill[];
    approvedDependents: Skill[];
    pendingRelationships: SkillRelationship[];
  } | null>(null);

  const domains = ['All', ...Array.from(new Set(skills.map((s) => s.domain)))];
  const categories = ['All', ...Array.from(new Set(skills.map((s) => s.category)))];

  const filtered = skills.filter((s) => {
    if (domainFilter !== 'All' && s.domain !== domainFilter) return false;
    if (categoryFilter !== 'All' && s.category !== categoryFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      s.id.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q) ||
      s.aliases.some((a) => a.toLowerCase().includes(q)) ||
      s.description.toLowerCase().includes(q)
    );
  });

  useEffect(() => {
    if (!selectedSkillId) return;
    let cancelled = false;
    api.getSkillDetail(selectedSkillId).then((res) => {
      if (!cancelled) setDetail(res);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedSkillId]);

  const gapItem = detail
    ? gapReport?.items.find((i) => i.skillId === detail.skill.id) || null
    : null;

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Skill Knowledge Base Explorer
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Inspect structured competencies, source datasets, aliases, learner mastery status, and validated prerequisites.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search skills or aliases…"
              className="pl-9 pr-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 w-56 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <select
            aria-label="Filter by domain"
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            {domains.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Table */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-medium">Skill Name &amp; ID</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium">Source Dataset</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((skill) => {
                  const active = skill.id === selectedSkillId;
                  return (
                    <tr
                      key={skill.id}
                      onClick={() => setSelectedSkillId(skill.id)}
                      className={`cursor-pointer transition-colors ${
                        active
                          ? 'bg-blue-50/70 dark:bg-blue-950/40'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {skill.name}
                        </p>
                        <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {skill.id}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                        {skill.category}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                        {skill.sourceDataset}
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-sm text-slate-500">
                      No matching skills found. Try clearing your search filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Detail Inspector */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5 self-start">
          {detail ? (
            <>
              <div className="space-y-1">
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {detail.skill.id} · {detail.skill.domain}
                </p>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {detail.skill.name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {detail.skill.category} · {detail.skill.sourceDataset}
                </p>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {detail.skill.description}
              </p>

              {/* Current Learner Status for this Skill */}
              {gapItem && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Your Current Mastery
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-medium ${
                        gapItem.status === 'Acquired'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : gapItem.status === 'Needs Improvement'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                      }`}
                    >
                      {gapItem.status === 'Acquired' && <CheckCircle2 className="w-3 h-3" />}
                      {gapItem.status}
                    </span>
                  </div>
                  <p className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    Current: {gapItem.currentLevel}/5 · Required: {gapItem.requiredLevel}/5 ·{' '}
                    {gapItem.evidenceLabel}
                  </p>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Aliases</p>
                <p className="text-sm text-slate-800 dark:text-slate-200">
                  {detail.skill.aliases.join(' · ')}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Related Occupations
                </p>
                <p className="text-sm text-slate-800 dark:text-slate-200">
                  {detail.skill.relatedOccupations.join(' · ')}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Approved Prerequisite Skills ({detail.approvedPrerequisites.length})
                </p>
                {detail.approvedPrerequisites.length > 0 ? (
                  <ul className="space-y-1 text-sm text-slate-800 dark:text-slate-200">
                    {detail.approvedPrerequisites.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedSkillId(p.id)}
                          className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          {p.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500">None (entry-level or independent node).</p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Unlocks Dependent Skills ({detail.approvedDependents.length})
                </p>
                {detail.approvedDependents.length > 0 ? (
                  <ul className="space-y-1 text-sm text-slate-800 dark:text-slate-200">
                    {detail.approvedDependents.map((d) => (
                      <li key={d.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedSkillId(d.id)}
                          className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          {d.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500">Terminal skill in approved graph.</p>
                )}
              </div>

              {onNavigate && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('learning-modules')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 cursor-pointer"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    Open Lessons
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('assessment')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    Take Quiz
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('graph')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    View Graph <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-500">Select a skill row to inspect metadata.</p>
          )}
        </div>
      </div>
    </div>
  );
};
