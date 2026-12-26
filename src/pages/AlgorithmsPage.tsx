import React from 'react';
import { Cpu, ArrowRight } from 'lucide-react';
import type { PageId } from '../types';

interface AlgorithmsPageProps {
  onNavigate: (page: PageId) => void;
}

interface AlgorithmSpec {
  module: string;
  name: string;
  sourceFile: string;
  purpose: string;
  inputs: string;
  steps: string[];
  outputs: string;
  whyChosen: string;
  limitations: string;
  example: string;
  tryPage: PageId;
  tryLabel: string;
}

const ALGORITHMS: AlgorithmSpec[] = [
  {
    module: 'Member 1 · Skill Intelligence',
    name: '3-Tier Deterministic NLP Skill Extractor',
    sourceFile: 'server/services/member1.ts (extractSkillsFromText)',
    purpose:
      'Identify standardized knowledge-base skills from unstructured job descriptions, maintenance logs, or equipment manuals.',
    inputs: 'Unstructured text string + canonical skill catalog (skills.json with aliases).',
    steps: [
      'Normalize input text to lowercase and collapse punctuation while preserving character offsets.',
      'Tier 1 (Exact Match, 0.98 confidence): Scan for exact canonical skill name boundaries.',
      'Tier 2 (Alias Match, 0.89 confidence): Scan curated aliases (e.g., LOTO, root cause analysis, impeller inspection).',
      'Tier 3 (Phrase Overlap, up to 0.84 confidence): Remove stop words and compute domain-token intersection (>= 2 shared tokens).',
    ],
    outputs: 'Deduplicated list of ExtractionMatch records with matchedPhrase, matchType, confidence, and sourceDataset.',
    whyChosen:
      'Transparent, reproducible, zero external model latency in Node.js, and produces exact character spans for highlighting.',
    limitations:
      'Deterministic rule/token matching rather than a Python spaCy neural NER or transformer embedding pipeline; unseen phrasing outside aliases relies on token overlap.',
    example:
      '"Perform LOTO before checking centrifugal pump cavitation" matches Lockout/Tagout Energy Isolation (alias, 89%) and Abnormal Performance Recognition (token overlap).',
    tryPage: 'nlp',
    tryLabel: 'Test NLP Extractor',
  },
  {
    module: 'Member 1 · Graph Theory',
    name: '3-Color DFS Cycle Detection & Kahn Topological Sort',
    sourceFile: 'server/services/member1.ts (analyzeDependencyGraph)',
    purpose:
      'Ensure approved prerequisite edges (Prerequisite -> Dependent) form a valid Directed Acyclic Graph (DAG) and classify skill roles.',
    inputs: 'Filtered skill nodes + only relationships with status === "approved".',
    steps: [
      'Build directed adjacency list and in-degree / out-degree maps exclusively from approved edges (pending edges remain isolated).',
      'Run 3-color Depth-First Search (0 = unvisited, 1 = active recursion stack, 2 = completed) to detect back-edges and reconstruct any exact cyclePath.',
      'If acyclic, run Kahn’s topological sort starting from in-degree 0 nodes (sorted alphabetically for determinism).',
      'Classify each node structurally: Foundational (in=0, out>0), Intermediate (in>0, out>0), Advanced (in>0, out=0), or Isolated (in=0, out=0).',
    ],
    outputs: 'GraphAnalysisResult (isValidDag, cycleDetected, cyclePath, topologicalOrder, node role counts).',
    whyChosen:
      'Prevents impossible circular learning plans (A -> B -> A) and surfaces exact cycle evidence during human-in-the-loop edge review.',
    limitations:
      'Structural degree role reflects graph topology rather than intrinsic cognitive complexity.',
    example:
      'Equipment Identification -> Equipment Parts and Operation -> Abnormal Performance Recognition -> Troubleshooting -> Equipment Maintenance.',
    tryPage: 'graph',
    tryLabel: 'Open Dependency Graph',
  },
  {
    module: 'Member 2 · Learner Modelling',
    name: 'Blended Proficiency Scoring & Weighted Skill Gap Analysis',
    sourceFile: 'server/services/member2.ts (submitAssessment, analyzeSkillGaps)',
    purpose:
      'Combine self-ratings with objective quiz evidence on a 1–5 scale and quantify weighted competency gaps toward a career track.',
    inputs: 'LearnerSkillRecord list, diagnostic quiz answers, and target career requiredSkills (requiredLevel, weight).',
    steps: [
      'Map quiz accuracy per skill onto the 1–5 scale: round(1 + (correct / total) * maxQuestionDifficulty).',
      'Blend self-assessment (35%) and diagnostic quiz score (65%): round((self * 0.35 + assessed * 0.65) * 10) / 10.',
      'Tag every item explicitly as Quiz-assessed, Self-reported, or Not assessed.',
      'Compute Proficiency Gap = max(0, Required - Current), Weighted Gap = Proficiency Gap * Weight, and Readiness % = ((MaxGap - OverallGap) / MaxGap) * 100.',
    ],
    outputs: 'SkillGapReport with per-skill status (Acquired / Needs Improvement / Missing), weighted scores, and explanation strings.',
    whyChosen:
      'Mitigates learner over-confidence bias via quiz weighting while keeping every number explainable and auditable.',
    limitations:
      'Diagnostic accuracy depends on the 15-item domain quiz bank; unassessed skills rely on self-reported ratings.',
    example:
      'If Troubleshooting requires 4.0 (weight 0.95) and effective level is 2.0, Weighted Gap = (4.0 - 2.0) * 0.95 = 1.90.',
    tryPage: 'gaps',
    tryLabel: 'Inspect Skill Gaps',
  },
  {
    module: 'Member 3 · Sequencing',
    name: 'Induced-Subgraph Prerequisite-Aware Topological Roadmap',
    sourceFile: 'server/services/member3.ts (generateLearningPath)',
    purpose:
      'Sequence Missing and Needs Improvement skills so every unmastered prerequisite is learned before its dependent skill.',
    inputs: 'Member 2 SkillGapReport + Member 1 approved DAG + learner hoursPerWeek.',
    steps: [
      'Seed target set with all Missing and Needs Improvement skills for the selected career track.',
      'Walk upstream along approved prerequisite edges to pull in any unmastered prerequisite skills below required proficiency.',
      'Block ordering with an explicit cycleWarning if the approved graph fails DAG validation.',
      'Run Kahn’s topological sort over the induced subgraph, breaking ready-queue ties by structural role (Foundational first) and descending weightedGap.',
    ],
    outputs: 'Ordered RoadmapStages with estimatedHours, estimatedWeeks, learningObjective, priority, and prerequisite check indicators.',
    whyChosen:
      'Guarantees learners are never asked to study Troubleshooting before Equipment Parts and Operation or Abnormal Performance Recognition.',
    limitations:
      'Estimated hours use a deterministic heuristic (ceil(proficiencyGap * 6)) rather than empirical completion telemetry.',
    example:
      'Missing Troubleshooting pulls unmastered Abnormal Performance Recognition and Parts & Operation upstream in strict order.',
    tryPage: 'roadmap',
    tryLabel: 'View Learning Roadmap',
  },
  {
    module: 'Member 3 · Content Retrieval',
    name: 'TF-IDF Vectorization & Cosine Similarity Course Ranker',
    sourceFile: 'server/services/member3.ts (recommendCourses)',
    purpose:
      'Match learner skill gaps and search queries to the most relevant offline curriculum courses.',
    inputs: 'Search query / target skillId, learner proficiency level, and courses.json corpus.',
    steps: [
      'Tokenize course title (double-weighted), description, tags, and covered skill names/aliases after stop-word removal.',
      'Compute Term Frequency (TF) and smooth Inverse Document Frequency: log((N + 1) / (df + 1)) + 1.',
      'Compute cosine similarity between the query TF-IDF vector and each course vector.',
      'Apply a +0.35 boost for direct skillId coverage and +0.08 boost for difficulty alignment with learnerLevel.',
    ],
    outputs: 'Ranked CourseRecommendations (0–100% relevanceScore, matchedTerms, match reason, and offline dataset notice).',
    whyChosen:
      'Deterministic, zero-hallucination ranking over verified offline records without external paid APIs.',
    limitations:
      'Lexical TF-IDF matching over a 10+ record catalog rather than live external Coursera API scraping.',
    example:
      'Querying "cavitation impeller" boosts courses containing centrifugal pump diagnostics and abnormal performance recognition.',
    tryPage: 'courses',
    tryLabel: 'Browse Course Ranker',
  },
];

export const AlgorithmsPage: React.FC<AlgorithmsPageProps> = ({ onNavigate }) => {
  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700">
          <Cpu className="w-3.5 h-3.5" />
          <span>Technical Reference · Member 1, Member 2 &amp; Member 3</span>
        </div>
        <h1 className="text-2xl font-bold text-slate-900">Algorithm Explanation Centre</h1>
        <p className="text-sm text-slate-600 max-w-3xl">
          Complete breakdown of every implemented algorithm—purpose, inputs, step-by-step logic, outputs, engineering rationale, known limitations, and concrete Rotating Equipment Maintenance examples.
        </p>
      </div>

      <div className="space-y-5">
        {ALGORITHMS.map((alg) => (
          <article key={alg.name} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-blue-700">{alg.module}</p>
                <h2 className="text-lg font-bold text-slate-900 mt-0.5">{alg.name}</h2>
                <p className="text-xs font-mono text-slate-500 mt-0.5">{alg.sourceFile}</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(alg.tryPage)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer shrink-0 self-start"
              >
                {alg.tryLabel}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <p className="font-semibold text-slate-900">Purpose</p>
                <p className="text-slate-600 leading-relaxed">{alg.purpose}</p>
                <p className="font-semibold text-slate-900 pt-2">Inputs</p>
                <p className="text-slate-600 leading-relaxed">{alg.inputs}</p>
                <p className="font-semibold text-slate-900 pt-2">Outputs</p>
                <p className="text-slate-600 leading-relaxed">{alg.outputs}</p>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                <p className="font-semibold text-slate-900">Processing Steps</p>
                <ol className="list-decimal list-inside space-y-1 text-slate-600 leading-relaxed">
                  {alg.steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs pt-1">
              <div>
                <p className="font-semibold text-slate-900">Why Used</p>
                <p className="text-slate-600 mt-0.5 leading-relaxed">{alg.whyChosen}</p>
              </div>
              <div>
                <p className="font-semibold text-slate-900">Limitations</p>
                <p className="text-slate-600 mt-0.5 leading-relaxed">{alg.limitations}</p>
              </div>
              <div>
                <p className="font-semibold text-slate-900">Project Example</p>
                <p className="text-slate-600 mt-0.5 leading-relaxed">{alg.example}</p>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
