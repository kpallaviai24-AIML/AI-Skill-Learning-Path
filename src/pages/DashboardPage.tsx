import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Clock,
  Flame,
  Map,
  PlayCircle,
  Sparkles,
  Target,
  UserCheck,
} from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api';
import { computeProfileCompletion } from '../utils/navigation';
import { WeeklyGoalCard } from '../components/WeeklyGoalCard';
import type { StudentRouteView } from '../utils/navigation';
import type {
  ActivityLogEntry,
  AssignedAssessmentForLearner,
  LearnerHomeStatsResponse,
  LearnerProfile,
  LearningPathResult,
  SkillGapReport,
} from '../types';

interface DashboardPageProps {
  learner: LearnerProfile;
  careerTitle: string;
  gapReport: SkillGapReport | null;
  roadmap: LearningPathResult | null;
  recentActivity: ActivityLogEntry[];
  assignedAssessments?: AssignedAssessmentForLearner[];
  onNavigateView: (
    view: StudentRouteView,
    params?: Record<string, string | undefined | null>,
  ) => void;
  onLearnerUpdated: (updated: LearnerProfile) => Promise<void> | void;
}

export function DashboardPage({
  learner,
  careerTitle,
  gapReport,
  roadmap,
  recentActivity,
  assignedAssessments = [],
  onNavigateView,
  onLearnerUpdated,
}: DashboardPageProps) {
  const [homeData, setHomeData] = useState<LearnerHomeStatsResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getMeHome()
      .then((res) => {
        if (!cancelled) setHomeData(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [learner.id]);

  const firstName = learner.name.trim().split(/\s+/)[0] || 'Student';
  const profileCompletion = computeProfileCompletion(learner);
  const attemptsCount = learner.assessmentHistory?.length || 0;
  const hasQuizAssessedSkills = learner.skills.some((s) => s.assessedLevel !== null);
  const hasAttemptedAssessment = attemptsCount > 0 || hasQuizAssessedSkills;

  const stages = roadmap?.stages || [];
  const acquiredCount = roadmap?.acquiredSkipped.length || 0;
  const completedStages = stages.filter((s) => s.status === 'Completed');
  const ongoingStages = stages.filter((s) => s.status === 'In progress');
  const totalSkills = acquiredCount + stages.length;
  const totalCompleted = acquiredCount + completedStages.length;
  const progressPercent =
    totalSkills > 0
      ? Math.round((totalCompleted / totalSkills) * 100)
      : roadmap?.completionPercentage || 0;

  // Next eligible skill based on prerequisites
  const eligibleNextStage =
    ongoingStages[0] ||
    stages.find(
      (s) => s.status !== 'Completed' && s.prerequisites.every((p) => p.met),
    ) ||
    stages.find((s) => s.status !== 'Completed') ||
    null;

  const allCompleted =
    profileCompletion.isComplete &&
    hasAttemptedAssessment &&
    totalSkills > 0 &&
    totalCompleted >= totalSkills;

  // Clear Next-Step System (shows only the most relevant next action + secondary shortcut)
  let nextAction: {
    badge: string;
    title: string;
    description: string;
    primaryLabel: string;
    primaryAction: () => void;
    secondaryLabel?: string;
    secondaryAction?: () => void;
  };

  if (!profileCompletion.isComplete) {
    nextAction = {
      badge: 'Step 1 of 5',
      title: 'Complete your profile first',
      description: `Add your missing details (${profileCompletion.missingLabels.join(', ')}) so we can generate an accurate skill test and learning path.`,
      primaryLabel: 'Complete Profile',
      primaryAction: () => onNavigateView('profile'),
    };
  } else if (!hasAttemptedAssessment) {
    nextAction = {
      badge: 'Step 2 of 5',
      title: 'Take your skill test',
      description:
        'Answer a short set of questions for your target role to identify your strengths and exact learning gaps.',
      primaryLabel: 'Start Skill Test',
      primaryAction: () => onNavigateView('assessment'),
      secondaryLabel: 'Review Profile',
      secondaryAction: () => onNavigateView('profile'),
    };
  } else if (allCompleted) {
    nextAction = {
      badge: 'Path Complete',
      title: 'You completed every skill for this role',
      description:
        'Retake the skill test to verify your mastery or explore additional courses and resources.',
      primaryLabel: 'Retake Assessment',
      primaryAction: () => onNavigateView('assessment'),
      secondaryLabel: 'Explore Resources',
      secondaryAction: () => onNavigateView('resources'),
    };
  } else if (ongoingStages.length > 0 && eligibleNextStage) {
    nextAction = {
      badge: 'In Progress',
      title: `Continue learning ${eligibleNextStage.skillName}`,
      description: `Pick up right where you left off in your personalised path for ${careerTitle || 'your target role'}.`,
      primaryLabel: 'Continue Learning',
      primaryAction: () => onNavigateView('roadmap', { focus: eligibleNextStage.skillId }),
      secondaryLabel: attemptsCount > 0 ? 'View Results' : 'View Learning Path',
      secondaryAction: () =>
        attemptsCount > 0
          ? onNavigateView('assessment-results')
          : onNavigateView('roadmap'),
    };
  } else if (stages.length > 0) {
    nextAction = {
      badge: 'Ready to Start',
      title: 'Your learning path is ready',
      description: eligibleNextStage
        ? `Start with ${eligibleNextStage.skillName} — ordered by prerequisites for ${careerTitle || 'your target role'}.`
        : 'Open your personalised sequence of skills and recommended free resources.',
      primaryLabel: 'View Learning Path',
      primaryAction: () =>
        onNavigateView(
          'roadmap',
          eligibleNextStage ? { focus: eligibleNextStage.skillId } : undefined,
        ),
      secondaryLabel: attemptsCount > 0 ? 'View Results' : 'Retake Skill Test',
      secondaryAction: () =>
        onNavigateView(attemptsCount > 0 ? 'assessment-results' : 'assessment'),
    };
  } else {
    nextAction = {
      badge: 'Next Step',
      title: 'View your learning path',
      description: 'Review your recommended skills and resources based on your profile.',
      primaryLabel: 'View Learning Path',
      primaryAction: () => onNavigateView('roadmap'),
      secondaryLabel: 'Start Skill Test',
      secondaryAction: () => onNavigateView('assessment'),
    };
  }

  const recentCompletedNames = [
    ...completedStages.map((s) => s.skillName),
    ...(roadmap?.acquiredSkipped.map((s) => s.skillName) || []),
  ].slice(0, 4);

  const visibleActivity = recentActivity.slice(0, 4);
  const savedCount = learner.bookmarkedCourseIds?.length || 0;

  return (
    <div className="space-y-6">
      {/* Welcome & Smart Next-Step Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
              {nextAction.badge}
            </span>
            <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-slate-100">
              Welcome, {firstName}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 flex items-center gap-2">
              <Target className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
              <span>
                Career goal:{' '}
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {careerTitle || 'Not selected yet'}
                </span>
              </span>
            </p>
            <div className="pt-1">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {nextAction.title}
              </p>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                {nextAction.description}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={nextAction.primaryAction}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
            >
              <span>{nextAction.primaryLabel}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            {nextAction.secondaryLabel && nextAction.secondaryAction && (
              <button
                type="button"
                onClick={nextAction.secondaryAction}
                className="px-4 py-2.5 text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {nextAction.secondaryLabel}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 8 Real Learning KPIs */}
      {homeData && (
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Enrolled Courses', value: homeData.stats.enrolledCourses },
            { label: 'Active Courses', value: homeData.stats.activeCourses },
            { label: 'Completed Courses', value: homeData.stats.completedCourses },
            { label: 'Pending Assessments', value: homeData.stats.pendingAssessments },
            { label: 'Completed Assessments', value: homeData.stats.completedAssessments },
            { label: 'Total Learning Hours', value: `${homeData.stats.totalLearningHours}h` },
            { label: 'Current XP', value: homeData.stats.xp },
            {
              label: 'Learning Streak',
              value: `${homeData.stats.streakDays}d`,
              icon: <Flame className="w-3.5 h-3.5 text-amber-500 inline ml-1" />,
            },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
            >
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {kpi.label}
              </p>
              <p className="font-display font-bold text-xl text-slate-900 dark:text-slate-100 mt-1 tabular-nums flex items-center">
                {kpi.value}
                {'icon' in kpi ? kpi.icon : null}
              </p>
            </div>
          ))}
        </section>
      )}

      {/* Continue Learning Course Cards */}
      {homeData && homeData.courseSummaries.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              Continue Learning
            </h3>
            <button
              type="button"
              onClick={() => onNavigateView('my-courses')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              View All Courses
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {homeData.courseSummaries
              .filter((c) => c.enrolled)
              .concat(homeData.courseSummaries.filter((c) => !c.enrolled))
              .slice(0, 3)
              .map((c) => (
                <article
                  key={c.courseId}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                        {c.code}
                      </span>
                      <span>{c.difficulty}</span>
                    </div>
                    <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100 line-clamp-1">
                      {c.title}
                    </h4>
                    <p className="text-xs text-slate-500">{c.instructor}</p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs tabular-nums">
                      <span className="text-slate-500">
                        {c.completedLessons}/{c.totalLessons} lessons
                      </span>
                      <span className="font-semibold">{c.completionPercent}%</span>
                    </div>
                    <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-700 rounded-full"
                        style={{ width: `${c.completionPercent}%` }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigateView('course-player', {
                        courseId: c.courseId,
                        ...(c.nextLessonId ? { lessonId: c.nextLessonId } : {}),
                      })
                    }
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950/60 cursor-pointer"
                  >
                    <PlayCircle className="w-3.5 h-3.5" />
                    {c.enrolled ? 'Continue Learning' : 'Preview Course'}
                  </button>
                </article>
              ))}
          </div>
        </section>
      )}

      {/* Profile Completion + Overall Progress */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Profile Completion Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                  <span>Profile Completion</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {profileCompletion.completedCount} of {profileCompletion.totalCount} required items
                </p>
              </div>
              <span
                className={`font-display font-bold text-xl tabular-nums ${
                  profileCompletion.isComplete
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {profileCompletion.percent}%
              </span>
            </div>

            <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  profileCompletion.isComplete
                    ? 'bg-emerald-600 dark:bg-emerald-500'
                    : 'bg-amber-500'
                }`}
                style={{ width: `${profileCompletion.percent}%` }}
              />
            </div>

            <ul className="space-y-1.5 pt-1">
              {profileCompletion.items.map((item) => (
                <li key={item.key} className="flex items-center gap-2 text-xs">
                  {item.done ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <Circle className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
                  )}
                  <span
                    className={
                      item.done
                        ? 'text-slate-700 dark:text-slate-200'
                        : 'text-amber-700 dark:text-amber-300 font-medium'
                    }
                  >
                    {item.label}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={() => onNavigateView('profile')}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline text-left cursor-pointer"
          >
            {profileCompletion.isComplete ? 'Update Profile' : 'Complete Profile Now'}
          </button>
        </div>

        {/* Overall Progress Card */}
        <div className="md:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                  Overall Progress
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {profileCompletion.isComplete
                    ? `${totalCompleted} of ${totalSkills} skills completed`
                    : 'Complete your profile to unlock your personalised skill count'}
                </p>
              </div>
              <span className="font-display font-bold text-2xl text-blue-700 dark:text-blue-400 tabular-nums">
                {profileCompletion.isComplete ? `${progressPercent}%` : '—'}
              </span>
            </div>

            <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-700 dark:bg-blue-500 rounded-full transition-all duration-300"
                style={{
                  width: `${
                    profileCompletion.isComplete
                      ? Math.max(0, Math.min(100, progressPercent))
                      : 0
                  }%`,
                }}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">Skills left</p>
                <p className="font-semibold text-base text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {profileCompletion.isComplete
                    ? Math.max(0, stages.length - completedStages.length)
                    : '—'}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">In progress</p>
                <p className="font-semibold text-base text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {ongoingStages.length}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">Tests taken</p>
                <p className="font-semibold text-base text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {attemptsCount}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">Saved courses</p>
                <p className="font-semibold text-base text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {savedCount}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs sm:text-sm">
            <div className="flex flex-wrap items-center gap-4">
              {profileCompletion.isComplete && (
                <button
                  type="button"
                  onClick={() =>
                    onNavigateView(
                      'roadmap',
                      eligibleNextStage ? { focus: eligibleNextStage.skillId } : undefined,
                    )
                  }
                  className="inline-flex items-center gap-1.5 font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  <Map className="w-3.5 h-3.5" />
                  My Learning Path
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigateView('resources', savedCount > 0 ? { tab: 'saved' } : undefined)}
                className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 hover:underline cursor-pointer"
              >
                <Bookmark className="w-3.5 h-3.5" />
                {savedCount > 0 ? `Saved Resources (${savedCount})` : 'Courses & Resources'}
              </button>
              {attemptsCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateView('assessment-results')}
                  className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 hover:underline cursor-pointer"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  Latest Results
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigateView('progress')}
              className="font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              View Progress
            </button>
          </div>
        </div>
      </section>

      {/* Assigned Assessments from Instructors / Admin */}
      {assignedAssessments.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900/60 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <span>Assigned Assessments ({assignedAssessments.length})</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tests assigned to your account with due dates and evaluation feedback.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateView('assessment')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Open All Assessments
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {assignedAssessments.slice(0, 4).map(({ assignment, assessment, latestSubmission }) => {
              const status = assignment.status;
              const isDone =
                status === 'Evaluated' || status === 'Passed' || status === 'Failed';
              const isReview = status === 'Under Review' || status === 'Submitted';
              const isCancelled = status === 'Cancelled' || status === 'Expired';
              return (
                <div
                  key={assignment.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {assessment.title}
                      </p>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          status === 'Passed' || status === 'Evaluated'
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                            : status === 'Failed'
                              ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                              : isReview
                                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                                : isCancelled
                                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                                  : 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                        }`}
                      >
                        {status}
                      </span>
                      {assignment.priority !== 'Normal' && (
                        <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                          {assignment.priority} priority
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {assignment.dueDate
                        ? `Due ${new Date(assignment.dueDate).toLocaleDateString()}`
                        : 'No deadline'}{' '}
                      · {assessment.questions.length} question(s) · Passing {assessment.passingScore}%
                      {latestSubmission && isDone && ` · Score: ${latestSubmission.scorePercent}%`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateView('assessment')}
                    className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                  >
                    <span>
                      {isDone
                        ? 'View Feedback'
                        : isReview
                          ? 'View Status'
                          : isCancelled
                            ? 'Details'
                            : 'Start Assessment'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Weekly Learning Goals */}
      <WeeklyGoalCard learner={learner} onLearnerUpdated={onLearnerUpdated} />

      {/* Monthly Study Hours + Personalised Shortcuts */}
      {homeData && (
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                Monthly Learning Hours
              </h3>
              <span className="text-xs text-slate-500">Last 6 months</span>
            </div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={homeData.monthlyHours}>
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} width={32} />
                  <Tooltip />
                  <Bar dataKey="hours" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                Quick Tools
              </h3>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => onNavigateView('planner')}
                  className="w-full text-left px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Open Personal Learning Planner
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateView('calendar')}
                  className="w-full text-left px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  View Learning Calendar
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateView('skill-gaps')}
                  className="w-full text-left px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Inspect Skill Gap Analysis
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateView('tutor')}
                  className="w-full text-left px-3 py-2 text-xs font-medium rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Ask AI Learning Tutor
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Ongoing & Completed Skills + Recent Activity */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              Ongoing &amp; Completed Skills
            </h3>
            {gapReport && (
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {acquiredCount} already known
              </span>
            )}
          </div>

          {ongoingStages.length === 0 && recentCompletedNames.length === 0 ? (
            <div className="space-y-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                You have not started learning any skills yet.
              </p>
              <button
                type="button"
                onClick={() =>
                  onNavigateView(profileCompletion.isComplete ? 'roadmap' : 'profile')
                }
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {profileCompletion.isComplete ? 'Go to My Learning Path' : 'Complete Your Profile'}
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {ongoingStages.slice(0, 3).map((s) => (
                <li
                  key={s.skillId}
                  className="py-2.5 flex items-center justify-between gap-3 text-sm"
                >
                  <button
                    type="button"
                    onClick={() => onNavigateView('roadmap', { focus: s.skillId })}
                    className="flex items-center gap-2.5 text-slate-800 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400 min-w-0 cursor-pointer text-left"
                  >
                    <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="truncate">{s.skillName}</span>
                  </button>
                  <span className="text-xs text-blue-700 dark:text-blue-400 shrink-0">
                    In Progress
                  </span>
                </li>
              ))}
              {recentCompletedNames.map((name) => (
                <li
                  key={name}
                  className="py-2.5 flex items-center justify-between gap-3 text-sm"
                >
                  <span className="flex items-center gap-2.5 text-slate-800 dark:text-slate-200 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="truncate">{name}</span>
                  </span>
                  <span className="text-xs text-emerald-700 dark:text-emerald-400 shrink-0">
                    Completed
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
            Recent Activity
          </h3>

          {visibleActivity.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Your profile updates, skill tests, study logs, and completed skills will appear here.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleActivity.map((item) => (
                <li key={item.id} className="py-2.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {item.action}
                    </span>
                    <span className="text-xs text-slate-400 shrink-0 tabular-nums">
                      {new Date(item.timestamp).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {item.details}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
