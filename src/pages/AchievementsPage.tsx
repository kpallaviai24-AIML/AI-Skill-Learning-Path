import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  Bookmark,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  History,
  RotateCcw,
} from 'lucide-react';
import { api } from '../api';
import { PageHeader } from '../components/PageHeader';
import { WeeklyGoalCard } from '../components/WeeklyGoalCard';
import type { StudentRouteView } from '../utils/navigation';
import type {
  ActivityLogEntry,
  CertificateRecord,
  LearnerHomeStatsResponse,
  LearnerProfile,
  LearningPathResult,
  SkillGapReport,
} from '../types';

interface AchievementsPageProps {
  learner: LearnerProfile;
  careerTitle: string;
  roadmap: LearningPathResult | null;
  gapReport: SkillGapReport | null;
  recentActivity: ActivityLogEntry[];
  onNavigateView: (
    view: StudentRouteView,
    params?: Record<string, string | undefined | null>,
  ) => void;
  onLearnerUpdated: (updated: LearnerProfile) => Promise<void> | void;
  onBack: () => void;
}

export function AchievementsPage({
  learner,
  careerTitle,
  roadmap,
  recentActivity,
  onNavigateView,
  onLearnerUpdated,
  onBack,
}: AchievementsPageProps) {
  const [certs, setCerts] = useState<CertificateRecord[]>([]);
  const [courseSummaries, setCourseSummaries] = useState<LearnerHomeStatsResponse['courseSummaries']>([]);
  const [certMsg, setCertMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      api.getMyCertificates().catch(() => ({ certificates: [] as CertificateRecord[] })),
      api.getMeHome().catch(() => null),
    ]).then(([certRes, home]) => {
      setCerts(certRes.certificates);
      if (home) setCourseSummaries(home.courseSummaries);
    });
  }, [learner.id]);

  const handleClaimCert = async (courseId: string) => {
    setCertMsg(null);
    try {
      const res = await api.issueCertificate(courseId);
      setCerts((prev) =>
        prev.some((c) => c.id === res.certificate.id) ? prev : [res.certificate, ...prev],
      );
      setCertMsg(`Certificate issued: ${res.certificate.certificateCode}`);
    } catch (err) {
      setCertMsg(err instanceof Error ? err.message : 'Complete all lessons to unlock this certificate.');
    }
  };

  const stages = roadmap?.stages || [];
  const acquired = roadmap?.acquiredSkipped || [];
  const completedStages = stages.filter((s) => s.status === 'Completed');
  const inProgressStages = stages.filter((s) => s.status === 'In progress');
  const skillsCompleted = acquired.length + completedStages.length;
  const totalSkills = acquired.length + stages.length;
  const skillsRemaining = Math.max(0, totalSkills - skillsCompleted);
  const progressPercent = totalSkills > 0 ? Math.round((skillsCompleted / totalSkills) * 100) : 0;

  const history = learner.assessmentHistory || [];
  const testsTaken = history.length;
  const latestAttempt = history[0] || null;
  const previousAttempt = history[1] || null;
  const savedCount = learner.bookmarkedCourseIds?.length || 0;

  const milestones = [
    {
      id: 'profile',
      title: 'Profile Completed',
      description: 'Saved your education details and career goal.',
      unlocked:
        learner.profileCompleted !== false &&
        Boolean(learner.department && learner.careerGoalId),
    },
    {
      id: 'test',
      title: 'First Skill Test Done',
      description: 'Completed a skill test for your target role.',
      unlocked: testsTaken > 0,
    },
    {
      id: 'started',
      title: 'Learning Started',
      description: 'Marked your first skill as In Progress or Completed.',
      unlocked: inProgressStages.length > 0 || completedStages.length > 0,
    },
    {
      id: 'first-skill',
      title: 'First Skill Completed',
      description: 'Finished at least one skill on your path.',
      unlocked: skillsCompleted >= 1,
    },
    {
      id: 'halfway',
      title: 'Halfway There',
      description: 'Reached 50% overall progress.',
      unlocked: totalSkills > 0 && progressPercent >= 50,
    },
    {
      id: 'complete',
      title: 'Path Completed',
      description: 'Completed every skill for your target role.',
      unlocked: totalSkills > 0 && progressPercent >= 100,
    },
  ];

  const recentlyCompleted = [
    ...completedStages.map((s) => s.skillName),
    ...acquired.map((s) => s.skillName),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        sectionLabel="Step 6 · My Progress"
        title="My Progress"
        subtitle="Track your completed skills, weekly goals, assessment history, and milestones."
        breadcrumbs={[
          { label: 'Dashboard', onClick: () => onNavigateView('dashboard') },
          { label: 'My Progress' },
        ]}
        onBack={onBack}
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigateView('roadmap')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              <span>View Learning Path</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('assessment')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Retake Skill Test</span>
            </button>
          </>
        }
      />

      {/* Summary Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Skills Completed</p>
          <p className="font-display font-bold text-2xl text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            {skillsCompleted}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Skills Remaining</p>
          <p className="font-display font-bold text-2xl text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            {skillsRemaining}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Overall Progress</p>
          <p className="font-display font-bold text-2xl text-blue-700 dark:text-blue-400 mt-1 tabular-nums">
            {progressPercent}%
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Saved Resources</p>
          <button
            type="button"
            onClick={() => onNavigateView('resources', { tab: 'saved' })}
            className="font-display font-bold text-2xl text-slate-900 dark:text-slate-100 hover:text-blue-700 dark:hover:text-blue-400 mt-1 tabular-nums inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>{savedCount}</span>
            <Bookmark className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </button>
        </div>
      </section>

      {/* Overall Progress Bar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              {careerTitle || roadmap?.careerGoalTitle || 'Learning Goal'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {skillsCompleted} of {totalSkills} skills completed
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateView('dashboard')}
            className="text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Return to Dashboard
          </button>
        </div>
        <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-blue-700 dark:bg-blue-500 rounded-full transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </section>

      {/* Weekly Learning Goals */}
      <WeeklyGoalCard learner={learner} onLearnerUpdated={onLearnerUpdated} />

      {/* Assessment History & Comparison */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              Assessment History ({testsTaken})
            </h3>
          </div>
          {latestAttempt && (
            <button
              type="button"
              onClick={() => onNavigateView('assessment-results')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              View Full Results
            </button>
          )}
        </div>

        {!latestAttempt ? (
          <div className="space-y-3 py-2">
            <p className="text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-slate-400 shrink-0" />
              <span>
                You have not attempted a skill test yet. Complete one to start tracking your score history.
              </span>
            </p>
            <button
              type="button"
              onClick={() => onNavigateView('assessment')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              <span>Start Skill Test</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {previousAttempt && (
              <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                Latest: <strong className="text-slate-900 dark:text-slate-100">{latestAttempt.scorePercent}%</strong> vs Previous:{' '}
                <strong className="text-slate-900 dark:text-slate-100">{previousAttempt.scorePercent}%</strong> (
                {latestAttempt.scorePercent - previousAttempt.scorePercent >= 0 ? '+' : ''}
                {latestAttempt.scorePercent - previousAttempt.scorePercent}%)
              </p>
            )}
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {history.slice(0, 5).map((att, idx) => (
                <li
                  key={att.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <div className="space-y-0.5">
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      {idx === 0 ? 'Latest Attempt' : `Attempt #${history.length - idx}`}
                      {att.careerGoalTitle ? ` · ${att.careerGoalTitle}` : ''}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {new Date(att.attemptedAt).toLocaleDateString()} · {att.totalCorrect}/
                      {att.totalQuestions} correct
                    </p>
                  </div>
                  <span className="font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                    {att.scorePercent}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Current Activity & Recently Completed */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
            Current Activity
          </h3>
          {inProgressStages.length === 0 && recentActivity.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Nothing in progress right now. Pick your next skill in My Learning Path.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {inProgressStages.map((stage) => (
                <li
                  key={stage.skillId}
                  className="py-2.5 flex items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200"
                >
                  <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <button
                    type="button"
                    onClick={() => onNavigateView('roadmap', { focus: stage.skillId })}
                    className="hover:text-blue-700 dark:hover:text-blue-400 hover:underline cursor-pointer text-left"
                  >
                    {stage.skillName}
                  </button>
                </li>
              ))}
              {inProgressStages.length === 0 &&
                recentActivity.slice(0, 3).map((item) => (
                  <li key={item.id} className="py-2.5 space-y-0.5">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      {item.action}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{item.details}</p>
                  </li>
                ))}
            </ul>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
            Completed Skills
          </h3>
          {recentlyCompleted.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Complete a skill on your learning path to see it listed here.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentlyCompleted.slice(0, 6).map((skillName) => (
                <li
                  key={skillName}
                  className="py-2.5 flex items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>{skillName}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Milestones */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
          Milestones
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {milestones.map((m) => (
            <div
              key={m.id}
              className={`p-4 rounded-xl border space-y-1 ${
                m.unlocked
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900'
                  : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <Award
                  className={`w-4 h-4 shrink-0 ${
                    m.unlocked
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {m.title}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">{m.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Earned Certificates */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              Certificates
            </h3>
            <p className="text-xs text-slate-500">
              Certificates are issued automatically once you finish 100% of a course&apos;s lessons.
            </p>
          </div>
        </div>
        {certMsg && (
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">{certMsg}</p>
        )}
        {certs.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {certs.map((c) => (
              <div
                key={c.id}
                className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm">{c.courseTitle}</p>
                    <p className="text-xs text-slate-500 font-mono">ID: {c.certificateCode}</p>
                  </div>
                  <Award className="w-5 h-5 text-emerald-600 shrink-0" />
                </div>
                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="text-slate-500">
                    Issued {new Date(c.completedAt).toLocaleDateString()}
                  </span>
                  <a
                    href={c.verificationPath}
                    className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    Verify <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
        {courseSummaries.filter((c) => c.completionPercent >= 100 && !certs.some((cert) => cert.courseId === c.courseId)).length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Ready to Claim</p>
            {courseSummaries
              .filter((c) => c.completionPercent >= 100 && !certs.some((cert) => cert.courseId === c.courseId))
              .map((c) => (
                <div key={c.courseId} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-700 text-sm">
                  <span>{c.title}</span>
                  <button
                    type="button"
                    onClick={() => handleClaimCert(c.courseId)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    Claim Certificate
                  </button>
                </div>
              ))}
          </div>
        )}
        {certs.length === 0 && courseSummaries.every((c) => c.completionPercent < 100) && (
          <p className="text-sm text-slate-500">
            Complete all lessons in any enrolled course to unlock your first verified certificate.
          </p>
        )}
      </section>
    </div>
  );
}
