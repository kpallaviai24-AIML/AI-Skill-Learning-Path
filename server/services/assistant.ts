import { getAssessments, getCareers, getCourses, getRelationships, getSkills } from '../store.ts';
import type { AssistantCitation, AssistantResponse } from '../types.ts';

interface KnowledgeDoc {
  id: string;
  section: string;
  sourceFile: string;
  keywords: string[];
  content: string;
}

const SUGGESTED_QUESTIONS = [
  'Explain the complete project architecture.',
  'What is the role of Member 1?',
  'What is the role of Member 2?',
  'What is the role of Member 3?',
  'How many records are available in each dataset?',
  'What is the difference between a prerequisite and a related skill?',
  'How is skill proficiency calculated?',
  'How does the system identify skill gaps?',
  'Why is topological sorting used?',
  'How are courses recommended?',
  'What happens if the dependency graph contains a cycle?',
  'What are the limitations of the current implementation?',
];

function buildKnowledgeBase(): KnowledgeDoc[] {
  const skills = getSkills();
  const rels = getRelationships();
  const careers = getCareers();
  const courses = getCourses();
  const questions = getAssessments();

  const approvedCount = rels.filter((r) => r.status === 'approved').length;
  const pendingCount = rels.filter((r) => r.status === 'pending').length;

  return [
    {
      id: 'doc_objective',
      section: '1. Project Objective & Scope',
      sourceFile: 'README.md / server/data/careers.json',
      keywords: ['objective', 'goal', 'purpose', 'project', 'overview', 'rotating', 'equipment', 'aim', 'architecture'],
      content: `The AI Skill Dependency & Personalised Learning Path Generator combines three integrated backend modules in Express/TypeScript over JSON data stores: Member 1 (skill knowledge base, NLP skill extraction, and DAG dependency graph), Member 2 (RBAC learner profiling, diagnostic assessments, proficiency scoring, and weighted skill gaps), and Member 3 (prerequisite-aware topological learning paths and TF-IDF course recommendations) across ${careers.length} career tracks.`,
    },
    {
      id: 'doc_datasets_counts',
      section: 'Dataset Inventory & Record Counts',
      sourceFile: 'server/data/*.json',
      keywords: ['dataset', 'datasets', 'records', 'many', 'esco', 'onet', 'o*net', 'source', 'count', 'csv', 'json'],
      content: `Actual JSON dataset record counts in server/data/: skills.json (${skills.length} standardized skills mapped to ESCO/O*NET references), relationships.json (${approvedCount} approved prerequisite edges and ${pendingCount} pending review edges), careers.json (${careers.length} weighted career targets), assessments.json (${questions.length} diagnostic quiz questions), and courses.json (${courses.length} offline curated course records).`,
    },
    {
      id: 'doc_nlp',
      section: 'Member 1: NLP-Based Skill Extraction',
      sourceFile: 'server/services/member1.ts',
      keywords: ['nlp', 'extract', 'extraction', 'text', 'phrase', 'alias', 'spacy', 'matching', 'unstructured'],
      content: `Member 1 (extractSkillsFromText in server/services/member1.ts) normalizes input job or equipment text and matches skills in three tiers: exact skill name match (0.98 confidence), alias phrase match (0.89), and stop-word-filtered domain token overlap (>=2 shared tokens, up to 0.84). Note: this Node.js runtime executes deterministic TypeScript NLP matching rather than a Python spaCy neural pipeline.`,
    },
    {
      id: 'doc_prereq_vs_related',
      section: 'Prerequisite vs. Related Skill Distinction',
      sourceFile: 'server/services/member1.ts / server/data/relationships.json',
      keywords: ['difference', 'prerequisite', 'related', 'pending', 'approved', 'dependency', 'graph'],
      content: `A related skill shares domain or co-occurrence context, whereas a prerequisite edge (Prerequisite -> Dependent) asserts that mastering the source skill is required before learning the target skill. In relationships.json, only the ${approvedCount} human-approved prerequisite edges participate in DAG validation and topological sorting; the ${pendingCount} proposed edges remain isolated as 'pending' until explicitly approved.`,
    },
    {
      id: 'doc_dag',
      section: 'Graph Theory: DAG Validation & Cycle Handling',
      sourceFile: 'server/services/member1.ts',
      keywords: ['dag', 'directed', 'acyclic', 'cycle', 'dfs', 'loop', 'valid', 'happens'],
      content: `A DAG (Directed Acyclic Graph) contains directed prerequisite edges with zero circular loops. analyzeDependencyGraph in server/services/member1.ts runs 3-color Depth-First Search (DFS) cycle detection. If a cycle is introduced among approved edges, the system sets isValidDag: false, surfaces the exact cyclePath, and blocks topological roadmap generation with a clear warning instead of producing an invalid order.`,
    },
    {
      id: 'doc_member1',
      section: 'Member 1 Technical Responsibilities',
      sourceFile: 'server/services/member1.ts',
      keywords: ['member 1', 'member1', 'module 1', 'role of member 1'],
      content: `Member 1 is responsible for the Skill Knowledge Base (${skills.length} skills), NLP skill extraction from unstructured text, prerequisite edge governance (approved vs. pending vs. rejected), 3-color DFS cycle detection, foundational/advanced/isolated node classification, and Kahn topological sorting.`,
    },
    {
      id: 'doc_member2_prof',
      section: 'Member 2: Proficiency Calculation & Evidence',
      sourceFile: 'server/services/member2.ts / server/data/assessments.json',
      keywords: ['member 2', 'member2', 'proficiency', 'calculate', 'calculated', 'score', 'assessment', 'quiz', 'scale', 'role of member 2', 'evidence'],
      content: `Member 2 manages learner profiles, 1–5 self-ratings, project/certificate evidence, and ${questions.length} multi-type diagnostic assessment questions (MCQ, multi-select, true/false, short answer). Quiz scores map onto 1–5 with single-item rubric caps, computing effective proficiency by blending self-rating (35%) with quiz evidence (65%). Skills never checked are labeled 'Not assessed' rather than falsely failed.`,
    },
    {
      id: 'doc_gap',
      section: 'Member 2: Weighted Skill Gap Analysis',
      sourceFile: 'server/services/member2.ts / server/data/careers.json',
      keywords: ['gap', 'gaps', 'missing', 'insufficient', 'needs improvement', 'acquired', 'readiness', 'weight', 'weighted', 'identify', 'not assessed'],
      content: `analyzeSkillGaps (server/services/member2.ts) compares a learner's effectiveLevel against each target career skill's requiredLevel, weight, and requirementType (required/recommended/optional). Skills are classified as Not Assessed, Missing, Needs Improvement, or Acquired. Weighted Gap = max(0, Required - Current) * Weight, and nextRecommendedStep advises assessing unblocked unassessed skills before forcing foundational coursework.`,
    },
    {
      id: 'doc_member3_path',
      section: 'Member 3: Prerequisite-Aware Learning Path & Topological Sort',
      sourceFile: 'server/services/member3.ts',
      keywords: ['member 3', 'member3', 'learning path', 'roadmap', 'sequence', 'topological', 'sort', 'kahn', 'role of member 3'],
      content: `Member 3 (generateLearningPath in server/services/member3.ts) collects Missing and Needs Improvement skills from Member 2, walks upstream along Member 1's approved prerequisite DAG to include any unmastered prerequisites, and runs Kahn's topological sort (breaking ties by foundational role and higher weightedGap) so prerequisites always precede dependent skills.`,
    },
    {
      id: 'doc_courses',
      section: 'Member 3: TF-IDF & Cosine Similarity Course Recommendations',
      sourceFile: 'server/services/member3.ts / server/data/courses.json',
      keywords: ['course', 'courses', 'recommend', 'recommendation', 'recommended', 'tfidf', 'tf-idf', 'cosine', 'similarity', 'url'],
      content: `recommendCourses (server/services/member3.ts) builds TF-IDF vectors across ${courses.length} offline records in courses.json (title, description, tags, covered skills) and computes cosine similarity against the skill query, adding a +0.35 direct skill-coverage boost and +0.08 difficulty alignment boost. External live URLs are intentionally null and recommendations are labeled dataset-based.`,
    },
    {
      id: 'doc_integration',
      section: 'Three-Module Integration & Shared Identifiers',
      sourceFile: 'server.ts / server/types.ts',
      keywords: ['communicate', 'integrated', 'integration', 'workflow', 'pipeline', 'modules', 'connect'],
      content: `All three modules share canonical skill IDs (e.g., rem_equip_id, rem_parts_ops, rem_abnormal_perf, rem_troubleshooting, rem_maintenance) defined in server/types.ts and server/data/skills.json. server.ts orchestrates Member 1 (validated skill catalog & approved DAG) -> Member 2 (proficiency & SkillGapReport) -> Member 3 (topological RoadmapStages & TF-IDF course matches).`,
    },
    {
      id: 'doc_auth_rbac',
      section: 'Authentication, Password Reset & Role-Based Access Control',
      sourceFile: 'server/services/auth.ts / server.ts',
      keywords: ['auth', 'login', 'register', 'role', 'roles', 'rbac', 'professor', 'admin', 'student', 'password', 'reset'],
      content: `server/services/auth.ts hashes passwords with 16-byte random salts + scryptSync, issues HMAC-SHA256 bearer tokens, and provides 15-minute single-use password reset tokens. server.ts enforces server-side RBAC for student, professor, and admin roles (401 when unauthenticated, 403 when lacking role permission).`,
    },
    {
      id: 'doc_testing',
      section: 'Automated Testing & Verification',
      sourceFile: 'server/tests/modules.test.ts',
      keywords: ['test', 'testing', 'tests', 'results', 'passed', 'unit', 'integration', 'incomplete'],
      content: `Automated tests reside in server/tests/modules.test.ts (executed via npx tsx --test server/tests/modules.test.ts) covering Member 1 KB/NLP/DAG cycle detection, Member 2/3 end-to-end assessment/gap/roadmap/TF-IDF/progress, RBAC & password reset, and Assistant grounding. Professors can execute the live test suite directly from the Testing & Evaluation Centre.`,
    },
    {
      id: 'doc_limitations',
      section: 'Known Limitations & Implementation Boundaries',
      sourceFile: 'README.md / server/services/projectInfo.ts',
      keywords: ['limitation', 'limitations', 'future', 'missing', 'incomplete', 'spacy', 'sqlite', 'database'],
      content: `Current limitations: (1) Imported repo contained only /temp/temp, so modules were built natively in TypeScript/Node.js instead of Python/FastAPI/spaCy. (2) NLP uses deterministic exact/alias/token matching rather than neural NER. (3) Storage uses local JSON files in server/data/ rather than PostgreSQL/SQLite. (4) Course catalog has ${courses.length} offline records with no live Coursera API connection; external LLM keys are not required or configured for this assistant.`,
    },
  ];
}

const STOP = new Set([
  'the', 'is', 'are', 'a', 'an', 'of', 'to', 'in', 'for', 'on', 'and', 'or', 'do', 'does',
  'what', 'why', 'how', 'when', 'where', 'which', 'we', 'this', 'that', 'all', 'use', 'used',
  'about', 'tell', 'me', 'explain', 'can', 'you', 'with', 'from', 'it', 'be', 'there', 'each',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9*]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP.has(t));
}

export function askProjectAssistant(
  question: string,
  history?: Array<{ role: 'user' | 'assistant'; text: string }>,
): AssistantResponse {
  const qClean = question.trim();
  if (!qClean) {
    return {
      answer: 'Please enter a question about the project architecture, modules, datasets, or algorithms.',
      grounded: false,
      citations: [],
      suggestedQuestions: SUGGESTED_QUESTIONS.slice(0, 6),
    };
  }

  const docs = buildKnowledgeBase();
  const qTokens = tokenize(qClean);
  const qLower = qClean.toLowerCase();

  // Follow-up context support: if the question is brief/ambiguous (e.g., "how does that work?" or "give limitations"),
  // augment token matching lightly with the last user turn when needed.
  const prevUserMsg = [...(history || [])]
    .reverse()
    .find((m) => m.role === 'user' && m.text.trim().toLowerCase() !== qLower);
  const isFollowUp = qTokens.length <= 4 && /\b(it|that|this|they|more|example|details)\b/i.test(qLower);
  const effectiveTokens = isFollowUp && prevUserMsg
    ? [...qTokens, ...tokenize(prevUserMsg.text)]
    : qTokens;

  const scored = docs.map((doc) => {
    let score = 0;
    const docTokens = new Set([
      ...tokenize(doc.section),
      ...tokenize(doc.content),
      ...doc.keywords.flatMap((k) => tokenize(k)),
    ]);

    for (const tok of effectiveTokens) {
      if (doc.keywords.some((k) => k.includes(tok) || tok.includes(k))) score += 3;
      else if (docTokens.has(tok)) score += 1;
    }

    for (const kw of doc.keywords) {
      if (qLower.includes(kw)) score += 2.5;
    }

    return { doc, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.filter((s) => s.score >= 3).slice(0, 2);

  if (top.length === 0) {
    return {
      answer:
        'That topic is not documented or not yet implemented in the current project files. Note: this Project Assistant uses local retrieval over indexed project source files and documentation (no external LLM API key is configured).',
      grounded: false,
      citations: [
        {
          section: 'Project Scope Boundary',
          sourceFile: 'README.md',
          excerpt: 'Retrieval answers are restricted to implemented Member 1–3 modules, datasets, and test suites.',
        },
      ],
      suggestedQuestions: SUGGESTED_QUESTIONS.slice(0, 6),
    };
  }

  const answer = top.map((item) => item.doc.content).join('\n\n');
  const citations: AssistantCitation[] = top.map((item) => ({
    section: item.doc.section,
    sourceFile: item.doc.sourceFile,
    excerpt: item.doc.content,
  }));

  return {
    answer,
    grounded: true,
    citations,
    suggestedQuestions: SUGGESTED_QUESTIONS.filter(
      (sq) => sq.toLowerCase() !== qLower,
    ).slice(0, 5),
  };
}
