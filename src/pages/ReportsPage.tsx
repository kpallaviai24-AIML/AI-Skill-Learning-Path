import React from 'react';
import { Download, Printer } from 'lucide-react';
import type {
  GraphPayload,
  LearnerProfile,
  LearningPathResult,
  SkillGapReport,
} from '../types';

interface ReportsPageProps {
  learner: LearnerProfile;
  gapReport: SkillGapReport | null;
  graph: GraphPayload | null;
  roadmap: LearningPathResult | null;
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join(
    '\n',
  );
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const ReportsPage: React.FC<ReportsPageProps> = ({
  learner,
  gapReport,
  graph,
  roadmap,
}) => {
  const exportGapCsv = () => {
    if (!gapReport) return;
    downloadCsv(
      `skill_gap_report_${learner.id}.csv`,
      ['Skill ID', 'Skill Name', 'Category', 'Current', 'Required', 'Gap', 'Weight', 'Weighted Gap', 'Status'],
      gapReport.items.map((i) => [
        i.skillId,
        i.skillName,
        i.category,
        i.currentLevel,
        i.requiredLevel,
        i.proficiencyGap,
        i.weight,
        i.weightedGap,
        i.status,
      ]),
    );
  };

  const exportRoadmapCsv = () => {
    if (!roadmap) return;
    downloadCsv(
      `learning_roadmap_${learner.id}.csv`,
      ['Stage', 'Skill ID', 'Skill Name', 'Priority', 'Est Hours', 'Est Weeks', 'Status', 'Prerequisites'],
      roadmap.stages.map((s) => [
        s.stageNumber,
        s.skillId,
        s.skillName,
        s.priority,
        s.estimatedHours,
        s.estimatedWeeks,
        s.status,
        s.prerequisites.map((p) => p.name).join('; '),
      ]),
    );
  };

  const exportGraphCsv = () => {
    if (!graph) return;
    downloadCsv(
      'dependency_graph_edges.csv',
      ['Edge ID', 'Prerequisite ID', 'Dependent ID', 'Status', 'Confidence', 'Source Dataset'],
      [...graph.approvedEdges, ...graph.pendingEdges].map((e) => [
        e.id,
        e.sourceId,
        e.targetId,
        e.status,
        e.confidence,
        e.sourceDataset,
      ]),
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Academic &amp; Learner Reports</h1>
          <p className="text-sm text-slate-600 mt-1">
            Export live CSV datasets or print formatted PDF summaries for {learner.name}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 cursor-pointer self-start"
        >
          <Printer className="w-4 h-4" />
          Print / Save PDF
        </button>
      </div>

      {/* 1. Learner Profile Report */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">1. Learner Profile Summary</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-sm">
          <div>
            <p className="text-xs text-slate-500">Learner Name</p>
            <p className="font-medium text-slate-900">{learner.name}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Education</p>
            <p className="font-medium text-slate-900">{learner.educationLevel}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Learning Style</p>
            <p className="font-medium text-slate-900">{learner.preferredLearningStyle}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Weekly Capacity</p>
            <p className="font-mono tabular-nums font-medium text-slate-900">
              {learner.hoursPerWeek} hrs/week · Target {learner.targetWeeks} weeks
            </p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-xs text-slate-500">Interests</p>
            <p className="font-medium text-slate-900">{learner.interests.join(', ') || 'None'}</p>
          </div>
        </div>
      </section>

      {/* 2. Skill Gap Report */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">2. Skill Gap Report</h2>
            {gapReport && (
              <p className="text-xs text-slate-500 mt-0.5">
                Readiness {gapReport.readinessScore}% · Acquired {gapReport.acquiredCount} · Needs
                Improvement {gapReport.needsImprovementCount} · Missing {gapReport.missingCount}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={exportGapCsv}
            className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
        {gapReport && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4 font-medium">Skill</th>
                  <th className="py-2 px-3 font-medium text-right">Current</th>
                  <th className="py-2 px-3 font-medium text-right">Required</th>
                  <th className="py-2 px-3 font-medium text-right">Weighted Gap</th>
                  <th className="py-2 pl-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {gapReport.items.map((item) => (
                  <tr key={item.skillId}>
                    <td className="py-2 pr-4 font-medium text-slate-900">{item.skillName}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {item.currentLevel}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {item.requiredLevel}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {item.weightedGap}
                    </td>
                    <td className="py-2 pl-3 text-slate-700">{item.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 3. Dependency Graph Report */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900">3. Dependency Graph Report</h2>
          <button
            type="button"
            onClick={exportGraphCsv}
            className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Edges CSV
          </button>
        </div>
        {graph && (
          <div className="text-xs text-slate-700 space-y-1.5">
            <p className="font-mono tabular-nums">
              Nodes: {graph.analysis.totalNodes} · Approved Edges:{' '}
              {graph.analysis.totalApprovedEdges} · Pending Review:{' '}
              {graph.analysis.totalPendingEdges} · Valid DAG:{' '}
              {graph.analysis.isValidDag ? 'Yes' : 'No'}
            </p>
            <p>
              <span className="font-medium">Foundational:</span>{' '}
              {graph.analysis.foundationalSkills.map((s) => s.name).join(', ')}
            </p>
            <p>
              <span className="font-medium">Topological Order:</span>{' '}
              {graph.analysis.topologicalOrder.map((s) => s.name).join(' → ')}
            </p>
          </div>
        )}
      </section>

      {/* 4. Learning Roadmap Report */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">4. Learning Roadmap Report</h2>
            {roadmap && (
              <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                {roadmap.stages.length} stages · {roadmap.totalEstimatedHours} hrs ·{' '}
                {roadmap.completionPercentage}% completed
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={exportRoadmapCsv}
            className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
        {roadmap && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Stage</th>
                  <th className="py-2 px-3 font-medium">Skill</th>
                  <th className="py-2 px-3 font-medium">Priority</th>
                  <th className="py-2 px-3 font-medium text-right">Est. Hours</th>
                  <th className="py-2 pl-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {roadmap.stages.map((s) => (
                  <tr key={s.skillId}>
                    <td className="py-2 pr-3 font-mono tabular-nums">{s.stageNumber}</td>
                    <td className="py-2 px-3 font-medium text-slate-900">{s.skillName}</td>
                    <td className="py-2 px-3">{s.priority}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {s.estimatedHours}
                    </td>
                    <td className="py-2 pl-3">{s.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
