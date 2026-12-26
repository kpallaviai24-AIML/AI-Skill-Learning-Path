import React, { useEffect, useState } from 'react';
import {
  Play,
  CheckCircle2,
  Circle,
  AlertTriangle,
  ArrowRight,
  Database,
  Cpu,
  Network,
  MessageSquareText,
  GitCompareArrows,
} from 'lucide-react';
import { api } from '../api';
import type {
  ExtractionMatch,
  GraphPayload,
  LearnerProfile,
  LearningPathResult,
  LiveTestResult,
  PageId,
  ProjectOverview,
  SkillGapReport,
  UserRole,
} from '../types';

interface ProfessorDemoPageProps {
  isAuthenticated: boolean;
  userRole: UserRole;
  learner: LearnerProfile | null;
  graph: GraphPayload | null;
  gapReport: SkillGapReport | null;
  roadmap: LearningPathResult | null;
  onNavigate: (page: PageId) => void;
}

interface ScenarioSnapshot {
  learner: LearnerProfile;
  gaps: SkillGapReport;
  roadmap: LearningPathResult;
  lmsSummary: {
    activeCourseTitle: string;
    activeCourseCode: string;
    dailyChallengeTitle: string;
  };
}

export const ProfessorDemoPage: React.FC<ProfessorDemoPageProps> = ({
  isAuthenticated,
  userRole,
  learner,
  graph,
  gapReport,
  roadmap,
  onNavigate,
}) => {
  const [overview, setOverview] = useState<ProjectOverview | null>(null);
  const [scenarios, setScenarios] = useState<ScenarioSnapshot[]>([]);
  const [testResult, setTestResult] = useState<LiveTestResult | null>(null);
  const [runningTests, setRunningTests] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);

  const [demoNlpText, setDemoNlpText] = useState(
    'Python developer building scikit-learn pipelines and PyTorch deep learning models; also inspecting centrifugal pump LOTO isolation and cavitation.',
  );
  const [demoMatches, setDemoMatches] = useState<ExtractionMatch[] | null>(null);

  useEffect(() => {
    api.getProjectInfo().then(setOverview).catch(() => {});
    if (isAuthenticated) {
      api
        .getDemoScenarios()
        .then((res) => setScenarios(res.scenarios))
        .catch(() => {});
    }
  }, [isAuthenticated]);

  const canRunTests = isAuthenticated && (userRole === 'professor' || userRole === 'admin');

  const handleRunTests = async () => {
    setRunningTests(true);
    setTestError(null);
    try {
      const res = await api.runLiveTests();
      setTestResult(res);
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Unable to execute test suite.');
    } finally {
      setRunningTests(false);
    }
  };

  const handleRunNlpDemo = async () => {
    const res = await api.extractSkills(demoNlpText);
    setDemoMatches(res.matches);
  };

  const walkthroughSteps: Array<{
    step: number;
    label: string;
    done: boolean;
    targetPage: PageId;
  }> = [
    { step: 1, label: 'Register or log in', done: isAuthenticated, targetPage: 'auth' },
    {
      step: 2,
      label: 'Create / save learner profile',
      done: Boolean(learner && learner.profileCompleted !== false),
      targetPage: 'profile',
    },
    {
      step: 3,
      label: 'Select a career goal',
      done: Boolean(learner && learner.careerGoalId),
      targetPage: 'profile',
    },
    {
      step: 4,
      label: 'Enter existing skills & evidence',
      done: Boolean(learner && learner.skills.length > 0),
      targetPage: 'profile',
    },
    {
      step: 5,
      label: 'Complete a skill assessment',
      done: Boolean(learner && learner.skills.some((s) => s.assessedLevel !== null)),
      targetPage: 'assessment',
    },
    {
      step: 6,
      label: 'Calculate proficiency',
      done: Boolean(learner && learner.skills.some((s) => s.effectiveLevel > 0)),
      targetPage: 'gaps',
    },
    {
      step: 7,
      label: 'Display skill gaps & Not Assessed',
      done: Boolean(gapReport && gapReport.items.length > 0),
      targetPage: 'gaps',
    },
    {
      step: 8,
      label: 'Visualise approved dependency graph',
      done: Boolean(graph && graph.analysis.isValidDag),
      targetPage: 'graph',
    },
    {
      step: 9,
      label: 'Generate prerequisite-aware learning path',
      done: Boolean(roadmap && roadmap.isValidTopologicalOrder),
      targetPage: 'roadmap',
    },
    {
      step: 10,
      label: 'Recommend relevant courses',
      done: Boolean(roadmap && roadmap.stages.some((st) => st.recommendedCourses.length > 0)),
      targetPage: 'courses',
    },
    {
      step: 11,
      label: 'Track learning progress',
      done: Boolean(
        learner &&
          Object.values(learner.roadmapProgress || {}).some(
            (st) => st === 'In progress' || st === 'Completed',
          ),
      ),
      targetPage: 'roadmap',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Quick Evaluation Links */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
            Academic Review &amp; Evaluation Console
          </p>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Professor Evaluation Dashboard &amp; Multi-Career Comparator
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
            Inspect live outputs across Member 1, Member 2, and Member 3, compare adaptive recommendations across Machine Learning Engineer and Rotating Equipment Maintenance tracks, and run the live automated test suite.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('datasets')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
          >
            <Database className="w-3.5 h-3.5" />
            Dataset Explorer
          </button>
          <button
            type="button"
            onClick={() => onNavigate('algorithms')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
          >
            <Cpu className="w-3.5 h-3.5" />
            Algorithm Centre
          </button>
          <button
            type="button"
            onClick={() => onNavigate('graph')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
          >
            <Network className="w-3.5 h-3.5" />
            Graph Review
          </button>
          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-blue-700 text-white hover:bg-slate-800 cursor-pointer"
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            Ask Assistant
          </button>
        </div>
      </div>

      {/* Live Multi-Career Adaptive Engine Comparator */}
      {scenarios.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              <GitCompareArrows className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Live Multi-Career Adaptive Engine Comparator (`GET /api/demo/scenarios`)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Side-by-side live backend output proving identical engine logic produces distinct diagnostics, roadmaps, courses, and challenges for different learners and career goals.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {scenarios.map((sc) => (
              <div
                key={sc.learner.id}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-mono text-blue-700 dark:text-blue-400">
                      {sc.gaps.careerDomain} · {sc.learner.id}
                    </p>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {sc.learner.name} → {sc.gaps.careerGoalTitle}
                    </h3>
                  </div>
                  <span className="px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 shrink-0">
                    {sc.gaps.readinessScore}% Ready
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400">Acquired</span>
                    <p className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {sc.gaps.acquiredCount}
                    </p>
                  </div>
                  <div className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400">Needs Work</span>
                    <p className="font-mono font-bold text-amber-700 dark:text-amber-400">
                      {sc.gaps.needsImprovementCount}
                    </p>
                  </div>
                  <div className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400">Missing</span>
                    <p className="font-mono font-bold text-red-700 dark:text-red-400">
                      {sc.gaps.missingCount}
                    </p>
                  </div>
                  <div className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400">Not Assessed</span>
                    <p className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      {sc.gaps.notAssessedCount}
                    </p>
                  </div>
                </div>

                <div className="text-xs space-y-1.5 text-slate-700 dark:text-slate-300">
                  <p>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Next Recommended Action ({sc.roadmap.nextRecommendedStep.actionType}):
                    </span>{' '}
                    {sc.roadmap.nextRecommendedStep.title}
                  </p>
                  <p>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Acquired &amp; Skipped:
                    </span>{' '}
                    {sc.roadmap.acquiredSkipped.length > 0
                      ? sc.roadmap.acquiredSkipped.map((a) => a.skillName).join(', ')
                      : 'None yet'}
                  </p>
                  <p>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Topological Roadmap ({sc.roadmap.stages.length} stages):
                    </span>{' '}
                    {sc.roadmap.stages
                      .slice(0, 6)
                      .map((s) => `${s.stageNumber}. ${s.skillName}`)
                      .join(' → ')}
                    {sc.roadmap.stages.length > 6 ? ` … (+${sc.roadmap.stages.length - 6} more)` : ''}
                  </p>
                  <p>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Active Course &amp; Challenge:
                    </span>{' '}
                    {sc.lmsSummary.activeCourseCode} · {sc.lmsSummary.activeCourseTitle} | Challenge:{' '}
                    {sc.lmsSummary.dailyChallengeTitle}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 1. Live 11-Step End-to-End Walkthrough */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Controlled End-to-End Demonstration Workflow (11 Steps)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Reflects actual persisted state for the active learner record.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
            {walkthroughSteps.filter((w) => w.done).length} / {walkthroughSteps.length} verified
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {walkthroughSteps.map((item) => (
            <button
              key={item.step}
              type="button"
              onClick={() => onNavigate(item.targetPage)}
              className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-left flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {item.done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
                )}
                <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                  {item.step}. {item.label}
                </span>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>
          ))}
        </div>
      </section>

      {/* 2. Academic Transparency Matrix */}
      {overview && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Academic Transparency &amp; Member-Wise Implementation Status
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
              {overview.provenanceNote}
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Component</th>
                  <th className="py-2.5 px-4 font-medium">Status Classification</th>
                  <th className="py-2.5 px-4 font-medium">Actual Behavior &amp; Evidence</th>
                  <th className="py-2.5 pl-4 font-medium">Files</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {overview.modules.map((mod) => (
                  <tr key={mod.module}>
                    <td className="py-3 pr-4 font-medium text-slate-900 dark:text-slate-100 align-top">
                      {mod.module}
                    </td>
                    <td className="py-3 px-4 align-top whitespace-nowrap font-medium">
                      {mod.implementationState === 'Implemented and tested' && (
                        <span className="text-emerald-700 dark:text-emerald-400">
                          Implemented and tested
                        </span>
                      )}
                      {mod.implementationState === 'Implemented but not fully tested' && (
                        <span className="text-blue-700 dark:text-blue-400">
                          Implemented (partial tests)
                        </span>
                      )}
                      {mod.implementationState === 'Pending human review' && (
                        <span className="text-amber-700 dark:text-amber-400">
                          Pending human review
                        </span>
                      )}
                      {mod.implementationState === 'Planned but not implemented' && (
                        <span className="text-slate-600 dark:text-slate-400">
                          Planned (not implemented)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 align-top leading-relaxed">
                      {mod.details}
                    </td>
                    <td className="py-3 pl-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 align-top">
                      {mod.sourceFiles.join(', ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 3. Live Member 1, 2, 3 Inspection Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Member 1 Live Skill Extraction Check
          </h2>
          <textarea
            rows={3}
            value={demoNlpText}
            onChange={(e) => setDemoNlpText(e.target.value)}
            className="w-full p-3 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={handleRunNlpDemo}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 dark:bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Run NLP Extraction
          </button>
          {demoMatches && (
            <div className="overflow-x-auto pt-2 border-t border-slate-100 dark:border-slate-800">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-1.5 pr-3">Skill</th>
                    <th className="py-1.5 px-3">Type</th>
                    <th className="py-1.5 pl-3 text-right">Confidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {demoMatches.map((m) => (
                    <tr key={m.skillId}>
                      <td className="py-1.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                        {m.skillName}
                      </td>
                      <td className="py-1.5 px-3 text-slate-600 dark:text-slate-300">
                        {m.matchType}
                      </td>
                      <td className="py-1.5 pl-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {Math.round(m.confidence * 100)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Live Integrated Pipeline State
          </h2>
          <div className="space-y-3 text-xs">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Member 1 · Approved DAG
              </p>
              <p className="text-slate-600 dark:text-slate-300 mt-0.5 font-mono tabular-nums">
                Nodes: {graph?.analysis.totalNodes ?? 0} · Approved Edges:{' '}
                {graph?.analysis.totalApprovedEdges ?? 0} · Pending Review:{' '}
                {graph?.analysis.totalPendingEdges ?? 0} · Valid DAG:{' '}
                {graph?.analysis.isValidDag ? 'Yes' : 'No'}
              </p>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Member 2 · Weighted Gap Analysis ({gapReport?.learnerName || 'No active learner'})
              </p>
              {gapReport ? (
                <p className="text-slate-600 dark:text-slate-300 mt-0.5 font-mono tabular-nums">
                  Readiness: {gapReport.readinessScore}% · Acquired {gapReport.acquiredCount}, Needs
                  Improvement {gapReport.needsImprovementCount}, Missing {gapReport.missingCount},
                  Not Assessed {gapReport.notAssessedCount}
                </p>
              ) : (
                <p className="text-slate-500 mt-0.5">
                  Select or inspect a learner profile to compute live weighted gaps.
                </p>
              )}
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Member 3 · Topological Learning Sequence
              </p>
              {roadmap ? (
                <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                  {roadmap.stages.length > 0
                    ? roadmap.stages.map((s) => `${s.stageNumber}. ${s.skillName}`).join(' → ')
                    : 'All target skills acquired.'}
                </p>
              ) : (
                <p className="text-slate-500 mt-0.5">Available once a learner record is loaded.</p>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* 4. Algorithms, Datasets & Limitations */}
      {overview && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Actual Algorithms Used
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('algorithms')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Full Algorithm Centre →
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {overview.algorithms.map((alg) => (
                <div key={alg.name} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                    {alg.module}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {alg.name}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    {alg.summary}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Dataset Counts, Limitations &amp; Future Work
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums mt-1">
                  {overview.datasets.skillsCount} skills ·{' '}
                  {overview.datasets.approvedRelationshipsCount} approved edges ·{' '}
                  {overview.datasets.pendingRelationshipsCount} pending ·{' '}
                  {overview.datasets.careersCount} careers ·{' '}
                  {overview.datasets.assessmentQuestionsCount} quiz items ·{' '}
                  {overview.datasets.coursesCount} offline courses
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('datasets')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
              >
                Explore Data →
              </button>
            </div>
            <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
              <p className="font-semibold text-slate-900 dark:text-slate-100">Known Limitations</p>
              <ul className="list-disc list-inside space-y-1">
                {overview.limitations.map((lim) => (
                  <li key={lim}>{lim}</li>
                ))}
              </ul>
              <p className="font-semibold text-slate-900 dark:text-slate-100 pt-2">
                Planned Future Improvements
              </p>
              <ul className="list-disc list-inside space-y-1">
                {overview.futureImprovements.map((imp) => (
                  <li key={imp}>{imp}</li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      )}

      {/* 5. Testing & Evaluation Centre */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Testing &amp; Evaluation Centre (`server/tests/modules.test.ts`)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Executes the real Node.js test suite on the server (requires Professor or Admin role).
            </p>
          </div>
          <button
            type="button"
            disabled={runningTests || !canRunTests}
            onClick={handleRunTests}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer self-start"
          >
            <Play className="w-3.5 h-3.5" />
            {runningTests
              ? 'Running Tests…'
              : canRunTests
                ? 'Run Live Test Suite'
                : 'Professor / Admin Role Required'}
          </button>
        </div>

        {testError && (
          <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-lg text-xs text-red-900 dark:text-red-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{testError}</span>
          </div>
        )}

        {testResult && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-slate-800 dark:text-slate-200">
              <span
                className={`font-semibold ${
                  testResult.passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
                }`}
              >
                {testResult.passed ? 'ALL TESTS PASSED' : 'TESTS FAILED'}
              </span>
              <span>
                Passed: {testResult.summary.passedCount} / {testResult.summary.total}
              </span>
              <span>Exit Code: {testResult.exitCode}</span>
              <span>Executed: {new Date(testResult.executedAt).toLocaleTimeString()}</span>
            </div>
            <pre className="p-4 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono overflow-x-auto max-h-72 leading-relaxed">
              {testResult.rawOutput}
            </pre>
          </div>
        )}
      </section>
    </div>
  );
};
