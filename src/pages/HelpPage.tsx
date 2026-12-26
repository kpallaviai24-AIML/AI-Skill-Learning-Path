import React from 'react';
import { HelpCircle, BookOpen, ShieldCheck, Compass, Briefcase, MessageSquare } from 'lucide-react';
import type { PageId } from '../types';

interface HelpPageProps {
  onNavigate: (page: PageId) => void;
}

export const HelpPage: React.FC<HelpPageProps> = ({ onNavigate }) => {
  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400">
          <HelpCircle className="w-4 h-4" />
          <span>SkillPath AI User Guide &amp; Project Documentation</span>
        </div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Help &amp; System Walkthrough
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          How to use the learning workspace, Member 1–3 skill intelligence pipeline, Placement Prep, and Professor Evaluation tools.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <Compass className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h2 className="text-base font-semibold">1. Learner Workflow (5 Steps)</h2>
          </div>
          <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-2 list-decimal list-inside leading-relaxed">
            <li>Configure your target career role, weekly hours, and self-ratings in My Profile.</li>
            <li>Complete the Diagnostic Quiz so objective quiz scores (65%) blend with self-ratings (35%).</li>
            <li>Inspect Skill Gap Analysis to review Missing, Needs Improvement, and Acquired skills.</li>
            <li>Follow My Learning Roadmap ordered topologically by the approved prerequisite DAG.</li>
            <li>Complete Learning Modules, Assignments, and Daily Challenges to earn idempotent XP.</li>
          </ol>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <BookOpen className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-base font-semibold">2. 5-Level Proficiency Scale</h2>
          </div>
          <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
            <li><span className="font-mono font-semibold">1</span> — No prior knowledge</li>
            <li><span className="font-mono font-semibold">2</span> — Beginner (basic terminology &amp; safety)</li>
            <li><span className="font-mono font-semibold">3</span> — Intermediate (standard tasks &amp; diagnostics)</li>
            <li><span className="font-mono font-semibold">4</span> — Advanced (complex field fault isolation)</li>
            <li><span className="font-mono font-semibold">5</span> — Expert (reliability programs &amp; overhauls)</li>
          </ul>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <Briefcase className="w-4 h-4 text-violet-700 dark:text-violet-400" />
            <h2 className="text-base font-semibold">3. Placement Preparation</h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Placement Prep generates Quantitative Engineering Aptitude, Technical Screening Rounds, and Rubric-Graded Mock Interviews tailored to your rotating-equipment career target and active skill gaps.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('placement-prep')}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Open Placement Prep →
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <ShieldCheck className="w-4 h-4 text-amber-600" />
            <h2 className="text-base font-semibold">4. Need Project Explanations?</h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Ask the grounded Project Knowledge Assistant about ESCO/O*NET datasets, DAG cycle detection, Kahn topological sorting, or project limitations.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Project Assistant
            </button>
            <button
              type="button"
              onClick={() => onNavigate('algorithms')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Algorithm Centre →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
