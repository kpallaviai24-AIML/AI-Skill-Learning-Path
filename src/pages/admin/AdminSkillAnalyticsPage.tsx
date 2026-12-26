import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../../api';

export function AdminSkillAnalyticsPage() {
  const [data, setData] = useState<{
    skills: Array<{
      skillId: string;
      name: string;
      domain: string;
      category: string;
      learnersCount: number;
      acquiredCount: number;
      gapCount: number;
      avgLevel: number;
    }>;
    careerReadiness: Array<{ careerId: string; title: string; learners: number; avgReadiness: number }>;
    catalogTotals: { skills: number; careers: number; courses: number };
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .adminGetSkillAnalytics()
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load skill analytics.'));
  }, []);

  if (error) {
    return (
      <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display font-bold text-xl text-slate-900 dark:text-slate-100">
          Skill & Readiness Analytics
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Aggregated competency coverage, gaps, and career readiness derived from learner profiles.
        </p>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Catalog Skills</p>
              <p className="font-display font-bold text-2xl text-slate-900 dark:text-slate-100 mt-1">
                {data.catalogTotals.skills}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Career Paths</p>
              <p className="font-display font-bold text-2xl text-slate-900 dark:text-slate-100 mt-1">
                {data.catalogTotals.careers}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Mapped Courses</p>
              <p className="font-display font-bold text-2xl text-slate-900 dark:text-slate-100 mt-1">
                {data.catalogTotals.courses}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100 mb-3">
                Average Readiness by Career Track
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.careerReadiness}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                    <XAxis dataKey="title" tick={{ fontSize: 10, fill: '#64748b' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <Bar dataKey="avgReadiness" name="Avg Readiness %" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100 mb-3">
                Top Unmet Skills (Gap Count)
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.skills.slice(0, 8)} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis dataKey="name" type="category" width={140} tick={{ fontSize: 10, fill: '#64748b' }} />
                    <Tooltip />
                    <Bar dataKey="gapCount" name="Learners Below Target" fill="#0284c7" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Skill</th>
                  <th className="px-4 py-3 font-medium">Domain</th>
                  <th className="px-4 py-3 font-medium">Learners</th>
                  <th className="px-4 py-3 font-medium">Acquired</th>
                  <th className="px-4 py-3 font-medium">Gaps</th>
                  <th className="px-4 py-3 font-medium">Avg Level</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.skills.map((s) => (
                  <tr key={s.skillId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{s.name}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300 text-xs">{s.domain}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-200">{s.learnersCount}</td>
                    <td className="px-4 py-3 text-emerald-700 dark:text-emerald-400 font-medium">{s.acquiredCount}</td>
                    <td className="px-4 py-3 text-amber-700 dark:text-amber-400 font-medium">{s.gapCount}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-200">{s.avgLevel} / 5</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
