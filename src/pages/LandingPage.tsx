import React from 'react';
import { ArrowRight, GitBranch, Layers, Compass } from 'lucide-react';
import type { PageId } from '../types';

interface LandingPageProps {
  onNavigate: (page: PageId) => void;
  totalSkills: number;
  totalApprovedEdges: number;
  careerCount: number;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onNavigate,
  totalSkills,
  totalApprovedEdges,
  careerCount,
}) => {
  return (
    <div className="space-y-10">
      {/* Hero Split */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-8 lg:p-12 flex flex-col justify-between space-y-8">
            <div className="space-y-4">
              <p className="text-xs font-medium text-blue-700 tracking-wide">
                Skill Dependency Intelligence · Rotating Equipment Maintenance &amp; Industrial Analytics
              </p>
              <h1 className="text-3xl lg:text-4xl font-bold text-slate-900 tracking-tight leading-tight text-balance max-w-2xl">
                AI Skill Dependency &amp; Personalised Learning Path Generator
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
                Map industry skill prerequisites as a validated directed acyclic graph, diagnose
                individual proficiency gaps, and sequence personalised learning stages backed by
                offline course similarity ranking.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Get Started
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('graph')}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-white text-slate-800 border border-slate-300 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Explore Dependency Graph
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-slate-100 border-t lg:border-t-0 lg:border-l border-slate-200 relative min-h-[260px]">
            <img
              src="/src/assets/images/hero_rotating_equipment_1796307371809.jpg"
              alt="Cutaway technical illustration of an industrial centrifugal pump and rotating shaft assembly"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/75 via-slate-950/30 to-transparent p-4">
              <p className="text-xs text-slate-100 font-medium">
                Primary Domain: Rotating Equipment Maintenance (5 Core Competencies)
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Proof / Dataset Metrics Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Structured Knowledge Base</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {totalSkills} Skills
          </p>
          <p className="mt-1 text-xs text-slate-600">
            ESCO, O*NET &amp; curriculum-mapped competencies
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Validated Prerequisite Graph</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {totalApprovedEdges} Approved Edges
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Pending links isolated for human review
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Supported Career Tracks</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {careerCount} Roles
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Maintenance Technician, Reliability &amp; Predictive Analytics
          </p>
        </div>
      </section>

      {/* Three Modules Overview */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Integrated Three-Module Pipeline</h2>
          <p className="text-sm text-slate-600 mt-1">
            Each stage feeds real structured outputs directly into the next module.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
                <GitBranch className="w-4 h-4" />
              </div>
              <p className="text-xs font-medium text-slate-500">Module 01 · Member 1</p>
              <h3 className="text-lg font-semibold text-slate-900">
                Skill Extraction &amp; Dependency Graph
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Extracts domain competencies from job descriptions using phrase and alias matching,
                and validates prerequisite DAGs with cycle detection and topological analysis.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('nlp')}
              className="text-sm font-medium text-blue-700 hover:text-blue-900 inline-flex items-center gap-1 cursor-pointer self-start"
            >
              Open NLP Extractor <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
                <Layers className="w-4 h-4" />
              </div>
              <p className="text-xs font-medium text-slate-500">Module 02 · Member 2</p>
              <h3 className="text-lg font-semibold text-slate-900">
                Learner Profiling &amp; Skill Gap Analysis
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Captures learner goals, weekly study capacity, self-ratings (1–5 scale), and
                diagnostic quiz scores to compute weighted skill gaps and readiness.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('gaps')}
              className="text-sm font-medium text-blue-700 hover:text-blue-900 inline-flex items-center gap-1 cursor-pointer self-start"
            >
              Inspect Skill Gaps <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
                <Compass className="w-4 h-4" />
              </div>
              <p className="text-xs font-medium text-slate-500">Module 03 · Member 3</p>
              <h3 className="text-lg font-semibold text-slate-900">
                Personalised Learning Path &amp; Courses
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Orders missing and insufficient skills along valid topological prerequisites and
                matches dataset-based courses using TF-IDF cosine similarity.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('roadmap')}
              className="text-sm font-medium text-blue-700 hover:text-blue-900 inline-flex items-center gap-1 cursor-pointer self-start"
            >
              View Learning Roadmap <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
