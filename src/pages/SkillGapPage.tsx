import React, { useState } from 'react';
import { ClipboardCheck, Map, X } from 'lucide-react';
import type { SkillGapItem, SkillGapReport } from '../types';
import type { StudentRouteView } from '../utils/navigation';

interface SkillGapPageProps {
  gapReport: SkillGapReport | null;
  onStartSkillTest: (skillIds: string[]) => void;
  onNavigateView: (view: StudentRouteView) => void;
}

export function SkillGapPage({ gapReport, onStartSkillTest, onNavigateView }: SkillGapPageProps) {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedItem, setSelectedItem] = useState<SkillGapItem | null>(null);

  if (!gapReport) {
    return (
      <div className="p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-center text-sm text-slate-500">
        Complete your profile and select a career goal to view your skill gap analysis.
      </div>
    );
  }

  const items = gapReport.items.filter(
    (item) => statusFilter === 'all' || item.status === statusFilter,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl">Skill Gap Analysis</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Target role: <strong className="text-slate-800 dark:text-slate-200">{gapReport.careerGoalTitle}</strong> · Readiness {gapReport.readinessScore}%
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateView('roadmap')}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
        >
          <Map className="w-3.5 h-3.5" />
          Open Learning Path
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Readiness Score</p>
          <p className="font-display font-bold text-2xl mt-1 tabular-nums text-blue-700 dark:text-blue-400">
            {gapReport.readinessScore}%
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Acquired</p>
          <p className="font-display font-bold text-2xl mt-1 tabular-nums text-emerald-600">
            {gapReport.acquiredCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Needs Improvement</p>
          <p className="font-display font-bold text-2xl mt-1 tabular-nums text-amber-600">
            {gapReport.needsImprovementCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Missing / Unassessed</p>
          <p className="font-display font-bold text-2xl mt-1 tabular-nums text-red-600">
            {gapReport.missingCount + gapReport.notAssessedCount}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {['all', 'Missing', 'Not Assessed', 'Needs Improvement', 'Acquired'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
              statusFilter === st
                ? 'bg-blue-700 border-blue-700 text-white'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
            }`}
          >
            {st === 'all' ? 'All Skills' : st}
          </button>
        ))}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3">Skill</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Current</th>
              <th className="px-4 py-3">Required</th>
              <th className="px-4 py-3">Gap</th>
              <th className="px-4 py-3">Evidence</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((item) => (
              <tr key={item.skillId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setSelectedItem(item)}
                    className="text-left font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    {item.skillName}
                  </button>
                  <p className="text-xs text-slate-500">{item.category}</p>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                      item.status === 'Acquired'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : item.status === 'Needs Improvement'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                        : 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                    }`}
                  >
                    {item.status}
                  </span>
                </td>
                <td className="px-4 py-3 tabular-nums">{item.currentLevel}/5</td>
                <td className="px-4 py-3 tabular-nums">{item.requiredLevel}/5</td>
                <td className="px-4 py-3 tabular-nums font-semibold">
                  {item.proficiencyGap > 0 ? `-${item.proficiencyGap}` : '0'}
                </td>
                <td className="px-4 py-3 text-xs text-slate-500">{item.evidenceLabel}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => onStartSkillTest([item.skillId])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ClipboardCheck className="w-3 h-3" />
                    Test
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-md w-full space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-lg">{selectedItem.skillName}</h3>
                <p className="text-xs text-slate-500">{selectedItem.category}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-200">{selectedItem.explanation}</p>
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 text-xs text-blue-900 dark:text-blue-200">
              <strong>Recommended next step:</strong> {selectedItem.nextStepAdvice}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = selectedItem.skillId;
                  setSelectedItem(null);
                  onStartSkillTest([id]);
                }}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 text-white cursor-pointer"
              >
                Take Skill Test
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
