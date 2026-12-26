import React, { useEffect, useState } from 'react';
import { GitCompareArrows } from 'lucide-react';
import { api } from '../api';
import type { CareerComparisonResult, CareerGoal, LearnerProfile } from '../types';

interface CareerComparisonPageProps {
  careers: CareerGoal[];
  learner: LearnerProfile | null;
}

export const CareerComparisonPage: React.FC<CareerComparisonPageProps> = ({
  careers,
  learner,
}) => {
  const [careerA, setCareerA] = useState<string>(careers[0]?.id || 'career_rotating_maint_tech');
  const [careerB, setCareerB] = useState<string>(
    careers[1]?.id || careers[0]?.id || 'career_reliability_specialist',
  );
  const [result, setResult] = useState<CareerComparisonResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!careerA || !careerB) return;
    setLoading(true);
    setError(null);
    api
      .compareCareers(careerA, careerB, learner?.id)
      .then(setResult)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to compare careers.'))
      .finally(() => setLoading(false));
  }, [careerA, careerB, learner?.id]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700">
            <GitCompareArrows className="w-3.5 h-3.5" />
            <span>Career Readiness &amp; Overlap Analyzer</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Career Track Comparison</h1>
          <p className="text-sm text-slate-600">
            Compare required competencies, importance weights, and your current readiness across two target career paths.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Career Track A</label>
            <select
              value={careerA}
              onChange={(e) => setCareerA(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              {careers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.domain})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Career Track B</label>
            <select
              value={careerB}
              onChange={(e) => setCareerB(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              {careers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.domain})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-900">
          {error}
        </div>
      )}

      {loading && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 text-xs text-slate-500">
          Calculating side-by-side comparison…
        </div>
      )}

      {result && !loading && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Shared / Overlapping Skills</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {result.commonCount}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Unique to Track A / B</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {result.uniqueToACount} / {result.uniqueToBCount}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Your Readiness (Track A)</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-blue-700 mt-1">
                {result.readinessA !== null ? `${result.readinessA}%` : 'N/A'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Your Readiness (Track B)</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {result.readinessB !== null ? `${result.readinessB}%` : 'N/A'}
              </p>
            </div>
          </div>

          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              Competency Matrix Comparison
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-4 font-medium">Skill</th>
                    <th className="py-2.5 px-4 font-medium">Category</th>
                    <th className="py-2.5 px-4 font-medium">{result.careerA.title}</th>
                    <th className="py-2.5 px-4 font-medium">{result.careerB.title}</th>
                    <th className="py-2.5 px-4 font-medium text-right">Your Level</th>
                    <th className="py-2.5 pl-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.rows.map((r) => (
                    <tr key={r.skillId}>
                      <td className="py-3 pr-4 font-medium text-slate-900">{r.skillName}</td>
                      <td className="py-3 px-4 text-slate-600">{r.category}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700">
                        {r.requiredA !== null
                          ? `Lvl ${r.requiredA}/5 (w=${r.weightA?.toFixed(2)})`
                          : '—'}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700">
                        {r.requiredB !== null
                          ? `Lvl ${r.requiredB}/5 (w=${r.weightB?.toFixed(2)})`
                          : '—'}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right font-semibold text-slate-900">
                        {r.currentLevel > 0 ? `${r.currentLevel}/5` : '0/5'}
                      </td>
                      <td className="py-3 pl-4 font-medium">
                        {r.overlap ? (
                          <span className="text-blue-700">Shared Skill</span>
                        ) : r.requiredA !== null ? (
                          <span className="text-slate-600">Track A Only</span>
                        ) : (
                          <span className="text-emerald-700">Track B Only</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
