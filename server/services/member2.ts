import crypto from 'node:crypto';
import {
  getAssessments,
  getCareers,
  getLearners,
  getRelationships,
  getSkills,
  saveCareers,
  saveLearners,
} from '../store.ts';
import type {
  AssessmentAttempt,
  AssessmentQuestion,
  CareerGoal,
  CareerRequiredSkill,
  EvidenceLabel,
  LearnerProfile,
  LearnerSkillRecord,
  NextRecommendedAction,
  ProficiencyLevel,
  RequirementImportance,
  SkillEvidenceStatus,
  SkillGapItem,
  SkillGapReport,
  SkillGapStatus,
  SkillScoreSnapshot,
  StudyLogEntry,
  WeeklyLearningGoal,
} from '../types.ts';

export const PROFICIENCY_SCALE = [
  { level: 1, label: 'No prior knowledge', description: 'New to this competency area' },
  { level: 2, label: 'Beginner', description: 'Understands basic terminology and core principles' },
  { level: 3, label: 'Intermediate', description: 'Can perform standard applied workflows independently' },
  { level: 4, label: 'Advanced', description: 'Can diagnose complex problems and design robust solutions' },
  { level: 5, label: 'Expert', description: 'Can architect systems, mentor teams, and lead optimization' },
] as const;

export function listCareers(): CareerGoal[] {
  return getCareers();
}

export function upsertCareerTemplate(input: {
  id?: string;
  title: string;
  domain: string;
  level?: string;
  industry?: string;
  description: string;
  requiredSkills: Array<{
    skillId: string;
    requiredLevel: number;
    weight: number;
    requirementType?: RequirementImportance;
  }>;
}): { career?: CareerGoal; created?: boolean; error?: string } {
  const title = input.title.trim();
  const domain = input.domain.trim();
  const description = input.description.trim();
  if (!title || !domain || !description) {
    return { error: 'Career title, domain, and description are required.' };
  }
  if (!Array.isArray(input.requiredSkills) || input.requiredSkills.length === 0) {
    return { error: 'Assign at least one skill requirement to the career template.' };
  }

  const validSkillIds = new Set(getSkills().map((s) => s.id));
  const sanitizedSkills: CareerRequiredSkill[] = [];
  for (const r of input.requiredSkills) {
    if (!validSkillIds.has(r.skillId)) {
      return { error: `Unknown skillId '${r.skillId}' in career skill requirements.` };
    }
    const reqLvl = Math.max(1, Math.min(5, Math.round(Number(r.requiredLevel) || 3))) as ProficiencyLevel;
    const weight = Math.max(0.1, Math.min(1, Number(Number(r.weight || 0.8).toFixed(2))));
    const requirementType: RequirementImportance =
      r.requirementType === 'recommended' || r.requirementType === 'optional'
        ? r.requirementType
        : 'required';
    sanitizedSkills.push({
      skillId: r.skillId,
      requiredLevel: reqLvl,
      weight,
      requirementType,
    });
  }

  const slug = (
    input.id?.trim() ||
    `career_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')}`
  ).toLowerCase();

  const careers = getCareers();
  const idx = careers.findIndex((c) => c.id === slug);
  const record: CareerGoal = {
    id: slug,
    title,
    domain,
    level: input.level?.trim() || 'Practitioner',
    industry: input.industry?.trim() || domain,
    description,
    requiredSkills: sanitizedSkills,
  };

  if (idx >= 0) {
    careers[idx] = record;
    saveCareers(careers);
    return { career: record, created: false };
  }

  careers.push(record);
  saveCareers(careers);
  return { career: record, created: true };
}

export function listLearners(): LearnerProfile[] {
  return getLearners();
}

export function getLearnerById(learnerId: string): LearnerProfile | null {
  return getLearners().find((l) => l.id === learnerId) || null;
}

export function evidenceToLabel(
  evidenceSource: SkillEvidenceStatus | undefined,
  assessedLevel: number | null,
  hasRecord: boolean,
): EvidenceLabel {
  if (!hasRecord || evidenceSource === 'not_assessed') return 'Not assessed';
  if (evidenceSource === 'project_verified') return 'Project-verified';
  if (evidenceSource === 'certificate_verified') return 'Certificate-verified';
  if (evidenceSource === 'quiz_assessed' || assessedLevel !== null) return 'Quiz-assessed';
  return 'Self-reported';
}

function normalizeSkillRecord(
  incoming: {
    skillId: string;
    selfAssessedLevel: number;
    evidenceSource?: SkillEvidenceStatus;
    evidenceNote?: string;
    projectUrlOrSummary?: string;
    certificateTitle?: string;
  },
  prev?: LearnerSkillRecord,
): LearnerSkillRecord {
  const source: SkillEvidenceStatus =
    incoming.evidenceSource ||
    (prev?.assessedLevel !== null && prev?.assessedLevel !== undefined
      ? 'quiz_assessed'
      : 'self_reported');

  if (source === 'not_assessed' || incoming.selfAssessedLevel <= 0) {
    return {
      skillId: incoming.skillId,
      selfAssessedLevel: 0,
      assessedLevel: null,
      effectiveLevel: 0,
      evidenceSource: 'not_assessed',
      evidenceNote: incoming.evidenceNote?.trim() || prev?.evidenceNote || 'Marked for diagnostic assessment',
      lastAssessedAt: null,
    };
  }

  const selfLevel = Math.max(1, Math.min(5, Number(incoming.selfAssessedLevel)));
  const assessed = prev?.assessedLevel ?? null;

  let effectiveLevel: number;
  if (source === 'project_verified' || source === 'certificate_verified') {
    // Project/certificate verification caps self-claimed Level 5 to 4 unless backed by quiz or verified review
    const verifiedCap = Math.min(4, selfLevel);
    effectiveLevel =
      assessed !== null
        ? Number((verifiedCap * 0.45 + assessed * 0.55).toFixed(1))
        : verifiedCap;
  } else if (assessed !== null) {
    effectiveLevel = Number((selfLevel * 0.35 + assessed * 0.65).toFixed(1));
  } else {
    // Pure self-reporting never counts as verified mastery above Level 4 without assessment/proof
    effectiveLevel = selfLevel;
  }

  return {
    skillId: incoming.skillId,
    selfAssessedLevel: selfLevel,
    assessedLevel: assessed,
    effectiveLevel,
    evidenceSource: assessed !== null && source === 'self_reported' ? 'quiz_assessed' : source,
    evidenceNote: incoming.evidenceNote?.trim() || prev?.evidenceNote,
    projectUrlOrSummary: incoming.projectUrlOrSummary?.trim() || prev?.projectUrlOrSummary,
    certificateTitle: incoming.certificateTitle?.trim() || prev?.certificateTitle,
    lastAssessedAt: prev?.lastAssessedAt ?? null,
  };
}

export function createLearner(payload: {
  name: string;
  email?: string;
  educationLevel: string;
  institution?: string;
  department?: string;
  academicYear?: string;
  careerLevel?: string;
  shortTermGoal?: string;
  longTermGoal?: string;
  preferredIndustry?: string;
  interests: string[];
  careerGoalId: string;
  customTargetRole?: string;
  preferredLearningStyle: string;
  preferredLanguage?: string;
  learningPreferences?: string;
  learningPace?: 'Relaxed' | 'Balanced' | 'Intensive';
  weeklyScheduleDays?: string[];
  targetCompletionDate?: string;
  certificationsSummary?: string;
  projectsSummary?: string;
  hoursPerWeek: number;
  targetWeeks: number;
  skills: Array<{
    skillId: string;
    selfAssessedLevel: number;
    evidenceSource?: SkillEvidenceStatus;
    evidenceNote?: string;
    projectUrlOrSummary?: string;
    certificateTitle?: string;
  }>;
}): LearnerProfile {
  const learners = getLearners();
  const id = `learner_${Date.now()}`;
  const now = new Date().toISOString();
  const newLearner: LearnerProfile = {
    id,
    name: payload.name.trim(),
    email: payload.email?.trim() || '',
    educationLevel: payload.educationLevel.trim(),
    institution: payload.institution?.trim() || '',
    department: payload.department?.trim() || '',
    academicYear: payload.academicYear?.trim() || '',
    careerLevel: payload.careerLevel?.trim() || '',
    shortTermGoal: payload.shortTermGoal?.trim() || '',
    longTermGoal: payload.longTermGoal?.trim() || '',
    preferredIndustry: payload.preferredIndustry?.trim() || '',
    interests: payload.interests.map((i) => i.trim()).filter(Boolean),
    careerGoalId: payload.careerGoalId,
    customTargetRole: payload.customTargetRole?.trim() || '',
    preferredLearningStyle: payload.preferredLearningStyle,
    preferredLanguage: payload.preferredLanguage?.trim() || 'English',
    learningPreferences: payload.learningPreferences?.trim() || '',
    learningPace: payload.learningPace || 'Balanced',
    weeklyScheduleDays: Array.isArray(payload.weeklyScheduleDays) ? payload.weeklyScheduleDays : [],
    targetCompletionDate: payload.targetCompletionDate?.trim() || '',
    certificationsSummary: payload.certificationsSummary?.trim() || '',
    projectsSummary: payload.projectsSummary?.trim() || '',
    hoursPerWeek: Math.max(1, Math.min(60, Number(payload.hoursPerWeek) || 6)),
    targetWeeks: Math.max(1, Math.min(104, Number(payload.targetWeeks) || 8)),
    profileCompleted: true,
    skills: payload.skills.map((s) => normalizeSkillRecord(s)),
    assessmentHistory: [],
    roadmapProgress: {},
    updatedAt: now,
  };
  learners.push(newLearner);
  saveLearners(learners);
  return newLearner;
}

export function updateLearner(
  learnerId: string,
  patch: Partial<{
    name: string;
    email: string;
    avatarColor: string;
    educationLevel: string;
    institution: string;
    department: string;
    academicYear: string;
    careerLevel: string;
    shortTermGoal: string;
    longTermGoal: string;
    preferredIndustry: string;
    interests: string[];
    careerGoalId: string;
    customTargetRole: string;
    preferredLearningStyle: string;
    preferredLanguage: string;
    learningPreferences: string;
    learningPace: 'Relaxed' | 'Balanced' | 'Intensive';
    weeklyScheduleDays: string[];
    targetCompletionDate: string;
    certificationsSummary: string;
    projectsSummary: string;
    hoursPerWeek: number;
    targetWeeks: number;
    skills: Array<{
      skillId: string;
      selfAssessedLevel: number;
      evidenceSource?: SkillEvidenceStatus;
      evidenceNote?: string;
      projectUrlOrSummary?: string;
      certificateTitle?: string;
    }>;
  }>,
): LearnerProfile | null {
  const learners = getLearners();
  const idx = learners.findIndex((l) => l.id === learnerId);
  if (idx === -1) return null;

  const existing = learners[idx];
  const existingSkillMap = new Map(existing.skills.map((s) => [s.skillId, s]));

  let nextSkills = existing.skills;
  if (patch.skills) {
    nextSkills = patch.skills.map((incoming) =>
      normalizeSkillRecord(incoming, existingSkillMap.get(incoming.skillId)),
    );
  }

  const updated: LearnerProfile = {
    ...existing,
    name: patch.name !== undefined ? patch.name.trim() : existing.name,
    email: patch.email !== undefined ? patch.email.trim() : existing.email,
    avatarColor: patch.avatarColor !== undefined ? patch.avatarColor : existing.avatarColor,
    educationLevel:
      patch.educationLevel !== undefined ? patch.educationLevel.trim() : existing.educationLevel,
    institution: patch.institution !== undefined ? patch.institution.trim() : existing.institution,
    department: patch.department !== undefined ? patch.department.trim() : existing.department,
    academicYear: patch.academicYear !== undefined ? patch.academicYear.trim() : existing.academicYear,
    careerLevel: patch.careerLevel !== undefined ? patch.careerLevel.trim() : existing.careerLevel,
    shortTermGoal:
      patch.shortTermGoal !== undefined ? patch.shortTermGoal.trim() : existing.shortTermGoal,
    longTermGoal:
      patch.longTermGoal !== undefined ? patch.longTermGoal.trim() : existing.longTermGoal,
    preferredIndustry:
      patch.preferredIndustry !== undefined ? patch.preferredIndustry.trim() : existing.preferredIndustry,
    interests: patch.interests !== undefined ? patch.interests : existing.interests,
    careerGoalId: patch.careerGoalId !== undefined ? patch.careerGoalId : existing.careerGoalId,
    customTargetRole:
      patch.customTargetRole !== undefined ? patch.customTargetRole.trim() : existing.customTargetRole,
    preferredLearningStyle:
      patch.preferredLearningStyle !== undefined
        ? patch.preferredLearningStyle
        : existing.preferredLearningStyle,
    preferredLanguage:
      patch.preferredLanguage !== undefined ? patch.preferredLanguage.trim() : existing.preferredLanguage,
    learningPreferences:
      patch.learningPreferences !== undefined
        ? patch.learningPreferences.trim()
        : existing.learningPreferences,
    learningPace: patch.learningPace !== undefined ? patch.learningPace : existing.learningPace,
    weeklyScheduleDays:
      patch.weeklyScheduleDays !== undefined
        ? patch.weeklyScheduleDays
        : existing.weeklyScheduleDays,
    targetCompletionDate:
      patch.targetCompletionDate !== undefined
        ? patch.targetCompletionDate.trim()
        : existing.targetCompletionDate,
    certificationsSummary:
      patch.certificationsSummary !== undefined
        ? patch.certificationsSummary.trim()
        : existing.certificationsSummary,
    projectsSummary:
      patch.projectsSummary !== undefined ? patch.projectsSummary.trim() : existing.projectsSummary,
    hoursPerWeek:
      patch.hoursPerWeek !== undefined
        ? Math.max(1, Math.min(60, Number(patch.hoursPerWeek)))
        : existing.hoursPerWeek,
    targetWeeks:
      patch.targetWeeks !== undefined
        ? Math.max(1, Math.min(104, Number(patch.targetWeeks)))
        : existing.targetWeeks,
    profileCompleted: true,
    skills: nextSkills,
    updatedAt: new Date().toISOString(),
  };

  learners[idx] = updated;
  saveLearners(learners);
  return updated;
}

export function getQuestionsForCareerOrSkill(params?: {
  careerGoalId?: string;
  skillId?: string;
  skillIds?: string[];
  learnerId?: string;
  unassessedOnly?: boolean;
}): Array<Omit<AssessmentQuestion, 'correctIndex' | 'correctIndices' | 'acceptedKeywords' | 'explanation'>> {
  let questions = getAssessments();
  if (params?.skillId) {
    questions = questions.filter((q) => q.skillId === params.skillId);
  } else if (params?.skillIds && params.skillIds.length > 0) {
    const idSet = new Set(params.skillIds);
    questions = questions.filter((q) => idSet.has(q.skillId));
  } else if (params?.careerGoalId) {
    const career = getCareers().find((c) => c.id === params.careerGoalId);
    if (career) {
      const targetIds = new Set(career.requiredSkills.map((r) => r.skillId));
      questions = questions.filter((q) => targetIds.has(q.skillId));
    }
  }

  if (params?.unassessedOnly && params?.learnerId) {
    const learner = getLearnerById(params.learnerId);
    if (learner) {
      const assessedOrVerified = new Set(
        learner.skills
          .filter(
            (s) =>
              s.assessedLevel !== null ||
              s.evidenceSource === 'quiz_assessed' ||
              s.evidenceSource === 'project_verified' ||
              s.evidenceSource === 'certificate_verified',
          )
          .map((s) => s.skillId),
      );
      const filtered = questions.filter((q) => !assessedOrVerified.has(q.skillId));
      if (filtered.length > 0) questions = filtered;
    }
  }

  return questions.map(
    ({
      correctIndex: _c,
      correctIndices: _ci,
      acceptedKeywords: _ak,
      explanation: _e,
      ...publicQ
    }) => ({
      ...publicQ,
      questionType: publicQ.questionType || 'mcq',
    }),
  );
}

export function submitAssessment(payload: {
  learnerId: string;
  answers: Array<{
    questionId: string;
    selectedIndex?: number;
    selectedIndices?: number[];
    answerText?: string;
  }>;
}): {
  learner: LearnerProfile;
  results: Array<{
    questionId: string;
    skillId: string;
    questionType: string;
    isCorrect: boolean;
    selectedIndex: number;
    correctIndex: number;
    explanation: string;
  }>;
  skillUpdates: Array<{
    skillId: string;
    skillName: string;
    previousLevel: number;
    assessedLevel: number;
    newEffectiveLevel: number;
    rubricNote: string;
  }>;
  totalCorrect: number;
  totalQuestions: number;
  readinessBefore: number;
  readinessAfter: number;
  attempt: AssessmentAttempt;
} | null {
  const learners = getLearners();
  const learnerIdx = learners.findIndex((l) => l.id === payload.learnerId);
  if (learnerIdx === -1) return null;

  const beforeGap = analyzeSkillGaps(payload.learnerId);
  const readinessBefore = beforeGap?.readinessScore ?? 0;

  const learner = learners[learnerIdx];
  const allQuestions = getAssessments();
  const qMap = new Map(allQuestions.map((q) => [q.id, q]));
  const skillMap = new Map(getSkills().map((s) => [s.id, s]));

  const perSkillStats = new Map<string, { correct: number; total: number; maxDiff: number }>();
  const results = [];
  let totalCorrect = 0;

  for (const ans of payload.answers) {
    const q = qMap.get(ans.questionId);
    if (!q) continue;

    const qType = q.questionType || 'mcq';
    let isCorrect = false;
    const selectedIndex = typeof ans.selectedIndex === 'number' ? ans.selectedIndex : -1;

    if (qType === 'multi_select') {
      const expected = [...(q.correctIndices && q.correctIndices.length > 0 ? q.correctIndices : [q.correctIndex])].sort();
      const got = [...new Set(ans.selectedIndices || [])].sort();
      isCorrect =
        expected.length === got.length && expected.every((val, idx) => val === got[idx]);
    } else if (qType === 'short_answer') {
      const text = (ans.answerText || '').trim().toLowerCase();
      const keywords = q.acceptedKeywords || [];
      const hitCount = keywords.filter((kw) => text.includes(kw.toLowerCase())).length;
      const minRequired = keywords.length <= 2 ? 1 : 2;
      isCorrect = text.length >= 15 && hitCount >= minRequired;
    } else {
      isCorrect = q.correctIndex === selectedIndex;
    }

    if (isCorrect) totalCorrect += 1;

    results.push({
      questionId: q.id,
      skillId: q.skillId,
      questionType: qType,
      isCorrect,
      selectedIndex,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
    });

    const curr = perSkillStats.get(q.skillId) || { correct: 0, total: 0, maxDiff: 1 };
    curr.total += 1;
    if (isCorrect) curr.correct += 1;
    curr.maxDiff = Math.max(curr.maxDiff, q.difficultyLevel);
    perSkillStats.set(q.skillId, curr);
  }

  const now = new Date().toISOString();
  const updatedSkills: LearnerSkillRecord[] = [...learner.skills];
  const skillUpdates: Array<{
    skillId: string;
    skillName: string;
    previousLevel: number;
    assessedLevel: number;
    newEffectiveLevel: number;
    rubricNote: string;
  }> = [];

  for (const [skillId, stats] of perSkillStats.entries()) {
    const ratio = stats.total > 0 ? stats.correct / stats.total : 0;
    const rawLevel = Math.round(1 + ratio * stats.maxDiff);
    // Transparent rubric cap: single-question checks cannot grant Level 5 Expert
    const evidenceCap = stats.total < 2 && stats.maxDiff <= 3 ? 3 : stats.total < 2 ? 4 : 5;
    const assessedLevel = Math.max(1, Math.min(evidenceCap, rawLevel));

    const existingIdx = updatedSkills.findIndex((s) => s.skillId === skillId);
    const prevRecord = existingIdx >= 0 ? updatedSkills[existingIdx] : null;
    const previousLevel = prevRecord?.effectiveLevel ?? 0;
    const selfLevel =
      prevRecord && prevRecord.selfAssessedLevel > 0 ? prevRecord.selfAssessedLevel : assessedLevel;
    const newEffectiveLevel =
      prevRecord && prevRecord.selfAssessedLevel > 0
        ? Number((selfLevel * 0.35 + assessedLevel * 0.65).toFixed(1))
        : assessedLevel;

    const record: LearnerSkillRecord = {
      skillId,
      selfAssessedLevel: selfLevel,
      assessedLevel,
      effectiveLevel: newEffectiveLevel,
      evidenceSource: 'quiz_assessed',
      evidenceNote: `Quiz rubric: ${stats.correct}/${stats.total} correct (max item difficulty ${stats.maxDiff}/5${evidenceCap < 5 ? `, capped at ${evidenceCap}/5 due to single-item sample` : ''}).`,
      lastAssessedAt: now,
    };

    if (existingIdx >= 0) {
      updatedSkills[existingIdx] = record;
    } else {
      updatedSkills.push(record);
    }

    skillUpdates.push({
      skillId,
      skillName: skillMap.get(skillId)?.name || skillId,
      previousLevel,
      assessedLevel,
      newEffectiveLevel,
      rubricNote: record.evidenceNote || '',
    });
  }

  const skillScores: SkillScoreSnapshot[] = skillUpdates.map((upd) => {
    const stats = perSkillStats.get(upd.skillId) || { correct: 0, total: 0 };
    return {
      skillId: upd.skillId,
      skillName: upd.skillName,
      correct: stats.correct,
      total: stats.total,
      scorePercent: stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0,
      assessedLevel: upd.assessedLevel,
      effectiveLevel: upd.newEffectiveLevel,
    };
  });

  const activeCareer = getCareers().find((c) => c.id === learner.careerGoalId);
  const readinessAfterPreview = (() => {
    const career = activeCareer || getCareers()[0];
    if (!career) return readinessBefore;
    const map = new Map(updatedSkills.map((s) => [s.skillId, s]));
    let gap = 0;
    let maxGap = 0;
    for (const req of career.requiredSkills) {
      const rec = map.get(req.skillId);
      const curr = rec && rec.evidenceSource !== 'not_assessed' && rec.effectiveLevel > 0 ? rec.effectiveLevel : 0;
      gap += Math.max(0, req.requiredLevel - curr) * req.weight;
      maxGap += req.requiredLevel * req.weight;
    }
    return maxGap > 0 ? Math.max(0, Math.min(100, Math.round(((maxGap - gap) / maxGap) * 100))) : 100;
  })();

  const attempt: AssessmentAttempt = {
    id: `att_${crypto.randomUUID().slice(0, 8)}`,
    attemptedAt: now,
    careerGoalId: learner.careerGoalId,
    careerGoalTitle: learner.customTargetRole?.trim() || activeCareer?.title || undefined,
    totalQuestions: results.length,
    totalCorrect,
    scorePercent: results.length > 0 ? Math.round((totalCorrect / results.length) * 100) : 0,
    readinessBefore,
    readinessAfter: readinessAfterPreview,
    skillsEvaluated: skillUpdates.map((s) => s.skillName),
    skillScores,
  };

  // Preserve all previous assessment records (never overwrite or truncate)
  const nextHistory = [attempt, ...(learner.assessmentHistory || [])];

  const updatedLearner: LearnerProfile = {
    ...learner,
    skills: updatedSkills,
    assessmentHistory: nextHistory,
    updatedAt: now,
  };
  learners[learnerIdx] = updatedLearner;
  saveLearners(learners);

  const afterGap = analyzeSkillGaps(payload.learnerId);
  const readinessAfter = afterGap?.readinessScore ?? readinessBefore;

  return {
    learner: updatedLearner,
    results,
    skillUpdates,
    totalCorrect,
    totalQuestions: results.length,
    readinessBefore,
    readinessAfter,
    attempt,
  };
}

function computeNextRecommendedStep(
  career: CareerGoal,
  items: SkillGapItem[],
): NextRecommendedAction {
  const approvedEdges = getRelationships().filter((r) => r.status === 'approved');
  const prereqsOf = new Map<string, string[]>();
  for (const edge of approvedEdges) {
    const arr = prereqsOf.get(edge.targetId) || [];
    arr.push(edge.sourceId);
    prereqsOf.set(edge.targetId, arr);
  }
  const itemMap = new Map(items.map((i) => [i.skillId, i]));

  const hasUnmetPrereq = (skillId: string): boolean => {
    const prereqs = prereqsOf.get(skillId) || [];
    return prereqs.some((pid) => {
      const pItem = itemMap.get(pid);
      if (!pItem) return false;
      return pItem.status !== 'Acquired';
    });
  };

  // 1. Foundational / prerequisite gaps that are verified/self-reported as weak or missing (e.g., safety LOTO)
  const urgentFoundationalGaps = items.filter(
    (item) =>
      (item.status === 'Needs Improvement' || item.status === 'Missing') &&
      !hasUnmetPrereq(item.skillId),
  );

  // 2. Unblocked skills that are Not Assessed yet (never treat unassessed as failed!)
  const unblockedUnassessed = items.filter(
    (item) => item.status === 'Not Assessed' && !hasUnmetPrereq(item.skillId),
  );

  const allUnassessed = items.filter((item) => item.status === 'Not Assessed');

  // If the learner has unblocked unassessed root/core skills and no critical safety or weak (<=2) high-weight gap
  const highUrgencySafetyOrRootGap = urgentFoundationalGaps.find(
    (i) => i.category.toLowerCase().includes('safety') || (i.weight >= 0.95 && i.currentLevel <= 2),
  );

  if (unblockedUnassessed.length >= 2 && !highUrgencySafetyOrRootGap) {
    const topTargets = unblockedUnassessed.slice(0, 3);
    const names = topTargets.map((t) => t.skillName);
    const joinedNames =
      names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')}, and ${names[2]}`;
    return {
      actionType: 'assess_first',
      title: `Assess ${joinedNames} before deciding whether foundational courses are needed`,
      reason: `${allUnassessed.length} required/recommended skill(s) for ${career.title} have not been assessed yet. Run a short diagnostic quiz first rather than assuming you lack foundational knowledge.`,
      targetSkillIds: topTargets.map((t) => t.skillId),
      targetSkillNames: names,
      ctaLabel: 'Start Diagnostic Check',
      ctaPage: 'assessment',
    };
  }

  // Foundational gap exists (e.g., Safety LOTO at 2/5 or Linear Algebra at 2/5)
  if (urgentFoundationalGaps.length > 0) {
    urgentFoundationalGaps.sort((a, b) => b.weightedGap - a.weightedGap);
    const lead = urgentFoundationalGaps[0];
    const alsoAssess = allUnassessed[0];
    return {
      actionType: 'learn_prerequisite',
      title: alsoAssess
        ? `Strengthen ${lead.skillName} (${lead.currentLevel}/5 -> ${lead.requiredLevel}/5) & assess ${alsoAssess.skillName}`
        : `Prioritize foundational gap: ${lead.skillName}`,
      reason: `${lead.skillName} is an unblocked foundation (${lead.evidenceLabel}) blocking downstream competencies in ${career.title}.`,
      targetSkillIds: alsoAssess ? [lead.skillId, alsoAssess.skillId] : [lead.skillId],
      targetSkillNames: alsoAssess ? [lead.skillName, alsoAssess.skillName] : [lead.skillName],
      ctaLabel: 'Open Guided Roadmap',
      ctaPage: 'roadmap',
    };
  }

  // Remaining unassessed skills (even if downstream or fewer than 2)
  if (allUnassessed.length > 0) {
    const topTargets = (unblockedUnassessed.length > 0 ? unblockedUnassessed : allUnassessed).slice(0, 2);
    const names = topTargets.map((t) => t.skillName);
    return {
      actionType: 'assess_first',
      title: `Assess ${names.join(' and ')} to calibrate your ${career.title} roadmap`,
      reason: `Check current proficiency via a targeted diagnostic quiz before scheduling foundational coursework.`,
      targetSkillIds: topTargets.map((t) => t.skillId),
      targetSkillNames: names,
      ctaLabel: 'Take Skill Assessment',
      ctaPage: 'assessment',
    };
  }

  // Remaining Missing / Needs Improvement items
  const remainingGaps = items
    .filter((i) => i.status === 'Missing' || i.status === 'Needs Improvement')
    .sort((a, b) => b.weightedGap - a.weightedGap);

  if (remainingGaps.length > 0) {
    const top = remainingGaps[0];
    return {
      actionType: 'close_gap',
      title: `Continue roadmap: ${top.skillName} (${top.currentLevel}/5 -> ${top.requiredLevel}/5)`,
      reason: `Closing ${top.skillName} carries the highest weighted gap (${top.weightedGap}) for ${career.title}.`,
      targetSkillIds: [top.skillId],
      targetSkillNames: [top.skillName],
      ctaLabel: 'Resume Learning Roadmap',
      ctaPage: 'roadmap',
    };
  }

  return {
    actionType: 'career_ready',
    title: `All target ${career.title} competencies acquired`,
    reason: `Every tracked skill meets or exceeds the target profile. Practice mock interviews or explore an adjacent advanced role.`,
    targetSkillIds: [],
    targetSkillNames: [],
    ctaLabel: 'Explore Career Studio',
    ctaPage: 'roadmap',
  };
}

export function analyzeSkillGaps(learnerId: string, overrideCareerId?: string): SkillGapReport | null {
  const learner = getLearnerById(learnerId);
  if (!learner) return null;

  const targetCareerId = overrideCareerId || learner.careerGoalId;
  const career = getCareers().find((c) => c.id === targetCareerId) || getCareers()[0];
  if (!career) return null;

  const skillMap = new Map(getSkills().map((s) => [s.id, s]));
  const learnerSkillMap = new Map(learner.skills.map((s) => [s.skillId, s]));

  let acquiredCount = 0;
  let needsImprovementCount = 0;
  let missingCount = 0;
  let notAssessedCount = 0;
  let unverifiedCount = 0;
  let overallGapScore = 0;
  let maxPossibleGapScore = 0;

  const items: SkillGapItem[] = career.requiredSkills.map((req) => {
    const skillMeta = skillMap.get(req.skillId);
    const learnerRec = learnerSkillMap.get(req.skillId);
    const hasActiveRecord = Boolean(
      learnerRec && learnerRec.evidenceSource !== 'not_assessed' && learnerRec.effectiveLevel > 0,
    );

    const currentLevel = hasActiveRecord && learnerRec ? learnerRec.effectiveLevel : 0;
    const selfAssessedLevel = hasActiveRecord && learnerRec ? learnerRec.selfAssessedLevel : 0;
    const assessedLevel = hasActiveRecord && learnerRec ? learnerRec.assessedLevel : null;
    const evidenceLabel = evidenceToLabel(
      learnerRec?.evidenceSource,
      assessedLevel,
      hasActiveRecord,
    );
    const requirementType: RequirementImportance = req.requirementType || 'required';

    const proficiencyGap = Math.max(0, Number((req.requiredLevel - currentLevel).toFixed(2)));
    const weightedGap = Number((proficiencyGap * req.weight).toFixed(2));

    let status: SkillGapStatus = 'Not Assessed';
    if (!hasActiveRecord || evidenceLabel === 'Not assessed') {
      status = 'Not Assessed';
      notAssessedCount += 1;
    } else if (currentLevel <= 1 && req.requiredLevel > 1) {
      status = 'Missing';
      missingCount += 1;
    } else if (currentLevel < req.requiredLevel) {
      status = 'Needs Improvement';
      needsImprovementCount += 1;
    } else {
      status = 'Acquired';
      acquiredCount += 1;
    }

    if (evidenceLabel === 'Self-reported' && status !== 'Not Assessed') {
      unverifiedCount += 1;
    }

    const explanation =
      status === 'Acquired'
        ? `Meets target level (${currentLevel}/5 >= ${req.requiredLevel}/5, ${evidenceLabel}).`
        : status === 'Needs Improvement'
          ? `Current ${evidenceLabel.toLowerCase()} level (${currentLevel}/5) is ${proficiencyGap} points below ${career.title} target (${req.requiredLevel}/5), weighted at ${req.weight.toFixed(2)}.`
          : status === 'Missing'
            ? `Marked at foundational level (${currentLevel}/5 vs ${req.requiredLevel}/5 target, ${evidenceLabel}). Needs structured learning.`
            : `Not yet assessed for ${career.title} (target ${req.requiredLevel}/5, weight ${req.weight.toFixed(2)}). Avoid assuming failure until checked.`;

    const nextStepAdvice =
      status === 'Not Assessed'
        ? `Take diagnostic quiz for ${skillMeta?.name || req.skillId} before assigning remedial coursework.`
        : status === 'Acquired'
          ? evidenceLabel === 'Self-reported'
            ? 'Optional: take diagnostic quiz to upgrade self-reported status to verified evidence.'
            : 'Already acquired — skipped in remedial roadmap stages.'
          : `Follow curated modules and practice assessments to raise ${skillMeta?.name || req.skillId} to ${req.requiredLevel}/5.`;

    overallGapScore += weightedGap;
    maxPossibleGapScore += req.requiredLevel * req.weight;

    return {
      skillId: req.skillId,
      skillName: skillMeta?.name || req.skillId,
      category: skillMeta?.category || 'General',
      requirementType,
      requiredLevel: req.requiredLevel,
      currentLevel,
      selfAssessedLevel,
      assessedLevel,
      evidenceLabel,
      proficiencyGap,
      weight: req.weight,
      weightedGap,
      explanation,
      nextStepAdvice,
      status,
    };
  });

  overallGapScore = Number(overallGapScore.toFixed(2));
  maxPossibleGapScore = Number(maxPossibleGapScore.toFixed(2));
  const readinessScore =
    maxPossibleGapScore > 0
      ? Math.max(
          0,
          Math.min(100, Math.round(((maxPossibleGapScore - overallGapScore) / maxPossibleGapScore) * 100)),
        )
      : 100;

  const nextRecommendedStep = computeNextRecommendedStep(career, items);

  return {
    learnerId: learner.id,
    learnerName: learner.name,
    careerGoalId: career.id,
    careerGoalTitle: career.title,
    careerDomain: career.domain,
    totalRequiredSkills: items.length,
    acquiredCount,
    needsImprovementCount,
    missingCount,
    notAssessedCount,
    unverifiedCount,
    overallGapScore,
    maxPossibleGapScore,
    readinessScore,
    scoringFormula:
      'Readiness = ((Sum(Required * Weight) - Sum(max(0, Required - Current) * Weight)) / Sum(Required * Weight)) * 100 (Requirement coverage metric, not a probabilistic job guarantee)',
    nextRecommendedStep,
    items,
  };
}

export function compareCareers(careerIdA: string, careerIdB: string, learnerId?: string) {
  const careers = getCareers();
  const careerA = careers.find((c) => c.id === careerIdA);
  const careerB = careers.find((c) => c.id === careerIdB);
  if (!careerA || !careerB) return null;

  const skillMap = new Map(getSkills().map((s) => [s.id, s]));
  const learner = learnerId ? getLearnerById(learnerId) : null;
  const learnerSkillMap = new Map((learner?.skills || []).map((s) => [s.skillId, s.effectiveLevel]));

  const mapA = new Map(careerA.requiredSkills.map((r) => [r.skillId, r]));
  const mapB = new Map(careerB.requiredSkills.map((r) => [r.skillId, r]));
  const allIds = Array.from(new Set([...mapA.keys(), ...mapB.keys()]));

  const rows = allIds.map((skillId) => {
    const reqA = mapA.get(skillId);
    const reqB = mapB.get(skillId);
    const current = learnerSkillMap.get(skillId) ?? 0;
    return {
      skillId,
      skillName: skillMap.get(skillId)?.name || skillId,
      category: skillMap.get(skillId)?.category || 'General',
      requiredA: reqA?.requiredLevel ?? null,
      weightA: reqA?.weight ?? null,
      requiredB: reqB?.requiredLevel ?? null,
      weightB: reqB?.weight ?? null,
      currentLevel: current,
      overlap: Boolean(reqA && reqB),
    };
  });

  return {
    careerA: { id: careerA.id, title: careerA.title, domain: careerA.domain },
    careerB: { id: careerB.id, title: careerB.title, domain: careerB.domain },
    commonCount: rows.filter((r) => r.overlap).length,
    uniqueToACount: rows.filter((r) => r.requiredA !== null && r.requiredB === null).length,
    uniqueToBCount: rows.filter((r) => r.requiredB !== null && r.requiredA === null).length,
    readinessA: learner ? analyzeSkillGaps(learner.id, careerA.id)?.readinessScore ?? null : null,
    readinessB: learner ? analyzeSkillGaps(learner.id, careerB.id)?.readinessScore ?? null : null,
    rows,
  };
}

export function toggleCourseBookmark(
  learnerId: string,
  courseId: string,
): { learner: LearnerProfile; bookmarked: boolean; bookmarkedCourseIds: string[] } | null {
  const learners = getLearners();
  const idx = learners.findIndex((l) => l.id === learnerId);
  if (idx === -1) return null;

  const existing = learners[idx];
  const current = new Set(existing.bookmarkedCourseIds || []);
  let bookmarked = false;
  if (current.has(courseId)) {
    current.delete(courseId);
    bookmarked = false;
  } else {
    current.add(courseId);
    bookmarked = true;
  }
  const bookmarkedCourseIds = [...current];
  const updated: LearnerProfile = {
    ...existing,
    bookmarkedCourseIds,
    updatedAt: new Date().toISOString(),
  };
  learners[idx] = updated;
  saveLearners(learners);
  return { learner: updated, bookmarked, bookmarkedCourseIds };
}

export function updateWeeklyLearningGoal(
  learnerId: string,
  goal: WeeklyLearningGoal,
): LearnerProfile | null {
  const learners = getLearners();
  const idx = learners.findIndex((l) => l.id === learnerId);
  if (idx === -1) return null;

  const skillsPerWeek = Math.max(1, Math.min(20, Math.round(Number(goal.skillsPerWeek) || 2)));
  const hoursPerWeek = Math.max(1, Math.min(60, Math.round(Number(goal.hoursPerWeek) || 6)));
  const existing = learners[idx];
  const updated: LearnerProfile = {
    ...existing,
    hoursPerWeek,
    weeklyGoal: { skillsPerWeek, hoursPerWeek },
    updatedAt: new Date().toISOString(),
  };
  learners[idx] = updated;
  saveLearners(learners);
  return updated;
}

export function addStudyLog(
  learnerId: string,
  entry: { hours: number; skillId?: string; note?: string },
): { learner: LearnerProfile; entry: StudyLogEntry } | null {
  const learners = getLearners();
  const idx = learners.findIndex((l) => l.id === learnerId);
  if (idx === -1) return null;

  const hours = Number(entry.hours);
  if (!Number.isFinite(hours) || hours <= 0 || hours > 24) {
    return null;
  }
  const newEntry: StudyLogEntry = {
    id: `log_${crypto.randomUUID().slice(0, 8)}`,
    loggedAt: new Date().toISOString(),
    hours: Number(hours.toFixed(1)),
    skillId: entry.skillId?.trim() || undefined,
    note: entry.note?.trim().slice(0, 160) || undefined,
  };
  const existing = learners[idx];
  const updated: LearnerProfile = {
    ...existing,
    weeklyStudyLogs: [newEntry, ...(existing.weeklyStudyLogs || [])],
    updatedAt: newEntry.loggedAt,
  };
  learners[idx] = updated;
  saveLearners(learners);
  return { learner: updated, entry: newEntry };
}

