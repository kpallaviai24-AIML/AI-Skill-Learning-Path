import crypto from 'node:crypto';
import { getCareers, getPlacementCatalog, getSkills } from '../store.ts';
import { analyzeSkillGaps, getLearnerById } from './member2.ts';
import {
  getLmsWorkspace,
  getOrCreateLearnerProgress,
  grantIdempotentXp,
  saveSingleLearnerProgress,
} from './lms.ts';

export function getPlacementWorkspace(learnerId: string) {
  const learner = getLearnerById(learnerId);
  if (!learner) return null;

  const catalog = getPlacementCatalog();
  const careers = getCareers();
  const skillMap = new Map(getSkills().map((s) => [s.id, s]));
  const gapReport = analyzeSkillGaps(learnerId);
  const progress = getOrCreateLearnerProgress(learnerId);

  const career = careers.find((c) => c.id === learner.careerGoalId) || careers[0];
  const careerSkillIds = new Set(career?.requiredSkills.map((r) => r.skillId) || []);
  const learnerSkillIds = new Set(learner.skills.map((s) => s.skillId));
  const gapSkillIds = new Set(
    (gapReport?.items || [])
      .filter((i) => i.status !== 'Acquired')
      .map((i) => i.skillId),
  );

  const aptitudeQuestions = catalog.aptitudeQuestions
    .map((q) => {
      const matchesUserSkill = q.skillIds.some(
        (id) => careerSkillIds.has(id) || learnerSkillIds.has(id) || gapSkillIds.has(id),
      );
      const { correctIndex: _c, explanation: _e, ...publicQ } = q;
      return {
        ...publicQ,
        recommendedForUser: matchesUserSkill,
        skillNames: q.skillIds.map((id) => skillMap.get(id)?.name || id),
      };
    })
    .sort((a, b) => Number(b.recommendedForUser) - Number(a.recommendedForUser));

  const technicalRounds = catalog.technicalRounds
    .map((round) => {
      const careerMatch = round.targetCareerIds.includes(learner.careerGoalId);
      const overlapCount = round.skillIds.filter(
        (id) => learnerSkillIds.has(id) || gapSkillIds.has(id),
      ).length;
      return {
        id: round.id,
        title: round.title,
        difficulty: round.difficulty,
        durationMinutes: round.durationMinutes,
        xpReward: round.xpReward,
        recommendedForCareer: careerMatch,
        overlapCount,
        skillNames: round.skillIds.map((id) => skillMap.get(id)?.name || id),
        questions: round.questions.map(({ correctIndex: _c, explanation: _e, ...q }) => ({
          ...q,
          skillName: skillMap.get(q.skillId)?.name || q.skillId,
        })),
      };
    })
    .sort((a, b) => Number(b.recommendedForCareer) - Number(a.recommendedForCareer) || b.overlapCount - a.overlapCount);

  const mockInterviews = catalog.mockInterviews
    .map((m) => ({
      id: m.id,
      title: m.title,
      skillId: m.skillId,
      skillName: skillMap.get(m.skillId)?.name || m.skillId,
      difficulty: m.difficulty,
      xpReward: m.xpReward,
      prompt: m.prompt,
      rubricPoints: m.rubricPoints,
      recommendedForCareer: m.targetCareerIds.includes(learner.careerGoalId),
    }))
    .sort((a, b) => Number(b.recommendedForCareer) - Number(a.recommendedForCareer));

  return {
    learnerId,
    careerGoalTitle: career?.title || learner.careerGoalId,
    readinessScore: gapReport?.readinessScore ?? 0,
    focusSkills: (gapReport?.items || [])
      .filter((i) => i.status !== 'Acquired')
      .slice(0, 4)
      .map((i) => ({ skillId: i.skillId, skillName: i.skillName, status: i.status })),
    aptitudeQuestions,
    technicalRounds,
    mockInterviews,
    history: {
      aptitudeAttempts: progress.aptitudeAttempts,
      technicalRoundAttempts: progress.technicalRoundAttempts,
      mockInterviewAttempts: progress.mockInterviewAttempts,
    },
  };
}

export function submitAptitudeTest(payload: {
  learnerId: string;
  answers: Array<{ questionId: string; selectedIndex: number }>;
}) {
  const catalog = getPlacementCatalog();
  const qMap = new Map(catalog.aptitudeQuestions.map((q) => [q.id, q]));

  let correct = 0;
  const results = [];
  for (const ans of payload.answers) {
    const q = qMap.get(ans.questionId);
    if (!q) continue;
    const isCorrect = q.correctIndex === ans.selectedIndex;
    if (isCorrect) correct += 1;
    results.push({
      questionId: q.id,
      topic: q.topic,
      isCorrect,
      selectedIndex: ans.selectedIndex,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
    });
  }

  const total = results.length;
  const scorePercent = total > 0 ? Math.round((correct / total) * 100) : 0;

  let progress = getOrCreateLearnerProgress(payload.learnerId);
  const xpRes = grantIdempotentXp(progress, 'placement:aptitude_core', scorePercent >= 50 ? 50 : 20);
  progress = xpRes.progress;

  const attempt = {
    id: `apt_${crypto.randomUUID().slice(0, 8)}`,
    type: 'aptitude' as const,
    title: 'Engineering & Maintenance Aptitude Test',
    scorePercent,
    xpAwarded: xpRes.awardedXp,
    completedAt: new Date().toISOString(),
    details: `Scored ${correct}/${total} (${scorePercent}%) across Quantitative, Logical & Data Interpretation.`,
  };
  progress.aptitudeAttempts = [attempt, ...progress.aptitudeAttempts].slice(0, 15);
  saveSingleLearnerProgress(progress);

  return {
    correct,
    total,
    scorePercent,
    awardedXp: xpRes.awardedXp,
    results,
    attempt,
    lmsWorkspace: getLmsWorkspace(payload.learnerId),
  };
}

export function submitTechnicalRound(payload: {
  learnerId: string;
  roundId: string;
  answers: Array<{ questionId: string; selectedIndex: number }>;
}) {
  const catalog = getPlacementCatalog();
  const round = catalog.technicalRounds.find((r) => r.id === payload.roundId);
  if (!round) return { error: `Technical round '${payload.roundId}' not found.` };

  const qMap = new Map(round.questions.map((q) => [q.id, q]));
  let correct = 0;
  const results = [];

  for (const ans of payload.answers) {
    const q = qMap.get(ans.questionId);
    if (!q) continue;
    const isCorrect = q.correctIndex === ans.selectedIndex;
    if (isCorrect) correct += 1;
    results.push({
      questionId: q.id,
      skillId: q.skillId,
      isCorrect,
      selectedIndex: ans.selectedIndex,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
    });
  }

  const total = results.length;
  const scorePercent = total > 0 ? Math.round((correct / total) * 100) : 0;

  let progress = getOrCreateLearnerProgress(payload.learnerId);
  const xpRes = grantIdempotentXp(
    progress,
    `placement:tech:${round.id}`,
    scorePercent >= 50 ? round.xpReward : 25,
  );
  progress = xpRes.progress;

  const attempt = {
    id: `tech_${crypto.randomUUID().slice(0, 8)}`,
    type: 'technical' as const,
    title: round.title,
    scorePercent,
    xpAwarded: xpRes.awardedXp,
    completedAt: new Date().toISOString(),
    details: `Technical screening score ${correct}/${total} (${scorePercent}%).`,
  };
  progress.technicalRoundAttempts = [attempt, ...progress.technicalRoundAttempts].slice(0, 15);
  saveSingleLearnerProgress(progress);

  return {
    roundTitle: round.title,
    correct,
    total,
    scorePercent,
    awardedXp: xpRes.awardedXp,
    results,
    attempt,
    lmsWorkspace: getLmsWorkspace(payload.learnerId),
  };
}

export function submitMockInterview(payload: {
  learnerId: string;
  interviewId: string;
  responseText: string;
}) {
  const catalog = getPlacementCatalog();
  const promptItem = catalog.mockInterviews.find((m) => m.id === payload.interviewId);
  if (!promptItem) return { error: `Mock interview '${payload.interviewId}' not found.` };

  const answer = payload.responseText.trim();
  if (answer.length < 35) {
    return { error: 'Please provide a structured interview answer of at least 35 characters.' };
  }

  const lower = answer.toLowerCase();
  const matchedKeywords = promptItem.expectedKeywords.filter((kw) =>
    lower.includes(kw.toLowerCase()),
  );
  const missingKeywords = promptItem.expectedKeywords.filter(
    (kw) => !lower.includes(kw.toLowerCase()),
  );

  const coverageRatio =
    promptItem.expectedKeywords.length > 0
      ? matchedKeywords.length / promptItem.expectedKeywords.length
      : 1;
  const scorePercent = Math.min(100, Math.max(30, Math.round(30 + coverageRatio * 70)));

  let progress = getOrCreateLearnerProgress(payload.learnerId);
  const xpRes = grantIdempotentXp(
    progress,
    `placement:mock:${promptItem.id}`,
    scorePercent >= 50 ? promptItem.xpReward : 25,
  );
  progress = xpRes.progress;

  const attempt = {
    id: `mock_${crypto.randomUUID().slice(0, 8)}`,
    type: 'mock_interview' as const,
    title: promptItem.title,
    scorePercent,
    xpAwarded: xpRes.awardedXp,
    completedAt: new Date().toISOString(),
    details: `Covered ${matchedKeywords.length}/${promptItem.expectedKeywords.length} rubric concepts (${scorePercent}%).`,
  };
  progress.mockInterviewAttempts = [attempt, ...progress.mockInterviewAttempts].slice(0, 15);
  saveSingleLearnerProgress(progress);

  return {
    interviewId: promptItem.id,
    title: promptItem.title,
    scorePercent,
    awardedXp: xpRes.awardedXp,
    matchedKeywords,
    missingKeywords: missingKeywords.slice(0, 5),
    rubricPoints: promptItem.rubricPoints,
    modelAnswer: promptItem.modelAnswer,
    attempt,
    lmsWorkspace: getLmsWorkspace(payload.learnerId),
  };
}
