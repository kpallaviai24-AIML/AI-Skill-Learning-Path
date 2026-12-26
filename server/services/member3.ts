import { getCourses, getLearners, getSkills, saveLearners } from '../store.ts';
import { analyzeDependencyGraph } from './member1.ts';
import { analyzeSkillGaps, getLearnerById } from './member2.ts';
import type {
  CourseRecommendation,
  CourseResource,
  LearnerProfile,
  LearningPathResult,
  RequirementImportance,
  RoadmapStage,
  StageProgressStatus,
} from '../types.ts';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'are', 'was',
  'were', 'will', 'have', 'has', 'had', 'not', 'but', 'can', 'all', 'any',
  'use', 'using', 'such', 'when', 'where', 'how', 'on', 'in', 'of', 'to', 'a', 'an',
]);

function tokenizeForTfIdf(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

export function recommendCourses(params: {
  query?: string;
  skillId?: string;
  careerGoalId?: string;
  preferredLanguage?: string;
  difficulty?: string;
  learnerLevel?: number;
  limit?: number;
}): CourseRecommendation[] {
  const courses = getCourses();
  const skills = getSkills();
  const skillMap = new Map(skills.map((s) => [s.id, s]));

  let filteredCourses = courses;
  if (params.difficulty && params.difficulty !== 'All') {
    filteredCourses = filteredCourses.filter((c) => c.difficulty === params.difficulty);
  }

  // Build search query from skill metadata + user query
  const queryParts: string[] = [];
  if (params.query && params.query.trim()) {
    queryParts.push(params.query.trim());
  }
  if (params.skillId) {
    const sk = skillMap.get(params.skillId);
    if (sk) {
      queryParts.push(sk.name, sk.description, ...sk.aliases, sk.category);
    }
  }
  const combinedQuery = queryParts.join(' ').trim();

  if (!combinedQuery) {
    let baseline = filteredCourses;
    if (params.careerGoalId) {
      const careerMatched = filteredCourses.filter((c) =>
        c.careerIds?.includes(params.careerGoalId!),
      );
      if (careerMatched.length > 0) baseline = careerMatched;
    }
    return baseline.slice(0, params.limit || 20).map((course) => ({
      course,
      relevanceScore: 100,
      matchedTerms: course.tags.slice(0, 3),
      reason: `Covers ${course.skillsCovered.length} knowledge-base skill(s) at ${course.difficulty} level.`,
      datasetNotice: 'Dataset-based recommendation (offline catalog)',
    }));
  }

  // Build corpus documents (course title + description + tags + covered skill names)
  const docs: Array<{ course: CourseResource; tokens: string[]; tf: Map<string, number> }> =
    filteredCourses.map((course) => {
      const coveredSkillText = course.skillsCovered
        .map((id) => {
          const sk = skillMap.get(id);
          return sk ? `${sk.name} ${sk.aliases.join(' ')}` : id;
        })
        .join(' ');
      const fullText = `${course.title} ${course.title} ${course.description} ${course.tags.join(' ')} ${coveredSkillText}`;
      const tokens = tokenizeForTfIdf(fullText);
      const tf = new Map<string, number>();
      for (const tok of tokens) {
        tf.set(tok, (tf.get(tok) || 0) + 1);
      }
      for (const [k, v] of tf.entries()) {
        tf.set(k, v / Math.max(1, tokens.length));
      }
      return { course, tokens, tf };
    });

  const queryTokens = tokenizeForTfIdf(combinedQuery);
  const queryTf = new Map<string, number>();
  for (const tok of queryTokens) {
    queryTf.set(tok, (queryTf.get(tok) || 0) + 1);
  }
  for (const [k, v] of queryTf.entries()) {
    queryTf.set(k, v / Math.max(1, queryTokens.length));
  }

  // Document frequency across all courses
  const df = new Map<string, number>();
  const allTerms = new Set([...queryTf.keys(), ...docs.flatMap((d) => [...d.tf.keys()])]);
  for (const term of allTerms) {
    let count = 0;
    for (const d of docs) {
      if (d.tf.has(term)) count += 1;
    }
    df.set(term, count);
  }

  const N = Math.max(1, docs.length);
  const idf = new Map<string, number>();
  for (const term of allTerms) {
    idf.set(term, Math.log((N + 1) / ((df.get(term) || 0) + 1)) + 1);
  }

  const queryVec = new Map<string, number>();
  let queryNormSq = 0;
  for (const [term, tfVal] of queryTf.entries()) {
    const w = tfVal * (idf.get(term) || 1);
    queryVec.set(term, w);
    queryNormSq += w * w;
  }
  const queryNorm = Math.sqrt(queryNormSq) || 1;

  const scored: CourseRecommendation[] = docs
    .map(({ course, tf }) => {
      let dot = 0;
      let docNormSq = 0;
      const matchedTerms: string[] = [];

      for (const [term, tfVal] of tf.entries()) {
        const w = tfVal * (idf.get(term) || 1);
        docNormSq += w * w;
        const qw = queryVec.get(term);
        if (qw) {
          dot += w * qw;
          matchedTerms.push(term);
        }
      }
      const docNorm = Math.sqrt(docNormSq) || 1;
      let cosine = dot / (queryNorm * docNorm);

      const directSkillMatch = Boolean(params.skillId && course.skillsCovered.includes(params.skillId));
      // When querying for a specific skillId, require either direct skill coverage or meaningful domain overlap
      if (params.skillId && !directSkillMatch && cosine < 0.2) {
        return null;
      }

      if (directSkillMatch) {
        cosine = Math.min(1, cosine + 0.35);
      }

      if (params.careerGoalId && course.careerIds?.includes(params.careerGoalId)) {
        cosine = Math.min(1, cosine + 0.14);
      }

      if (
        params.preferredLanguage &&
        course.language &&
        course.language.toLowerCase() === params.preferredLanguage.toLowerCase()
      ) {
        cosine = Math.min(1, cosine + 0.04);
      }

      if (params.learnerLevel !== undefined) {
        const targetDiff =
          params.learnerLevel <= 1.5
            ? 'Beginner'
            : params.learnerLevel <= 3.2
              ? 'Intermediate'
              : 'Advanced';
        if (course.difficulty === targetDiff) {
          cosine = Math.min(1, cosine + 0.06);
        }
      }

      const relevanceScore = Math.min(100, Math.round(cosine * 100));
      if (relevanceScore < 15 && !directSkillMatch) return null;

      const reason = directSkillMatch
        ? `Directly covers target skill with ${matchedTerms.slice(0, 3).join(', ') || 'topic'} alignment (${course.difficulty}).`
        : `Matched ${matchedTerms.slice(0, 4).join(', ') || 'curriculum'} terms via TF-IDF cosine similarity.`;

      return {
        course,
        relevanceScore,
        matchedTerms: [...new Set(matchedTerms)].slice(0, 6),
        reason,
        datasetNotice: 'Dataset-based recommendation (offline catalog)',
      };
    })
    .filter((item): item is CourseRecommendation => item !== null);

  scored.sort((a, b) => b.relevanceScore - a.relevanceScore);
  return scored.slice(0, params.limit || 10);
}

export function generateLearningPath(
  learnerId: string,
  options?: { overrideCareerId?: string; previousStageIds?: string[] },
): LearningPathResult | null {
  const learner = getLearnerById(learnerId);
  const gapReport = analyzeSkillGaps(learnerId, options?.overrideCareerId);
  if (!learner || !gapReport) return null;

  const { approvedEdges, analysis, nodes } = analyzeDependencyGraph();
  const skillMap = new Map(nodes.map((n) => [n.id, n]));
  const gapMap = new Map(gapReport.items.map((item) => [item.skillId, item]));
  const learnerSkillMap = new Map(learner.skills.map((s) => [s.skillId, s]));

  // Build prerequisite adjacency (prereq -> dependent) and reverse map (dependent -> prereqs)
  const prereqsOf = new Map<string, string[]>();
  const dependentsOf = new Map<string, string[]>();
  for (const n of nodes) {
    prereqsOf.set(n.id, []);
    dependentsOf.set(n.id, []);
  }
  for (const edge of approvedEdges) {
    prereqsOf.get(edge.targetId)?.push(edge.sourceId);
    dependentsOf.get(edge.sourceId)?.push(edge.targetId);
  }

  // Separate already-acquired career skills so they are skipped in remediation stages
  const acquiredSkipped = gapReport.items
    .filter((i) => i.status === 'Acquired')
    .map((i) => ({
      skillId: i.skillId,
      skillName: i.skillName,
      currentLevel: i.currentLevel,
      requiredLevel: i.requiredLevel,
      evidenceLabel: i.evidenceLabel,
    }));

  // 1. Collect all skills needing improvement, missing, or unassessed from career target
  const targetSkillIds = new Set<string>(gapReport.items.map((item) => item.skillId));
  const neededSkillIds = new Set<string>();
  for (const item of gapReport.items) {
    if (item.status !== 'Acquired') {
      neededSkillIds.add(item.skillId);
    }
  }

  // 2. Walk upstream along approved prerequisites to include unmastered prerequisites
  const addedPrerequisiteIds = new Set<string>();
  const queue = [...neededSkillIds];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const prereqId of prereqsOf.get(curr) || []) {
      const gapItem = gapMap.get(prereqId);
      const currLevel = learnerSkillMap.get(prereqId)?.effectiveLevel ?? 0;
      const requiredThreshold = gapItem ? gapItem.requiredLevel : 3;
      if (currLevel < requiredThreshold && !neededSkillIds.has(prereqId)) {
        neededSkillIds.add(prereqId);
        if (!targetSkillIds.has(prereqId)) {
          addedPrerequisiteIds.add(prereqId);
        }
        queue.push(prereqId);
      }
    }
  }

  // If approved graph has a cycle, explicitly warn and do not claim valid topological order
  if (!analysis.isValidDag) {
    return {
      learnerId: learner.id,
      careerGoalId: gapReport.careerGoalId,
      careerGoalTitle: gapReport.careerGoalTitle,
      careerDomain: gapReport.careerDomain,
      isValidTopologicalOrder: false,
      cycleWarning: `Cannot generate a valid topological sequence: approved dependency graph contains a cycle (${analysis.cyclePath.join(' -> ')}). Resolve the cycle in the Dependency Graph review panel.`,
      totalEstimatedHours: 0,
      totalEstimatedWeeks: 0,
      completionPercentage: 0,
      nextRecommendedStep: gapReport.nextRecommendedStep,
      acquiredSkipped,
      stages: [],
    };
  }

  // 3. Induced subgraph Kahn topological sort prioritized by foundational role, requirementType, and weighted gap
  const subInDeg = new Map<string, number>();
  for (const id of neededSkillIds) {
    const activePrereqs = (prereqsOf.get(id) || []).filter((p) => neededSkillIds.has(p));
    subInDeg.set(id, activePrereqs.length);
  }

  const reqRank = (t?: RequirementImportance) =>
    t === 'required' ? 0 : t === 'recommended' ? 1 : 2;
  const roleRank = (role?: string) =>
    role === 'Foundational' ? 0 : role === 'Intermediate' ? 1 : 2;

  const ready = [...neededSkillIds].filter((id) => (subInDeg.get(id) || 0) === 0);
  const sortReady = () => {
    ready.sort((a, b) => {
      const nodeA = skillMap.get(a);
      const nodeB = skillMap.get(b);
      const itemA = gapMap.get(a);
      const itemB = gapMap.get(b);
      const rDiff = roleRank(nodeA?.role) - roleRank(nodeB?.role);
      if (rDiff !== 0) return rDiff;
      const reqDiff = reqRank(itemA?.requirementType) - reqRank(itemB?.requirementType);
      if (reqDiff !== 0) return reqDiff;
      return (itemB?.weightedGap ?? 1) - (itemA?.weightedGap ?? 1);
    });
  };
  sortReady();

  const orderedIds: string[] = [];
  while (ready.length > 0) {
    const curr = ready.shift()!;
    orderedIds.push(curr);
    for (const dep of dependentsOf.get(curr) || []) {
      if (!neededSkillIds.has(dep)) continue;
      const nextIn = (subInDeg.get(dep) || 0) - 1;
      subInDeg.set(dep, nextIn);
      if (nextIn === 0) {
        ready.push(dep);
        sortReady();
      }
    }
  }

  let totalEstimatedHours = 0;
  let completedCount = 0;

  const stages: RoadmapStage[] = orderedIds.map((skillId, idx) => {
    const skillMeta = skillMap.get(skillId)!;
    const gapItem = gapMap.get(skillId);
    const learnerRec = learnerSkillMap.get(skillId);
    const hasActive = Boolean(
      learnerRec && learnerRec.evidenceSource !== 'not_assessed' && learnerRec.effectiveLevel > 0,
    );
    const currentLevel = hasActive && learnerRec ? learnerRec.effectiveLevel : 0;
    const requiredLevel = gapItem ? gapItem.requiredLevel : 3;
    const proficiencyGap = Math.max(0.5, Number((requiredLevel - currentLevel).toFixed(1)));
    const requirementType: RequirementImportance = gapItem?.requirementType || 'required';
    const evidenceLabel = gapItem?.evidenceLabel || (hasActive ? 'Self-reported' : 'Not assessed');

    const prereqDetails = (prereqsOf.get(skillId) || []).map((pId) => {
      const pGap = gapMap.get(pId);
      const pRec = learnerSkillMap.get(pId);
      const pLevel = pRec && pRec.evidenceSource !== 'not_assessed' ? pRec.effectiveLevel : 0;
      const pReq = pGap ? pGap.requiredLevel : 3;
      return {
        id: pId,
        name: skillMap.get(pId)?.name || pId,
        met: pLevel >= pReq || !neededSkillIds.has(pId),
      };
    });

    const allPrereqsMet = prereqDetails.every((p) => p.met);
    const isUnassessed = gapItem?.status === 'Not Assessed' || (!hasActive && !gapItem);
    const actionType: 'assess_first' | 'course_learning' =
      isUnassessed && allPrereqsMet ? 'assess_first' : 'course_learning';

    // If diagnostic check first, estimate compact diagnostic + targeted hours; otherwise full skill hours
    const estimatedHours =
      actionType === 'assess_first'
        ? Math.max(2, Math.ceil(proficiencyGap * 4))
        : Math.max(4, Math.ceil(proficiencyGap * 6));
    const estimatedWeeks = Number((estimatedHours / Math.max(1, learner.hoursPerWeek)).toFixed(1));
    totalEstimatedHours += estimatedHours;

    const weightedGap = gapItem?.weightedGap ?? 1.5;
    const priority: 'High' | 'Medium' | 'Low' =
      requirementType === 'required' && (weightedGap >= 2.0 || prereqDetails.length === 0)
        ? 'High'
        : requirementType === 'optional'
          ? 'Low'
          : weightedGap >= 1.0
            ? 'Medium'
            : 'Low';

    const status: StageProgressStatus = learner.roadmapProgress[skillId] || 'Not started';
    if (status === 'Completed') completedCount += 1;

    const reason =
      actionType === 'assess_first'
        ? `Not assessed yet — take a short diagnostic check before deciding whether foundational ${skillMeta.name} courses are needed.`
        : gapItem
          ? `${gapItem.status} (${evidenceLabel}: ${currentLevel}/5 vs Target ${requiredLevel}/5, Weight ${gapItem.weight.toFixed(2)})`
          : `Prerequisite required to unlock dependent career skills (Current ${currentLevel}/5)`;

    const unlocks = (dependentsOf.get(skillId) || [])
      .filter((depId) => neededSkillIds.has(depId) || targetSkillIds.has(depId))
      .map((depId) => ({
        id: depId,
        name: skillMap.get(depId)?.name || depId,
      }));

    const metPrereqs = prereqDetails.filter((p) => p.met).map((p) => p.name);
    const unmetPrereqs = prereqDetails.filter((p) => !p.met).map((p) => p.name);
    const isPrerequisiteForTarget = addedPrerequisiteIds.has(skillId);

    const whyParts: string[] = [];
    if (isPrerequisiteForTarget) {
      whyParts.push(
        `Added as a prerequisite${unlocks.length > 0 ? ` needed before ${unlocks.slice(0, 2).map((u) => u.name).join(' and ')}` : ''} (current level ${currentLevel}/5).`,
      );
    } else if (gapItem?.status === 'Not Assessed') {
      whyParts.push(
        `Required for ${gapReport.careerGoalTitle} (target ${requiredLevel}/5) and not yet tested in an assessment.`,
      );
    } else if (gapItem?.status === 'Missing') {
      whyParts.push(
        `Identified as a gap (${evidenceLabel.toLowerCase()} level ${currentLevel}/5 vs. required ${requiredLevel}/5).`,
      );
    } else if (gapItem?.status === 'Needs Improvement') {
      whyParts.push(
        `Scored below the target level (${currentLevel}/5 vs. ${requiredLevel}/5, ${evidenceLabel.toLowerCase()}).`,
      );
    }
    if (metPrereqs.length > 0) {
      whyParts.push(`Prerequisites met: ${metPrereqs.slice(0, 2).join(', ')}.`);
    } else if (unmetPrereqs.length > 0) {
      whyParts.push(`Complete ${unmetPrereqs.slice(0, 2).join(', ')} first.`);
    }
    if (!isPrerequisiteForTarget && unlocks.length > 0) {
      whyParts.push(`Unlocks ${unlocks.slice(0, 2).map((u) => u.name).join(' and ')}.`);
    }
    const whySelected = whyParts.join(' ');

    const recommendedCourses = recommendCourses({
      skillId,
      careerGoalId: gapReport.careerGoalId,
      preferredLanguage: learner.preferredLanguage,
      learnerLevel: currentLevel,
      limit: 2,
    });

    const resourceNotice =
      recommendedCourses.length === 0 ? 'No verified resource currently available' : null;

    return {
      stageNumber: idx + 1,
      skillId,
      skillName: skillMeta.name,
      category: skillMeta.category,
      actionType,
      requirementType,
      evidenceLabel,
      currentLevel,
      requiredLevel,
      proficiencyGap,
      prerequisites: prereqDetails,
      unlocks,
      whySelected,
      isPrerequisiteForTarget,
      estimatedHours,
      estimatedWeeks,
      priority,
      status,
      reason,
      learningObjective: skillMeta.description,
      resourceNotice,
      recommendedCourses,
    };
  });

  const totalEstimatedWeeks = Number(
    (totalEstimatedHours / Math.max(1, learner.hoursPerWeek)).toFixed(1),
  );
  const completionPercentage =
    stages.length > 0 ? Math.round((completedCount / stages.length) * 100) : 100;

  let recalculationDiff: LearningPathResult['recalculationDiff'] | undefined;
  if (options?.previousStageIds && options.previousStageIds.length > 0) {
    const prevSet = new Set(options.previousStageIds);
    const currSet = new Set(orderedIds);
    const newlyAddedSkills = orderedIds
      .filter((id) => !prevSet.has(id))
      .map((id) => skillMap.get(id)?.name || id);
    const newlyAcquiredSkills = options.previousStageIds
      .filter((id) => !currSet.has(id))
      .map((id) => skillMap.get(id)?.name || id);
    const preservedCompletedCount = stages.filter((s) => s.status === 'Completed').length;

    const parts: string[] = [];
    parts.push(`Preserved ${preservedCompletedCount} completed roadmap stage(s).`);
    if (newlyAcquiredSkills.length > 0) {
      parts.push(`Removed/skipped newly acquired: ${newlyAcquiredSkills.join(', ')}.`);
    }
    if (newlyAddedSkills.length > 0) {
      parts.push(`Added ${newlyAddedSkills.length} newly required stage(s): ${newlyAddedSkills.join(', ')}.`);
    }
    if (newlyAcquiredSkills.length === 0 && newlyAddedSkills.length === 0) {
      parts.push('Stage list remained aligned with your current proficiency and approved DAG.');
    }

    recalculationDiff = {
      preservedCompletedCount,
      newlyAddedSkills,
      newlyAcquiredSkills,
      summary: parts.join(' '),
    };
  }

  const relevantDagEdges = approvedEdges.filter(
    (e) => neededSkillIds.has(e.sourceId) && neededSkillIds.has(e.targetId),
  ).length;

  return {
    learnerId: learner.id,
    careerGoalId: gapReport.careerGoalId,
    careerGoalTitle: gapReport.careerGoalTitle,
    careerDomain: gapReport.careerDomain,
    isValidTopologicalOrder: true,
    cycleWarning: null,
    totalEstimatedHours,
    totalEstimatedWeeks,
    completionPercentage,
    nextRecommendedStep: gapReport.nextRecommendedStep,
    acquiredSkipped,
    recalculationDiff,
    algorithmSummary: {
      totalTargetSkills: gapReport.totalRequiredSkills,
      acquiredCount: acquiredSkipped.length,
      gapOrUnassessedCount: gapReport.totalRequiredSkills - acquiredSkipped.length,
      addedPrerequisitesCount: addedPrerequisiteIds.size,
      dagEdgeCount: relevantDagEdges,
      isValidDag: analysis.isValidDag,
      topologicalSequence: stages.map((s) => s.skillName),
    },
    stages,
  };
}

export function updateLearningProgress(payload: {
  learnerId: string;
  skillId: string;
  status: StageProgressStatus;
}): LearnerProfile | null {
  const learners = getLearners();
  const idx = learners.findIndex((l) => l.id === payload.learnerId);
  if (idx === -1) return null;

  const learner = learners[idx];
  const now = new Date().toISOString();
  const nextProgress = {
    ...learner.roadmapProgress,
    [payload.skillId]: payload.status,
  };

  const nextCompletedDates: Record<string, string> = { ...(learner.completedSkillDates || {}) };
  if (payload.status === 'Completed') {
    if (!nextCompletedDates[payload.skillId]) {
      nextCompletedDates[payload.skillId] = now;
    }
  } else {
    delete nextCompletedDates[payload.skillId];
  }

  learners[idx] = {
    ...learner,
    roadmapProgress: nextProgress,
    completedSkillDates: nextCompletedDates,
    updatedAt: now,
  };
  saveLearners(learners);
  return learners[idx];
}
