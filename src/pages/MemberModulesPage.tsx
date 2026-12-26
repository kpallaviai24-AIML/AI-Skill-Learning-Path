import React from 'react';
import { ArrowRight, Cpu, GitBranch, Layers, Map, ClipboardCheck, FileSearch } from 'lucide-react';
import type {
  GraphPayload,
  LearnerProfile,
  LearningPathResult,
  PageId,
  Skill,
  SkillGapReport,
} from '../types';

interface MemberModulesPageProps {
  memberNumber: 1 | 2 | 3;
  skills: Skill[];
  graph: GraphPayload | null;
  learner: LearnerProfile | null;
  gapReport: SkillGapReport | null;
  roadmap: LearningPathResult | null;
  onNavigate: (page: PageId) => void;
}

export const MemberModulesPage: React.FC<MemberModulesPageProps> = ({
  memberNumber,
  skills,
  graph,
  learner,
  gapReport,
  roadmap,
  onNavigate,
}) => {
  if (memberNumber === 1) {
    return (
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400">
            <GitBranch className="w-4 h-4" />
            <span>Module 01 · Member 1 Integration</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Member 1 · Skill Knowledge Base, NLP Extraction &amp; Dependency Graph
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Manages the ESCO &amp; O*NET-aligned skill catalog, 3-tier deterministic NLP skill extractor, 3-color DFS cycle detection, and Kahn topological ordering.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Curated Skills</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
              {skills.length}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Rotating Equipment + Predictive Analytics
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Approved DAG Edges</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
              {graph?.analysis.totalApprovedEdges ?? 0}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Valid DAG: {graph?.analysis.isValidDag ? 'Yes (Acyclic)' : 'Cycle Detected'}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Pending Human Review</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
              {graph?.analysis.totalPendingEdges ?? 0}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Isolated from active learning paths until approved
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('skills')}
            className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-left hover:border-blue-500 cursor-pointer space-y-2"
          >
            <Layers className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Open Skill Explorer
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Inspect rotating equipment definitions, aliases, prerequisites, and lessons.
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400">
              Launch <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('nlp')}
            className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-left hover:border-blue-500 cursor-pointer space-y-2"
          >
            <FileSearch className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Open AI Skill Extraction
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Paste resumes or maintenance logs to extract normalized ESCO/O*NET skills.
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400">
              Launch <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('graph')}
            className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-left hover:border-blue-500 cursor-pointer space-y-2"
          >
            <GitBranch className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Open Dependency Graph
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Inspect the interactive DAG, cycle check, and pending relationship review queue.
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400">
              Launch <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>
        </div>
      </div>
    );
  }

  if (memberNumber === 2) {
    return (
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400">
            <ClipboardCheck className="w-4 h-4" />
            <span>Module 02 · Member 2 Integration</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Member 2 · Learner Profiling, Diagnostic Assessment &amp; Skill Gap Engine
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Captures 1–5 scale self-ratings, grades domain diagnostic quizzes (65% quiz + 35% self-rating), and calculates weighted career readiness.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Active Learner</p>
            <p className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">
              {learner?.name || 'Not selected'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {learner?.skills.length ?? 0} recorded competencies
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Career Readiness Score</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-blue-700 dark:text-blue-400 mt-1">
              {gapReport ? `${gapReport.readinessScore}%` : '—'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {gapReport?.careerGoalTitle || 'Target role'}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Weighted Gap Index</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
              {gapReport ? `${gapReport.overallGapScore} / ${gapReport.maxPossibleGapScore}` : '—'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Acquired: {gapReport?.acquiredCount ?? 0} · Missing: {gapReport?.missingCount ?? 0}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-left hover:border-blue-500 cursor-pointer space-y-2"
          >
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Learner Profile &amp; Skills
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Edit career target, weekly capacity, and 1–5 skill ratings.
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400">
              Open <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('assessment')}
            className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-left hover:border-blue-500 cursor-pointer space-y-2"
          >
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Diagnostic Skill Quiz
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Run objective MCQ assessment and verify proficiency blending.
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400">
              Open <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('gaps')}
            className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-left hover:border-blue-500 cursor-pointer space-y-2"
          >
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Skill Gap Matrix &amp; Analytics
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Inspect Current vs Required table, weighted gaps, and status badges.
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400">
              Open <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400">
          <Map className="w-4 h-4" />
          <span>Module 03 · Member 3 Integration</span>
        </div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Member 3 · Topological Learning Path &amp; TF-IDF Course Recommender
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Combines Member 1&apos;s approved DAG with Member 2&apos;s weighted gaps to generate a prerequisite-ordered roadmap and TF-IDF cosine course matches.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Roadmap Stages</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {roadmap?.stages.length ?? 0}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Valid Topological Order: {roadmap?.isValidTopologicalOrder ? 'Yes' : 'Blocked'}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Estimated Effort</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-blue-700 dark:text-blue-400 mt-1">
            {roadmap ? `${roadmap.totalEstimatedHours} hrs` : '—'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {roadmap ? `${roadmap.totalEstimatedWeeks} weeks at current pace` : ''}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Roadmap Completion</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {roadmap ? `${roadmap.completionPercentage}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Persisted across sessions
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('roadmap')}
          className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-left hover:border-blue-500 cursor-pointer space-y-2"
        >
          <Map className="w-5 h-5 text-blue-700 dark:text-blue-400" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            My Learning Roadmap
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Inspect ordered stages, prerequisite locks, and update stage completion.
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400">
            Launch <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('courses')}
          className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-left hover:border-blue-500 cursor-pointer space-y-2"
        >
          <Cpu className="w-5 h-5 text-blue-700 dark:text-blue-400" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            TF-IDF Course Recommender
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Query curated courses with transparent cosine similarity scores.
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400">
            Launch <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('my-courses')}
          className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-left hover:border-blue-500 cursor-pointer space-y-2"
        >
          <Layers className="w-5 h-5 text-blue-700 dark:text-blue-400" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Interactive Learning Modules
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Complete hands-on rotating equipment lessons and earn verified XP.
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400">
            Launch <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>
      </div>
    </div>
  );
};
