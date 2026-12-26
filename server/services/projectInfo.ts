import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { getAssessments, getCareers, getCourses, getRelationships, getSkills } from '../store.ts';
import { analyzeDependencyGraph } from './member1.ts';

const execFileAsync = promisify(execFile);

export interface ModuleStatusEntry {
  module: string;
  responsibility: string;
  implementationState:
    | 'Implemented and tested'
    | 'Implemented but not fully tested'
    | 'Pending human review'
    | 'Planned but not implemented';
  details: string;
  sourceFiles: string[];
}

export function getProjectOverview() {
  const skills = getSkills();
  const relationships = getRelationships();
  const careers = getCareers();
  const courses = getCourses();
  const assessments = getAssessments();
  const graph = analyzeDependencyGraph();

  const modules: ModuleStatusEntry[] = [
    {
      module: 'Member 1 · Skill Knowledge Base & NLP Extraction',
      responsibility:
        'Curate multi-career skill datasets, extract skills from unstructured text, and govern prerequisite relationships.',
      implementationState: 'Implemented and tested',
      details:
        `Implemented in TypeScript with exact/alias/token-overlap NLP matching across ${skills.length} structured skills spanning Rotating Equipment, AI/ML, Data, Software/Web, and Cloud/Security. Note: uses deterministic TypeScript NLP matching rather than a Python spaCy neural pipeline.`,
      sourceFiles: ['server/services/member1.ts', 'server/data/skills.json'],
    },
    {
      module: 'Member 1 · Dependency Graph & Cycle/DAG Validation',
      responsibility:
        'Build directed Prerequisite -> Dependent graph, detect cycles, classify nodes, and compute topological order.',
      implementationState: 'Implemented and tested',
      details:
        `3-color DFS cycle detection and Kahn topological sorting verified by unit tests across ${graph.approvedEdges.length} approved edges.`,
      sourceFiles: ['server/services/member1.ts', 'server/data/relationships.json'],
    },
    {
      module: 'Member 1 · Candidate Prerequisite Edges',
      responsibility:
        'Human-in-the-loop review of proposed skill prerequisite relationships.',
      implementationState: 'Pending human review',
      details: `${graph.pendingEdges.length} proposed edges remain isolated for SME approval before entering topological path generation.`,
      sourceFiles: ['server/data/relationships.json', 'src/pages/DependencyGraphPage.tsx'],
    },
    {
      module: 'Member 2 · Learner Profiling, Evidence Scoring & Gap Analysis',
      responsibility:
        'Authenticate roles (student/professor/admin), capture evidence-tagged skills, run multi-type diagnostics, and compute weighted gaps.',
      implementationState: 'Implemented and tested',
      details:
        `Distinguishes Not assessed vs Self-reported vs Quiz/Project/Certificate-verified evidence across ${careers.length} career tracks and ${assessments.length} diagnostic questions with rubric caps.`,
      sourceFiles: ['server/services/auth.ts', 'server/services/member2.ts', 'server/data/assessments.json'],
    },
    {
      module: 'Member 3 · Adaptive Learning Path & TF-IDF Recommendations',
      responsibility:
        'Skip acquired skills, recommend assessments for unassessed root skills, order prerequisites topologically, and rank offline courses.',
      implementationState: 'Implemented and tested',
      details:
        `Preserves completed roadmap stages across recalculations, outputs diff summaries, and ranks ${courses.length} curated courses with zero fabricated URLs.`,
      sourceFiles: ['server/services/member3.ts', 'server/data/courses.json'],
    },
    {
      module: 'Dataset Explorer, Admin Governance & Activity Audit Trail',
      responsibility:
        'Inspect curated datasets, manage RBAC user roles, add/edit skills, career templates & verified courses, and log system activity.',
      implementationState: 'Implemented and tested',
      details:
        'Sanitized dataset catalog previews, server-enforced Admin role controls, and real-time notification/activity logs.',
      sourceFiles: ['server/services/datasets.ts', 'server/services/activity.ts'],
    },
    {
      module: 'Project Knowledge Assistant',
      responsibility:
        'Answer questions strictly from project documentation, algorithms, and dataset metadata with follow-up context.',
      implementationState: 'Implemented and tested',
      details:
        'Retrieval-grounded Q&A service citing source files + verbatim excerpts and explicitly refusing unsupported claims.',
      sourceFiles: ['server/services/assistant.ts', 'src/pages/AssistantPage.tsx'],
    },
    {
      module: 'Live External Course API & Relational DB Persistence',
      responsibility:
        'Live Coursera API discovery and PostgreSQL/SQLite persistence across container restarts.',
      implementationState: 'Planned but not implemented',
      details:
        'Currently uses curated offline JSON datasets in server/data/ with zero fabricated external URLs.',
      sourceFiles: ['server/store.ts', 'server/data/courses.json'],
    },
  ];

  return {
    provenanceNote:
      'Initial GitHub import contained only /temp/temp. All modules, multi-career datasets, tests, and adaptive learning UI views were built cleanly in TypeScript/Node.js following the project specification.',
    datasets: {
      skillsCount: skills.length,
      approvedRelationshipsCount: graph.approvedEdges.length,
      pendingRelationshipsCount: graph.pendingEdges.length,
      careersCount: careers.length,
      assessmentQuestionsCount: assessments.length,
      coursesCount: courses.length,
    },
    algorithms: [
      {
        module: 'Member 1',
        name: '3-Tier NLP Skill Extractor',
        summary:
          'Normalizes input text and scores Exact Name matches (0.98), Alias matches (0.89), and Stop-word-filtered Token Overlaps (>=2 shared tokens, up to 0.84).',
      },
      {
        module: 'Member 1',
        name: '3-Color DFS Cycle Detection & Kahn Topological Sort',
        summary:
          'Validates that approved Prerequisite -> Dependent edges form a DAG before computing topological order; surfaces exact cycle paths if a cycle is introduced.',
      },
      {
        module: 'Member 2',
        name: 'Evidence-Aware Proficiency & Weighted Gap Scoring',
        summary:
          'Separates Not assessed from verified/self-reported proficiency, caps single-item quiz scores, and computes Weighted Gap = max(0, Required - Current) * Weight plus nextRecommendedStep.',
      },
      {
        module: 'Member 3',
        name: 'Adaptive Topological Roadmap & TF-IDF Cosine Ranking',
        summary:
          'Skips acquired skills, flags unblocked unassessed skills for diagnostic check first, sorts unmet prerequisites topologically, preserves progress with diff summaries, and ranks offline courses via TF-IDF.',
      },
    ],
    modules,
    limitations: [
      'Rule/alias/token NLP matching is used instead of a Python spaCy neural NER pipeline.',
      'Local JSON files in server/data/ store learners, careers, and edge reviews instead of a relational database.',
      `Course catalog is an offline curated dataset (${courses.length} records) without live external API discovery.`,
      `Diagnostic question bank contains ${assessments.length} multi-type items across ${skills.length} knowledge-base skills.`,
    ],
    futureImprovements: [
      'Integrate PostgreSQL/SQLite persistence for multi-user concurrency.',
      'Add spaCy / transformer embedding extraction via a Python microservice.',
      'Expand SME-reviewed prerequisite edges and practical project rubrics across additional engineering domains.',
    ],
  };
}

export async function runLiveTestSuite(): Promise<{
  passed: boolean;
  exitCode: number;
  executedAt: string;
  command: string;
  rawOutput: string;
  summary: { total: number; passedCount: number; failedCount: number };
}> {
  const command = 'npx tsx --test server/tests/modules.test.ts';
  try {
    const { stdout, stderr } = await execFileAsync(
      process.execPath,
      ['node_modules/tsx/dist/cli.mjs', '--test', 'server/tests/modules.test.ts'],
      { cwd: process.cwd(), timeout: 15000 },
    );
    const combined = `${stdout}\n${stderr}`.trim();
    const totalMatch = combined.match(/# tests (\d+)/);
    const passMatch = combined.match(/# pass (\d+)/);
    const failMatch = combined.match(/# fail (\d+)/);
    return {
      passed: true,
      exitCode: 0,
      executedAt: new Date().toISOString(),
      command,
      rawOutput: combined,
      summary: {
        total: totalMatch ? Number(totalMatch[1]) : 0,
        passedCount: passMatch ? Number(passMatch[1]) : 0,
        failedCount: failMatch ? Number(failMatch[1]) : 0,
      },
    };
  } catch (err: unknown) {
    const execErr = err as { code?: number; stdout?: string; stderr?: string; message?: string };
    const combined = `${execErr.stdout || ''}\n${execErr.stderr || execErr.message || ''}`.trim();
    const totalMatch = combined.match(/# tests (\d+)/);
    const passMatch = combined.match(/# pass (\d+)/);
    const failMatch = combined.match(/# fail (\d+)/);
    return {
      passed: false,
      exitCode: typeof execErr.code === 'number' ? execErr.code : 1,
      executedAt: new Date().toISOString(),
      command,
      rawOutput: combined,
      summary: {
        total: totalMatch ? Number(totalMatch[1]) : 0,
        passedCount: passMatch ? Number(passMatch[1]) : 0,
        failedCount: failMatch ? Number(failMatch[1]) : 1,
      },
    };
  }
}
