import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ExternalLink,
  GitBranch,
  Info,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { api } from '../api';
import { isSafeExternalUrl } from '../constants/profileOptions';
import { PageHeader } from '../components/PageHeader';
import { computeProfileCompletion } from '../utils/navigation';
import type { StudentRouteView } from '../utils/navigation';
import type {
  LearnerProfile,
  LearningPathResult,
  RoadmapStage,
  StageProgressStatus,
} from '../types';

interface LearningRoadmapPageProps {
  learner: LearnerProfile;
  careerTitle: string;
  roadmap: LearningPathResult | null;
  routeParams: URLSearchParams;
  onRoadmapUpdated: (updatedLearner: LearnerProfile, updatedRoadmap: LearningPathResult) => void;
  onLearnerUpdated: (updated: LearnerProfile) => Promise<void> | void;
  onNavigateView: (
    view: StudentRouteView,
    params?: Record<string, string | undefined | null>,
  ) => void;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

type StatusFilter = 'all' | 'Not started' | 'In progress' | 'Completed';

export function LearningRoadmapPage({
  learner,
  careerTitle,
  roadmap,
  routeParams,
  onRoadmapUpdated,
  onLearnerUpdated,
  onNavigateView,
  onBack,
  onNotify,
}: LearningRoadmapPageProps) {
  const focusSkillId = routeParams.get('focus') || '';
  const initialFilter = (routeParams.get('status') as StatusFilter) || 'all';

  const [statusFilter, setStatusFilter] = useState<StatusFilter>(
    ['all', 'Not started', 'In progress', 'Completed'].includes(initialFilter)
      ? initialFilter
      : 'all',
  );
  const [updatingSkillId, setUpdatingSkillId] = useState<string | null>(null);
  const [togglingCourseId, setTogglingCourseId] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [highlightedSkillId, setHighlightedSkillId] = useState<string | null>(
    focusSkillId || null,
  );
  const [nextEligibleBanner, setNextEligibleBanner] = useState<{
    completedName: string;
    nextStage: RoadmapStage | null;
  } | null>(null);
  const [showAlgorithmInfo, setShowAlgorithmInfo] = useState(false);

  const cardRefs = useRef<Record<string, HTMLLIElement | null>>({});
  const profileCompletion = computeProfileCompletion(learner);
  const bookmarkedIds = useMemo(
    () => new Set(learner.bookmarkedCourseIds || []),
    [learner.bookmarkedCourseIds],
  );

  // Sync status filter when returning via browser Back/Forward
  useEffect(() => {
    const paramStatus = routeParams.get('status') as StatusFilter | null;
    if (
      paramStatus &&
      ['all', 'Not started', 'In progress', 'Completed'].includes(paramStatus)
    ) {
      setStatusFilter(paramStatus);
    }
  }, [routeParams]);

  // Scroll to and briefly highlight focused skill card when returning from Resources or Dashboard
  useEffect(() => {
    if (!focusSkillId || !roadmap) return;
    setHighlightedSkillId(focusSkillId);
    const timer = window.setTimeout(() => {
      const el = cardRefs.current[focusSkillId];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);
    const fadeTimer = window.setTimeout(() => {
      setHighlightedSkillId((curr) => (curr === focusSkillId ? null : curr));
    }, 3200);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(fadeTimer);
    };
  }, [focusSkillId, roadmap]);

  const scrollToSkill = (skillId: string) => {
    if (statusFilter !== 'all') {
      setStatusFilter('all');
      onNavigateView('roadmap', { focus: skillId });
      return;
    }
    setHighlightedSkillId(skillId);
    const el = cardRefs.current[skillId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    window.setTimeout(() => {
      setHighlightedSkillId((curr) => (curr === skillId ? null : curr));
    }, 2800);
  };

  // Gate learning path generation when profile is incomplete
  if (!profileCompletion.isComplete) {
    return (
      <div className="space-y-6">
        <PageHeader
          sectionLabel="Step 4 · My Learning Path"
          title="My Learning Path"
          subtitle="Complete your profile before we generate your personalised learning sequence."
          breadcrumbs={[
            { label: 'Dashboard', onClick: () => onNavigateView('dashboard') },
            { label: 'My Learning Path' },
          ]}
          onBack={onBack}
        />

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 max-w-2xl space-y-5">
          <div className="space-y-1.5">
            <h3 className="font-display font-semibold text-lg text-slate-900 dark:text-slate-100">
              Your profile is {profileCompletion.percent}% complete
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              To avoid generating a generic or inaccurate learning path, please complete the missing items below first.
            </p>
          </div>

          <ul className="space-y-2">
            {profileCompletion.items.map((item) => (
              <li key={item.key} className="flex items-center gap-2.5 text-sm">
                {item.done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 text-amber-500 shrink-0" />
                )}
                <span
                  className={
                    item.done
                      ? 'text-slate-700 dark:text-slate-200'
                      : 'text-amber-700 dark:text-amber-300 font-medium'
                  }
                >
                  {item.label} {item.done ? '— Done' : '— Missing'}
                </span>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigateView('profile')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              <span>Complete Profile</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('dashboard')}
              className="px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
            >
              Return to Dashboard
            </button>
          </div>
        </section>
      </div>
    );
  }

  const handleStatusChange = async (stage: RoadmapStage, status: StageProgressStatus) => {
    setError(null);
    setUpdatingSkillId(stage.skillId);
    try {
      const res = await api.updateProgress({
        learnerId: learner.id,
        skillId: stage.skillId,
        status,
      });
      onRoadmapUpdated(res.learner, res.roadmap);

      if (status === 'Completed') {
        const updatedStages = res.roadmap.stages;
        const completedSet = new Set([
          ...res.roadmap.acquiredSkipped.map((a) => a.skillId),
          ...updatedStages.filter((s) => s.status === 'Completed').map((s) => s.skillId),
        ]);
        const nextEligible =
          updatedStages.find(
            (s) =>
              s.status !== 'Completed' &&
              s.prerequisites.every((p) => p.met || completedSet.has(p.id)),
          ) ||
          updatedStages.find((s) => s.status !== 'Completed') ||
          null;
        setNextEligibleBanner({ completedName: stage.skillName, nextStage: nextEligible });
      } else {
        setNextEligibleBanner(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update progress.');
    } finally {
      setUpdatingSkillId(null);
    }
  };

  const handleToggleBookmark = async (courseId: string) => {
    setTogglingCourseId(courseId);
    setError(null);
    try {
      const res = await api.toggleBookmark(learner.id, courseId);
      await onLearnerUpdated(res.learner);
      onNotify(res.bookmarked ? 'Resource saved to bookmarks.' : 'Removed from bookmarks.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update bookmark.');
    } finally {
      setTogglingCourseId(null);
    }
  };

  const handleRefreshPath = async () => {
    setRegenerating(true);
    setError(null);
    try {
      const prevIds = roadmap?.stages.map((s) => s.skillId) || [];
      const updated = await api.generateLearningPath(learner.id, {
        previousStageIds: prevIds,
        requireCompleteProfile: true,
      });
      onRoadmapUpdated(learner, updated);
      onNotify('Learning path refreshed using your latest profile and test results.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refresh your learning path.');
    } finally {
      setRegenerating(false);
    }
  };

  if (!roadmap) {
    return (
      <div className="space-y-6">
        <PageHeader
          sectionLabel="Step 4 · My Learning Path"
          title="My Learning Path"
          breadcrumbs={[
            { label: 'Dashboard', onClick: () => onNavigateView('dashboard') },
            { label: 'My Learning Path' },
          ]}
          onBack={onBack}
        />
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-4">
          <h3 className="font-display font-semibold text-lg text-slate-900 dark:text-slate-100">
            Your learning path is not ready yet
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Take a quick skill test so we can order the right topics for your target role.
          </p>
          <button
            type="button"
            onClick={() => onNavigateView('assessment')}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 cursor-pointer"
          >
            <span>Start Skill Test</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  const stages = roadmap.stages;
  const acquired = roadmap.acquiredSkipped;
  const completedCount = acquired.length + stages.filter((s) => s.status === 'Completed').length;
  const totalCount = acquired.length + stages.length;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const filteredStages =
    statusFilter === 'all' ? stages : stages.filter((s) => s.status === statusFilter);

  const filterCounts = {
    all: stages.length,
    'Not started': stages.filter((s) => s.status === 'Not started').length,
    'In progress': stages.filter((s) => s.status === 'In progress').length,
    Completed: stages.filter((s) => s.status === 'Completed').length,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        sectionLabel="Step 4 · My Learning Path"
        title={careerTitle || roadmap.careerGoalTitle}
        subtitle={`Ordered step-by-step based on your skill gaps and prerequisites · ${completedCount} of ${totalCount} skills done`}
        breadcrumbs={[
          { label: 'Dashboard', onClick: () => onNavigateView('dashboard') },
          { label: 'My Learning Path' },
        ]}
        onBack={onBack}
        actions={
          <>
            <button
              type="button"
              disabled={regenerating}
              onClick={handleRefreshPath}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              {regenerating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>Refresh Path</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('resources')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>Courses &amp; Resources</span>
            </button>
          </>
        }
      />

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {roadmap.cycleWarning && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-sm text-amber-800 dark:text-amber-200"
        >
          {roadmap.cycleWarning}
        </div>
      )}

      {/* Progress Summary Bar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Path Progress
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {completedCount} completed · {Math.max(0, totalCount - completedCount)} remaining
              {roadmap.totalEstimatedHours > 0 && ` · ~${roadmap.totalEstimatedHours} hrs est.`}
            </p>
          </div>
          <span className="font-display font-bold text-2xl text-blue-700 dark:text-blue-400 tabular-nums">
            {progressPercent}%
          </span>
        </div>

        <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-blue-700 dark:bg-blue-500 rounded-full transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Status Filter Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          {(
            [
              { id: 'all', label: `All (${filterCounts.all})` },
              { id: 'Not started', label: `To Learn (${filterCounts['Not started']})` },
              { id: 'In progress', label: `In Progress (${filterCounts['In progress']})` },
              { id: 'Completed', label: `Completed (${filterCounts.Completed})` },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.id);
                  onNavigateView('roadmap', {
                    status: tab.id === 'all' ? undefined : tab.id,
                  });
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-600 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Next Eligible Skill Banner after completing a skill */}
      {nextEligibleBanner && (
        <section
          role="status"
          className="bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
                Completed {nextEligibleBanner.completedName}
              </p>
              <p className="text-xs text-emerald-800 dark:text-emerald-300">
                {nextEligibleBanner.nextStage
                  ? `Next eligible skill based on prerequisites: ${nextEligibleBanner.nextStage.skillName}`
                  : 'You have completed every skill in your current learning path!'}
              </p>
            </div>
          </div>

          {nextEligibleBanner.nextStage ? (
            <button
              type="button"
              onClick={() => scrollToSkill(nextEligibleBanner.nextStage!.skillId)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 shrink-0 cursor-pointer self-start sm:self-center"
            >
              <span>Continue to Next Skill</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigateView('progress')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 shrink-0 cursor-pointer self-start sm:self-center"
            >
              <span>View My Progress</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </section>
      )}

      {/* Skills Already Known */}
      {acquired.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
            Skills You Already Know ({acquired.length})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            You already meet the required level for these skills, so they are skipped in your learning sequence.
          </p>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {acquired.map((item) => (
              <li
                key={item.skillId}
                className="py-2.5 flex items-center justify-between gap-3 text-sm text-slate-800 dark:text-slate-200"
              >
                <span className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>{item.skillName}</span>
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {item.currentLevel}/{item.requiredLevel} · {item.evidenceLabel}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Ordered Learning Steps */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
            Recommended Learning Sequence
          </h3>
          <button
            type="button"
            onClick={() => onNavigateView('progress')}
            className="text-xs sm:text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
          >
            View My Progress
          </button>
        </div>

        {filteredStages.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {stages.length === 0
                ? 'You have completed every skill required for this role.'
                : `No skills are currently marked as "${statusFilter}".`}
            </p>
            {statusFilter !== 'all' && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  onNavigateView('roadmap');
                }}
                className="text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Show all skills
              </button>
            )}
          </div>
        ) : (
          <ol className="space-y-4">
            {filteredStages.map((stage) => {
              const primaryRec = stage.recommendedCourses[0]?.course || null;
              const safeUrl =
                primaryRec && isSafeExternalUrl(primaryRec.url) ? primaryRec.url : null;
              const isSaved = primaryRec ? bookmarkedIds.has(primaryRec.id) : false;
              const isBusy = updatingSkillId === stage.skillId;
              const isHighlighted = highlightedSkillId === stage.skillId;
              const nextStageAfterThis = stages.find(
                (s) => s.stageNumber > stage.stageNumber && s.status !== 'Completed',
              );

              return (
                <li
                  key={stage.skillId}
                  ref={(el) => {
                    cardRefs.current[stage.skillId] = el;
                  }}
                  className={`bg-white dark:bg-slate-900 border rounded-xl p-6 space-y-4 transition-colors ${
                    isHighlighted
                      ? 'border-blue-600 ring-2 ring-blue-100 dark:ring-blue-900/50'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-full text-xs font-semibold flex items-center justify-center shrink-0 tabular-nums mt-0.5 ${
                          stage.status === 'Completed'
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                            : stage.status === 'In progress'
                              ? 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {stage.stageNumber}
                      </span>
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                            {stage.skillName}
                          </h4>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            · {stage.evidenceLabel} ({stage.currentLevel}/{stage.requiredLevel})
                          </span>
                          <span
                            className={`text-xs font-medium ${
                              stage.status === 'Completed'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : stage.status === 'In progress'
                                  ? 'text-blue-700 dark:text-blue-400'
                                  : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            · {stage.status}
                          </span>
                        </div>
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                          {stage.learningObjective}
                        </p>

                        {/* Explainable Recommendation */}
                        {stage.whySelected && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 rounded-lg px-3 py-2 flex items-start gap-2">
                            <Info className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                            <span>
                              <strong className="font-medium text-slate-800 dark:text-slate-100">
                                Why recommended:{' '}
                              </strong>
                              {stage.whySelected}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigateView('resources', {
                            skill: stage.skillId,
                            from: 'roadmap',
                            returnSkill: stage.skillId,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>View Resources</span>
                      </button>

                      {stage.status !== 'In progress' && stage.status !== 'Completed' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStatusChange(stage, 'In progress')}
                          className="px-3 py-2 text-xs font-medium border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/50 disabled:opacity-60 cursor-pointer"
                        >
                          {isBusy ? 'Updating...' : 'Mark as In Progress'}
                        </button>
                      )}

                      {stage.status !== 'Completed' ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStatusChange(stage, 'Completed')}
                          className="px-3 py-2 text-xs font-medium border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/50 disabled:opacity-60 cursor-pointer"
                        >
                          {isBusy ? 'Updating...' : 'Mark as Completed'}
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(stage, 'In progress')}
                            className="px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                          >
                            Reopen
                          </button>
                          {nextStageAfterThis && (
                            <button
                              type="button"
                              onClick={() => scrollToSkill(nextStageAfterThis.skillId)}
                              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                            >
                              <span>Continue to Next Skill</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    {/* Quick Link & Bookmark for Top Resource */}
                    {primaryRec && (
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          disabled={togglingCourseId === primaryRec.id}
                          onClick={() => handleToggleBookmark(primaryRec.id)}
                          aria-label={isSaved ? 'Remove bookmark' : 'Bookmark resource'}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer disabled:opacity-60 ${
                            isSaved
                              ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                          <span>{isSaved ? 'Saved' : 'Save'}</span>
                        </button>
                        {safeUrl && (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline truncate max-w-[200px]"
                            title={primaryRec.title}
                          >
                            <span className="truncate">{primaryRec.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* Collapsible Live Algorithm Summary (DAG, Set Difference, Topological Sorting) */}
      {roadmap.algorithmSummary && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowAlgorithmInfo((v) => !v)}
            className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                How this learning order was generated
              </span>
            </div>
            {showAlgorithmInfo ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>

          {showAlgorithmInfo && (
            <div className="px-6 pb-5 pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="space-y-1">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  1. Set Difference (Skill Gaps)
                </p>
                <p className="text-slate-600 dark:text-slate-300 tabular-nums">
                  Target skills ({roadmap.algorithmSummary.totalTargetSkills}) minus acquired (
                  {roadmap.algorithmSummary.acquiredCount}) leaves{' '}
                  {roadmap.algorithmSummary.gapOrUnassessedCount} skill(s) to learn or assess.
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  2. Dependency Graph (DAG)
                </p>
                <p className="text-slate-600 dark:text-slate-300 tabular-nums">
                  Status: {roadmap.algorithmSummary.isValidDag ? 'Valid DAG (no cycles)' : 'Cycle detected'}.{' '}
                  Checked {roadmap.algorithmSummary.dagEdgeCount} prerequisite link(s) and added{' '}
                  {roadmap.algorithmSummary.addedPrerequisitesCount} missing foundation skill(s).
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  3. Topological Sorting
                </p>
                <p className="text-slate-600 dark:text-slate-300">
                  {roadmap.algorithmSummary.topologicalSequence.length > 0
                    ? roadmap.algorithmSummary.topologicalSequence.join(' → ')
                    : 'All target skills acquired.'}
                </p>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
