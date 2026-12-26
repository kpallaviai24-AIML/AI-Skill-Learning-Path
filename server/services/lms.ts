import {
  getLearners,
  getLmsCatalog,
  getLmsProgressList,
  getSkills,
  saveLmsProgressList,
} from '../store.ts';
import { analyzeSkillGaps } from './member2.ts';
import type {
  AssignmentSubmissionRecord,
  DailyChallenge,
  LearnerLmsProgress,
  LmsCatalog,
  LmsCourse,
  LmsLesson,
} from '../types.ts';

export interface LevelInfo {
  level: number;
  title: string;
  currentXp: number;
  levelMinXp: number;
  nextLevelXp: number;
  xpToNextLevel: number;
  progressPercent: number;
}

const LEVEL_TIERS = [
  { level: 1, title: 'Novice', minXp: 0, nextXp: 100 },
  { level: 2, title: 'Apprentice', minXp: 100, nextXp: 250 },
  { level: 3, title: 'Practitioner', minXp: 250, nextXp: 500 },
  { level: 4, title: 'Specialist', minXp: 500, nextXp: 900 },
  { level: 5, title: 'Domain Master', minXp: 900, nextXp: 1500 },
];

export function computeLevelInfo(xp: number): LevelInfo {
  let tier = LEVEL_TIERS[0];
  for (const t of LEVEL_TIERS) {
    if (xp >= t.minXp) tier = t;
  }
  const span = Math.max(1, tier.nextXp - tier.minXp);
  const progressPercent = Math.min(100, Math.max(0, Math.round(((xp - tier.minXp) / span) * 100)));
  return {
    level: tier.level,
    title: tier.title,
    currentXp: xp,
    levelMinXp: tier.minXp,
    nextLevelXp: tier.nextXp,
    xpToNextLevel: Math.max(0, tier.nextXp - xp),
    progressPercent,
  };
}

function findStarterCourseForCareer(catalog: LmsCatalog, careerGoalId?: string): LmsCourse {
  if (careerGoalId) {
    const matched = catalog.courses.find((c) => c.targetCareerIds?.includes(careerGoalId));
    if (matched) return matched;
  }
  return catalog.courses[0];
}

function pickDailyChallengeForLearner(
  catalog: LmsCatalog,
  careerGoalId?: string,
  challengeId?: string,
): DailyChallenge {
  const pool = catalog.dailyChallenges && catalog.dailyChallenges.length > 0
    ? catalog.dailyChallenges
    : [catalog.dailyChallenge];

  if (challengeId) {
    const exact = pool.find((c) => c.id === challengeId);
    if (exact) return exact;
  }
  if (careerGoalId) {
    const matched = pool.find((c) => c.targetCareerIds?.includes(careerGoalId));
    if (matched) return matched;
  }
  return catalog.dailyChallenge;
}

export function getOrCreateLearnerProgress(learnerId: string): LearnerLmsProgress {
  const list = getLmsProgressList();
  const existing = list.find((p) => p.learnerId === learnerId);
  if (existing) return existing;

  const learner = getLearners().find((l) => l.id === learnerId);
  const catalog = getLmsCatalog();
  const starter = findStarterCourseForCareer(catalog, learner?.careerGoalId);

  const created: LearnerLmsProgress = {
    learnerId,
    xp: 0,
    awardedXpKeys: [],
    enrolledCourseIds: starter ? [starter.id] : [],
    completedLessonIds: [],
    activeCourseId: starter ? starter.id : null,
    weeklyGoalLessons: 5,
    streakDays: 0,
    longestStreak: 0,
    streakStartedAt: null,
    activeDates: [],
    assignmentSubmissions: [],
    attendedSessionIds: [],
    completedDailyChallengeIds: [],
    aptitudeAttempts: [],
    technicalRoundAttempts: [],
    mockInterviewAttempts: [],
  };
  list.push(created);
  saveLmsProgressList(list);
  return created;
}

export function saveSingleLearnerProgress(updated: LearnerLmsProgress): LearnerLmsProgress {
  const list = getLmsProgressList();
  const idx = list.findIndex((p) => p.learnerId === updated.learnerId);
  if (idx === -1) list.push(updated);
  else list[idx] = updated;
  saveLmsProgressList(list);
  return updated;
}

function recordStreakActivity(progress: LearnerLmsProgress): LearnerLmsProgress {
  const today = new Date().toISOString().slice(0, 10);
  const dates = Array.from(new Set([...progress.activeDates, today])).sort();
  let streakDays = progress.streakDays;
  let streakStartedAt = progress.streakStartedAt;
  if (!progress.activeDates.includes(today)) {
    streakDays = Math.max(1, progress.streakDays + 1);
    if (!streakStartedAt) streakStartedAt = today;
  }
  return {
    ...progress,
    activeDates: dates,
    streakDays,
    longestStreak: Math.max(progress.longestStreak, streakDays),
    streakStartedAt,
  };
}

export function grantIdempotentXp(
  progress: LearnerLmsProgress,
  xpKey: string,
  amount: number,
): { progress: LearnerLmsProgress; awardedXp: number } {
  if (amount <= 0 || progress.awardedXpKeys.includes(xpKey)) {
    return { progress, awardedXp: 0 };
  }
  return {
    progress: {
      ...progress,
      xp: progress.xp + amount,
      awardedXpKeys: [...progress.awardedXpKeys, xpKey],
    },
    awardedXp: amount,
  };
}

function countCourseLessons(course: LmsCourse): LmsLesson[] {
  return course.modules.flatMap((m) => m.lessons);
}

export function getAchievementsForLearner(progress: LearnerLmsProgress, learnerAssessmentCount: number) {
  const totalLessons = progress.completedLessonIds.length;
  const totalAssignments = progress.assignmentSubmissions.length;
  const totalPlacement =
    progress.aptitudeAttempts.length +
    progress.technicalRoundAttempts.length +
    progress.mockInterviewAttempts.length;

  return [
    {
      id: 'ach_first_lesson',
      title: 'First Core Lesson Completed',
      description: 'Complete your first interactive module lesson and check question.',
      xpBadge: 25,
      unlocked: totalLessons >= 1,
      progressText: `${Math.min(totalLessons, 1)} / 1 lessons`,
    },
    {
      id: 'ach_diagnostic',
      title: 'Evidence-Based Learner',
      description: 'Complete at least one diagnostic skill assessment quiz.',
      xpBadge: 40,
      unlocked: learnerAssessmentCount >= 1,
      progressText: `${Math.min(learnerAssessmentCount, 1)} / 1 quizzes`,
    },
    {
      id: 'ach_daily_challenge',
      title: 'Daily Challenge Winner',
      description: "Complete Today's adaptive engineering or ML challenge.",
      xpBadge: 100,
      unlocked: progress.completedDailyChallengeIds.length >= 1,
      progressText: `${Math.min(progress.completedDailyChallengeIds.length, 1)} / 1 challenge`,
    },
    {
      id: 'ach_assignment',
      title: 'Applied Technical Writer',
      description: 'Submit a structured technical or system design assignment.',
      xpBadge: 50,
      unlocked: totalAssignments >= 1,
      progressText: `${Math.min(totalAssignments, 1)} / 1 assignment`,
    },
    {
      id: 'ach_streak_3',
      title: 'Consistent Practitioner',
      description: 'Build an active learning streak of 3 days or reach 250 XP.',
      xpBadge: 75,
      unlocked: progress.longestStreak >= 3 || progress.xp >= 250,
      progressText: `${progress.longestStreak} / 3 day streak`,
    },
    {
      id: 'ach_placement',
      title: 'Placement Interview Ready',
      description: 'Complete an aptitude, technical, or structured mock interview round.',
      xpBadge: 80,
      unlocked: totalPlacement >= 1,
      progressText: `${Math.min(totalPlacement, 1)} / 1 placement round`,
    },
  ];
}

export function getLmsWorkspace(learnerId: string) {
  const catalog = getLmsCatalog();
  let progress = getOrCreateLearnerProgress(learnerId);
  const learners = getLearners();
  const learner = learners.find((l) => l.id === learnerId) || null;
  const skillMap = new Map(getSkills().map((s) => [s.id, s]));
  const gapReport = analyzeSkillGaps(learnerId);
  const gapSkillIds = new Set(
    (gapReport?.items || []).filter((i) => i.status !== 'Acquired').map((i) => i.skillId),
  );
  const careerGoalId = learner?.careerGoalId;

  // If learner switched career and hasn't enrolled in any career-matching course yet, auto-enroll the career starter course
  const careerStarter = findStarterCourseForCareer(catalog, careerGoalId);
  const hasCareerEnrolled = progress.enrolledCourseIds.some((id) => {
    const c = catalog.courses.find((cr) => cr.id === id);
    return Boolean(careerGoalId && c?.targetCareerIds?.includes(careerGoalId));
  });
  if (careerGoalId && careerStarter && !hasCareerEnrolled) {
    progress = {
      ...progress,
      enrolledCourseIds: Array.from(new Set([...progress.enrolledCourseIds, careerStarter.id])),
      activeCourseId: careerStarter.id,
    };
    saveSingleLearnerProgress(progress);
  }

  const coursesWithProgress = catalog.courses
    .map((course) => {
      const lessons = countCourseLessons(course);
      const completedCount = lessons.filter((l) => progress.completedLessonIds.includes(l.id)).length;
      const totalCount = lessons.length;
      const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
      const nextLesson = lessons.find((l) => !progress.completedLessonIds.includes(l.id)) || null;
      const enrolled = progress.enrolledCourseIds.includes(course.id);
      const status =
        !enrolled ? 'Available' : totalCount > 0 && completedCount === totalCount ? 'Completed' : 'In Progress';
      const recommendedForCareer = Boolean(
        (careerGoalId && course.targetCareerIds?.includes(careerGoalId)) ||
          course.skillsCovered.some((sid) => gapSkillIds.has(sid)),
      );

      return {
        ...course,
        recommendedForCareer,
        enrolled,
        completedLessons: completedCount,
        totalLessons: totalCount,
        progressPercent: percent,
        status,
        nextLesson: nextLesson ? { id: nextLesson.id, title: nextLesson.title } : null,
        skillNames: course.skillsCovered.map((id) => skillMap.get(id)?.name || id),
      };
    })
    .sort(
      (a, b) =>
        Number(b.recommendedForCareer) - Number(a.recommendedForCareer) ||
        Number(b.enrolled) - Number(a.enrolled),
    );

  const enrolledCourses = coursesWithProgress.filter((c) => c.enrolled);
  const activeCourse =
    enrolledCourses.find((c) => c.recommendedForCareer && c.id === progress.activeCourseId) ||
    enrolledCourses.find((c) => c.recommendedForCareer && c.progressPercent < 100) ||
    enrolledCourses.find((c) => c.id === progress.activeCourseId) ||
    enrolledCourses.find((c) => c.progressPercent < 100) ||
    enrolledCourses[0] ||
    coursesWithProgress[0];

  const submissionMap = new Map(progress.assignmentSubmissions.map((s) => [s.assignmentId, s]));
  const assignments = catalog.assignments
    .map((a) => {
      const sub = submissionMap.get(a.id) || null;
      const recommendedForCareer = Boolean(
        (careerGoalId && a.targetCareerIds?.includes(careerGoalId)) || gapSkillIds.has(a.skillId),
      );
      return {
        ...a,
        recommendedForCareer,
        skillName: skillMap.get(a.skillId)?.name || a.skillId,
        courseTitle: catalog.courses.find((c) => c.id === a.courseId)?.title || a.courseId,
        status: sub ? 'Submitted' : 'Pending',
        submission: sub,
      };
    })
    .sort((a, b) => Number(b.recommendedForCareer) - Number(a.recommendedForCareer));

  const relevantAssignments = assignments.filter((a) => a.recommendedForCareer);
  const statsPool = relevantAssignments.length > 0 ? relevantAssignments : assignments;
  const completedAssignmentsCount = statsPool.filter((a) => a.status === 'Submitted').length;
  const pendingAssignmentsCount = statsPool.length - completedAssignmentsCount;

  // Build XP Leaderboard combining real saved learners + labelled sample cohort
  const allSavedProgress = getLmsProgressList();
  const realEntries = learners.map((l) => {
    const p = allSavedProgress.find((pr) => pr.learnerId === l.id);
    const xp = p?.xp ?? 0;
    const lvl = computeLevelInfo(xp).level;
    return {
      id: l.id,
      name: l.name,
      xp,
      level: lvl,
      streakDays: p?.streakDays ?? 0,
      isCurrentLearner: l.id === learnerId,
      isSampleCohort: false,
    };
  });

  const combinedLeaderboard = [
    ...realEntries,
    ...catalog.sampleCohortLeaderboard.map((c) => ({ ...c, isCurrentLearner: false })),
  ]
    .sort((a, b) => b.xp - a.xp)
    .slice(0, 10);

  const activeDaily = pickDailyChallengeForLearner(catalog, careerGoalId);
  const sanitizedDailyChallenge = {
    id: activeDaily.id,
    title: activeDaily.title,
    difficulty: activeDaily.difficulty,
    xpReward: activeDaily.xpReward,
    skillId: activeDaily.skillId,
    skillName: skillMap.get(activeDaily.skillId)?.name || activeDaily.skillId,
    description: activeDaily.description,
    completed: progress.completedDailyChallengeIds.includes(activeDaily.id),
    questions: activeDaily.questions.map(({ correctIndex: _c, explanation: _e, ...q }) => q),
  };

  const sessions = catalog.sessions
    .map((s) => ({
      ...s,
      recommendedForCareer: Boolean(
        (careerGoalId && s.targetCareerIds?.includes(careerGoalId)) || gapSkillIds.has(s.skillId),
      ),
      skillName: skillMap.get(s.skillId)?.name || s.skillId,
      attended: progress.attendedSessionIds.includes(s.id),
    }))
    .sort((a, b) => Number(b.recommendedForCareer) - Number(a.recommendedForCareer));

  const levelInfo = computeLevelInfo(progress.xp);
  const achievements = getAchievementsForLearner(progress, learner?.assessmentHistory?.length || 0);

  return {
    learnerId,
    progress,
    levelInfo,
    activeCourse,
    courses: coursesWithProgress,
    assignments,
    assignmentStats: {
      total: statsPool.length,
      completed: completedAssignmentsCount,
      pending: pendingAssignmentsCount,
    },
    sessions,
    dailyChallenge: sanitizedDailyChallenge,
    achievements,
    leaderboard: combinedLeaderboard,
  };
}

export function enrollInCourse(learnerId: string, courseId: string) {
  const catalog = getLmsCatalog();
  const course = catalog.courses.find((c) => c.id === courseId);
  if (!course) return { error: `Course '${courseId}' not found.` };

  let progress = getOrCreateLearnerProgress(learnerId);
  if (!progress.enrolledCourseIds.includes(courseId)) {
    progress = {
      ...progress,
      enrolledCourseIds: [...progress.enrolledCourseIds, courseId],
      activeCourseId: courseId,
    };
    saveSingleLearnerProgress(progress);
  }
  return { course, workspace: getLmsWorkspace(learnerId) };
}

export function completeLmsLesson(payload: {
  learnerId: string;
  courseId: string;
  lessonId: string;
  checkAnswerIndex?: number;
}) {
  const catalog = getLmsCatalog();
  const course = catalog.courses.find((c) => c.id === payload.courseId);
  if (!course) return { error: `Course '${payload.courseId}' not found.` };

  const allLessons = countCourseLessons(course);
  const lesson = allLessons.find((l) => l.id === payload.lessonId);
  if (!lesson) return { error: `Lesson '${payload.lessonId}' not found.` };

  if (
    payload.checkAnswerIndex !== undefined &&
    payload.checkAnswerIndex !== lesson.checkCorrectIndex
  ) {
    return {
      error: `Check question answer incorrect. Review the lesson key points and try again.`,
      checkFailed: true,
    };
  }

  let progress = getOrCreateLearnerProgress(payload.learnerId);
  if (!progress.enrolledCourseIds.includes(course.id)) {
    progress.enrolledCourseIds = [...progress.enrolledCourseIds, course.id];
  }
  if (!progress.completedLessonIds.includes(lesson.id)) {
    progress.completedLessonIds = [...progress.completedLessonIds, lesson.id];
  }
  progress.activeCourseId = course.id;
  progress = recordStreakActivity(progress);

  const xpResult = grantIdempotentXp(progress, `lesson:${lesson.id}`, lesson.xpReward);
  progress = xpResult.progress;
  saveSingleLearnerProgress(progress);

  return {
    lessonTitle: lesson.title,
    awardedXp: xpResult.awardedXp,
    workspace: getLmsWorkspace(payload.learnerId),
  };
}

export function submitLmsAssignment(payload: {
  learnerId: string;
  assignmentId: string;
  submissionText: string;
}) {
  const catalog = getLmsCatalog();
  const assignment = catalog.assignments.find((a) => a.id === payload.assignmentId);
  if (!assignment) return { error: `Assignment '${payload.assignmentId}' not found.` };

  const text = payload.submissionText.trim();
  if (text.length < 30) {
    return { error: 'Please write a structured technical response of at least 30 characters.' };
  }

  const lower = text.toLowerCase();
  const matchedConcepts = assignment.expectedConcepts.filter((k) => lower.includes(k.toLowerCase()));
  const missingConcepts = assignment.expectedConcepts.filter((k) => !lower.includes(k.toLowerCase()));
  const ratio =
    assignment.expectedConcepts.length > 0
      ? matchedConcepts.length / assignment.expectedConcepts.length
      : 1;
  const score = Math.max(40, Math.min(assignment.maxScore, Math.round(40 + ratio * 60)));

  const record: AssignmentSubmissionRecord = {
    assignmentId: assignment.id,
    submissionText: text,
    submittedAt: new Date().toISOString(),
    score,
    matchedConcepts,
    missingConcepts,
    feedback:
      missingConcepts.length === 0
        ? 'All expected core technical concepts addressed.'
        : `Covered ${matchedConcepts.length}/${assignment.expectedConcepts.length} target concepts. Consider also detailing: ${missingConcepts.slice(0, 3).join(', ')}.`,
  };

  let progress = getOrCreateLearnerProgress(payload.learnerId);
  const filtered = progress.assignmentSubmissions.filter((s) => s.assignmentId !== assignment.id);
  progress = {
    ...progress,
    assignmentSubmissions: [record, ...filtered],
  };
  progress = recordStreakActivity(progress);
  const xpResult = grantIdempotentXp(progress, `assign:${assignment.id}`, assignment.xpReward);
  progress = xpResult.progress;
  saveSingleLearnerProgress(progress);

  return {
    submission: record,
    awardedXp: xpResult.awardedXp,
    workspace: getLmsWorkspace(payload.learnerId),
  };
}

export function submitDailyChallenge(payload: {
  learnerId: string;
  challengeId?: string;
  answers: Array<{ questionId: string; selectedIndex: number }>;
}) {
  const catalog = getLmsCatalog();
  const learner = getLearners().find((l) => l.id === payload.learnerId);
  const challenge = pickDailyChallengeForLearner(
    catalog,
    learner?.careerGoalId,
    payload.challengeId,
  );

  let correctCount = 0;
  const graded = challenge.questions.map((q) => {
    const ans = payload.answers.find((a) => a.questionId === q.id);
    const selectedIndex = ans?.selectedIndex ?? -1;
    const isCorrect = selectedIndex === q.correctIndex;
    if (isCorrect) correctCount += 1;
    return {
      questionId: q.id,
      isCorrect,
      selectedIndex,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
    };
  });

  const passed = correctCount >= Math.ceil(challenge.questions.length * 0.66);
  let progress = getOrCreateLearnerProgress(payload.learnerId);
  let awardedXp = 0;

  if (passed) {
    if (!progress.completedDailyChallengeIds.includes(challenge.id)) {
      progress.completedDailyChallengeIds = [...progress.completedDailyChallengeIds, challenge.id];
    }
    progress = recordStreakActivity(progress);
    const xpRes = grantIdempotentXp(progress, `daily:${challenge.id}`, challenge.xpReward);
    progress = xpRes.progress;
    awardedXp = xpRes.awardedXp;
    saveSingleLearnerProgress(progress);
  }

  return {
    passed,
    correctCount,
    totalQuestions: challenge.questions.length,
    awardedXp,
    graded,
    workspace: getLmsWorkspace(payload.learnerId),
  };
}

export function updateWeeklyGoal(learnerId: string, weeklyGoalLessons: number) {
  const safeGoal = Math.max(1, Math.min(20, Math.round(weeklyGoalLessons)));
  const progress = getOrCreateLearnerProgress(learnerId);
  progress.weeklyGoalLessons = safeGoal;
  saveSingleLearnerProgress(progress);
  return getLmsWorkspace(learnerId);
}

export function markSessionAttended(learnerId: string, sessionId: string) {
  const catalog = getLmsCatalog();
  const session = catalog.sessions.find((s) => s.id === sessionId);
  if (!session) return { error: `Session '${sessionId}' not found.` };

  let progress = getOrCreateLearnerProgress(learnerId);
  if (!progress.attendedSessionIds.includes(sessionId)) {
    progress.attendedSessionIds = [...progress.attendedSessionIds, sessionId];
  }
  progress = recordStreakActivity(progress);
  const xpRes = grantIdempotentXp(progress, `session:${sessionId}`, 20);
  progress = xpRes.progress;
  saveSingleLearnerProgress(progress);

  return {
    awardedXp: xpRes.awardedXp,
    workspace: getLmsWorkspace(learnerId),
  };
}
