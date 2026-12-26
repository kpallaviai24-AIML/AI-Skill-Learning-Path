import {
  getAssessments,
  getCareers,
  getCourses,
  getRelationships,
  getSkills,
  saveCourses,
} from '../store.ts';
import type { CourseResource } from '../types.ts';

export interface DatasetDescriptor {
  id: string;
  name: string;
  filename: string;
  source: string;
  format: 'JSON';
  recordCount: number;
  columns: string[];
  processingStatus: string;
  qualityNote: string;
  usedIn: string;
  records: Array<Record<string, unknown>>;
}

export function listDatasets(): DatasetDescriptor[] {
  const skills = getSkills();
  const relationships = getRelationships();
  const careers = getCareers();
  const assessments = getAssessments();
  const courses = getCourses();

  return [
    {
      id: 'skills',
      name: 'Skill Knowledge Base',
      filename: 'server/data/skills.json',
      source: 'ESCO / O*NET / Multi-Career Curriculum References',
      format: 'JSON',
      recordCount: skills.length,
      columns: ['id', 'name', 'domain', 'category', 'sourceDataset', 'aliases', 'relatedOccupations'],
      processingStatus: 'Standardized & Active',
      qualityNote: `Verified unique canonical skill IDs covering ${new Set(skills.map((s) => s.domain)).size} technical domains.`,
      usedIn: 'Member 1 (Explorer, NLP, Graph), Member 2 (Gaps), Member 3 (Roadmap)',
      records: skills as unknown as Array<Record<string, unknown>>,
    },
    {
      id: 'relationships',
      name: 'Skill Prerequisite Relationships',
      filename: 'server/data/relationships.json',
      source: 'Curriculum Evidence & Proposed Co-occurrence Candidates',
      format: 'JSON',
      recordCount: relationships.length,
      columns: ['id', 'sourceId', 'targetId', 'status', 'evidence', 'sourceDataset', 'confidence'],
      processingStatus: `${relationships.filter((r) => r.status === 'approved').length} Approved · ${relationships.filter((r) => r.status === 'pending').length} Pending Review`,
      qualityNote: 'Pending edges are isolated from topological sorting until human approval.',
      usedIn: 'Member 1 (DAG Validation), Member 3 (Prerequisite Sequencing)',
      records: relationships as unknown as Array<Record<string, unknown>>,
    },
    {
      id: 'careers',
      name: 'Target Career Competency Profiles',
      filename: 'server/data/careers.json',
      source: 'Academic Role Competency Matrix',
      format: 'JSON',
      recordCount: careers.length,
      columns: ['id', 'title', 'domain', 'description', 'requiredSkills (skillId, requiredLevel, weight, requirementType)'],
      processingStatus: 'Validated & Active',
      qualityNote: 'Supports required, recommended, and optional skills with weights 0.10–1.00 on a 1–5 scale.',
      usedIn: 'Member 2 (Skill Gap Analysis & Career Comparison)',
      records: careers.map((c) => ({
        id: c.id,
        title: c.title,
        domain: c.domain,
        requiredSkillsCount: c.requiredSkills.length,
        description: c.description,
      })),
    },
    {
      id: 'assessments',
      name: 'Diagnostic Skill Assessment Bank',
      filename: 'server/data/assessments.json',
      source: 'Multi-Career Diagnostic Question Bank (MCQ, Multi-Select, True/False, Short Answer)',
      format: 'JSON',
      recordCount: assessments.length,
      columns: ['id', 'skillId', 'difficultyLevel', 'questionType', 'prompt', 'options', 'explanation'],
      processingStatus: 'Validated (Answer keys hidden from public quiz endpoints)',
      qualityNote: 'Rubric capping prevents single-item quizzes from inflating proficiency to Level 5 Expert.',
      usedIn: 'Member 2 (Diagnostic Skill Assessment)',
      records: assessments.map(({ correctIndex: _c, correctIndices: _ci, acceptedKeywords: _ak, ...safe }) => safe),
    },
    {
      id: 'courses',
      name: 'Offline Curated Course Catalog',
      filename: 'server/data/courses.json',
      source: 'Curated Coursera & Open Technical Curriculum Subset',
      format: 'JSON',
      recordCount: courses.length,
      columns: ['id', 'title', 'provider', 'domain', 'skillsCovered', 'difficulty', 'durationHours', 'sourceDataset', 'url'],
      processingStatus: 'Offline Catalog (No live API)',
      qualityNote: 'External URLs remain null unless a verified resource URL is added by an Administrator.',
      usedIn: 'Member 3 (TF-IDF Cosine Similarity Course Recommendations)',
      records: courses as unknown as Array<Record<string, unknown>>,
    },
  ];
}

export function addVerifiedCourse(input: {
  title: string;
  provider: string;
  domain: string;
  careerIds?: string[];
  description: string;
  skillsCovered: string[];
  tags: string[];
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  durationHours: number;
  language?: string;
  cost?: string;
  url?: string | null;
}): { course?: CourseResource; error?: string } {
  if (!input.title.trim() || !input.provider.trim() || !input.description.trim()) {
    return { error: 'Course title, provider, and description are required.' };
  }
  if (!Array.isArray(input.skillsCovered) || input.skillsCovered.length === 0) {
    return { error: 'Select at least one covered skill ID.' };
  }
  const cleanUrl = input.url && input.url.trim() ? input.url.trim() : null;
  if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
    return { error: 'Verified resource URL must begin with http:// or https://.' };
  }

  const courses = getCourses();
  const created: CourseResource = {
    id: `crs_admin_${Date.now()}`,
    title: input.title.trim(),
    provider: input.provider.trim(),
    domain: input.domain.trim() || 'Rotating Equipment Maintenance',
    careerIds: Array.isArray(input.careerIds) ? input.careerIds : [],
    description: input.description.trim(),
    skillsCovered: input.skillsCovered,
    tags: input.tags.map((t) => t.trim()).filter(Boolean),
    difficulty: input.difficulty,
    durationHours: Math.max(1, Number(input.durationHours) || 6),
    language: input.language?.trim() || 'English',
    cost: input.cost?.trim() || 'Not specified',
    sourceDataset: 'Administrator Verified Catalog Entry',
    datasetReference: `Admin Ref #${courses.length + 1}`,
    url: cleanUrl,
    verified: Boolean(cleanUrl),
  };
  courses.push(created);
  saveCourses(courses);
  return { course: created };
}
