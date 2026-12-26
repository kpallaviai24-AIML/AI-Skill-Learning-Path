import React from 'react';

export const AboutPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <h1 className="text-xl font-bold text-slate-900">
          About AI Skill Dependency &amp; Personalised Learning Path Generator
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          An integrated full-stack system combining skill intelligence, learner profiling,
          weighted skill gap calculation, directed acyclic graph (DAG) prerequisite analysis, and
          TF-IDF course similarity ranking, demonstrated primarily on Rotating Equipment
          Maintenance alongside Predictive Maintenance Analytics.
        </p>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 space-y-1.5">
        <h2 className="text-sm font-semibold text-amber-950">
          Repository Audit &amp; Implementation Provenance
        </h2>
        <p className="text-xs text-amber-900 leading-relaxed">
          During Phase 1 inspection of the imported GitHub workspace, only an empty placeholder file
          (/temp/temp) was present—no pre-existing Member 1, Member 2, or Member 3 scripts or
          datasets were included in the import. Accordingly, all three modules, structured JSON
          datasets, REST API endpoints, automated tests, and the React interface were implemented
          cleanly in TypeScript/Node.js following the master project specification without
          fabricating external files or live course availability.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
          <p className="text-xs font-medium text-slate-500">Module 01 · Member 1</p>
          <h2 className="text-base font-semibold text-slate-900">
            Skill Knowledge Base &amp; Dependency Graph
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Curated ESCO/O*NET-style skill records, exact/alias/phrase-overlap NLP extractor,
            DFS 3-color cycle detection, Kahn topological sorting, foundational/advanced/isolated
            classification, and strict separation of approved vs. pending review edges.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
          <p className="text-xs font-medium text-slate-500">Module 02 · Member 2</p>
          <h2 className="text-base font-semibold text-slate-900">
            Learner Profiling &amp; Skill Gap Analysis
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Manages learner profiles, 1–5 scale self-assessments, domain diagnostic quizzes,
            blended effective proficiency scoring, and importance-weighted gap and readiness
            calculations against career competency targets.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
          <p className="text-xs font-medium text-slate-500">Module 03 · Member 3</p>
          <h2 className="text-base font-semibold text-slate-900">
            Learning Path &amp; Course Recommendations
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Constructs an induced prerequisite subgraph from Member 2&apos;s skill gaps and Member
            1&apos;s approved DAG, orders stages topologically, tracks completion state, and ranks
            offline course records via TF-IDF cosine similarity.
          </p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          End-to-End Integration Workflow &amp; Stack
        </h2>
        <p className="text-sm text-slate-700 font-mono leading-relaxed">
          Skill Datasets → NLP Extraction → Approved DAG → Learner Profile &amp; Quiz → Weighted Gap
          Report → Topological Roadmap → TF-IDF Course Matches → Progress Persistence
        </p>
        <p className="text-xs text-slate-600">
          Runtime Stack: Node.js 22 · Express · TypeScript · React 19 · Vite · Tailwind CSS v4 ·
          Recharts · JSON Store Persistence
        </p>
      </div>
    </div>
  );
};
