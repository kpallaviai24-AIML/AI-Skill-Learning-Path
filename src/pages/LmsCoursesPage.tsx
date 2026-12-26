import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  PlayCircle,
  PlusCircle,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { api } from '../api';
import type {
  CourseRecommendation,
  LearnerProfile,
  LmsCourseWithProgress,
  LmsLesson,
  LmsWorkspace,
  PageId,
  Skill,
} from '../types';

interface LmsCoursesPageProps {
  learner?: LearnerProfile;
  learnerId: string;
  lmsWorkspace: LmsWorkspace | null;
  skills: Skill[];
  initialTab?: 'my-courses' | 'modules' | 'discover';
  selectedCourseId?: string | null;
  onWorkspaceUpdated: (workspace: LmsWorkspace, toastMsg?: string) => void;
  onNavigate: (page: PageId) => void;
}

function getCourseInitials(title: string): string {
  const words = title.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return title.slice(0, 2).toUpperCase();
}

export const LmsCoursesPage: React.FC<LmsCoursesPageProps> = ({
  learner,
  learnerId,
  lmsWorkspace,
  skills,
  initialTab = 'my-courses',
  selectedCourseId = null,
  onWorkspaceUpdated,
  onNavigate,
}) => {
  const [tab, setTab] = useState<'my-courses' | 'modules' | 'discover'>(initialTab);
  const [activeCourseId, setActiveCourseId] = useState<string>(
    selectedCourseId || lmsWorkspace?.activeCourse?.id || lmsWorkspace?.courses[0]?.id || '',
  );
  const [activeLessonId, setActiveLessonId] = useState<string>('');
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [submittingLesson, setSubmittingLesson] = useState(false);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [discoverScope, setDiscoverScope] = useState<'career' | 'all'>('career');
  const [lessonFeedback, setLessonFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Offline TF-IDF resource discovery
  const [catalogRecs, setCatalogRecs] = useState<CourseRecommendation[]>([]);
  const [loadingRecs, setLoadingRecs] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (selectedCourseId) {
      setActiveCourseId(selectedCourseId);
    } else if (!activeCourseId && lmsWorkspace?.activeCourse?.id) {
      setActiveCourseId(lmsWorkspace.activeCourse.id);
    }
  }, [selectedCourseId, activeCourseId, lmsWorkspace]);

  const courses = lmsWorkspace?.courses || [];
  const enrolledCourses = courses.filter((c) => c.enrolled);
  const visibleDiscoverCourses =
    discoverScope === 'career' && courses.some((c) => c.recommendedForCareer)
      ? courses.filter((c) => c.recommendedForCareer)
      : courses;

  const currentCourse: LmsCourseWithProgress | undefined =
    courses.find((c) => c.id === activeCourseId) ||
    lmsWorkspace?.activeCourse ||
    courses[0];

  const allLessonsInCourse: Array<{ moduleTitle: string; lesson: LmsLesson }> =
    currentCourse?.modules.flatMap((mod) =>
      mod.lessons.map((lesson) => ({ moduleTitle: mod.title, lesson })),
    ) || [];

  useEffect(() => {
    if (!currentCourse) return;
    const exists = allLessonsInCourse.some((item) => item.lesson.id === activeLessonId);
    if (!exists) {
      const nextId =
        currentCourse.nextLesson?.id || allLessonsInCourse[0]?.lesson.id || '';
      setActiveLessonId(nextId);
      setSelectedOption(null);
      setLessonFeedback(null);
    }
  }, [currentCourse, activeLessonId, allLessonsInCourse]);

  useEffect(() => {
    if (tab !== 'discover') return;
    let cancelled = false;
    setLoadingRecs(true);
    api
      .getRecommendations({
        careerGoalId: discoverScope === 'career' ? learner?.careerGoalId : undefined,
        preferredLanguage: learner?.preferredLanguage,
        limit: 8,
      })
      .then((res) => {
        if (!cancelled) setCatalogRecs(res.recommendations);
      })
      .finally(() => {
        if (!cancelled) setLoadingRecs(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, discoverScope, learner?.careerGoalId, learner?.preferredLanguage]);

  const skillMap = new Map(skills.map((s) => [s.id, s]));
  const completedSet = new Set(lmsWorkspace?.progress.completedLessonIds || []);
  const activeLessonObj =
    allLessonsInCourse.find((item) => item.lesson.id === activeLessonId) ||
    allLessonsInCourse[0];

  const handleOpenCourseModules = (courseId: string, lessonId?: string) => {
    setActiveCourseId(courseId);
    if (lessonId) setActiveLessonId(lessonId);
    setSelectedOption(null);
    setLessonFeedback(null);
    setTab('modules');
  };

  const handleEnroll = async (courseId: string) => {
    setEnrollingId(courseId);
    try {
      const res = await api.enrollLmsCourse({ learnerId, courseId });
      onWorkspaceUpdated(res.workspace, `Enrolled in ${res.course.title}.`);
      setActiveCourseId(courseId);
      setTab('modules');
    } catch (err) {
      setLessonFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to enroll in course.',
      });
    } finally {
      setEnrollingId(null);
    }
  };

  const handleCompleteLesson = async () => {
    if (!currentCourse || !activeLessonObj) return;
    if (selectedOption === null) {
      setLessonFeedback({
        type: 'error',
        message: 'Select an answer for the concept check question before completing this lesson.',
      });
      return;
    }
    setSubmittingLesson(true);
    setLessonFeedback(null);
    try {
      const res = await api.completeLmsLesson({
        learnerId,
        courseId: currentCourse.id,
        lessonId: activeLessonObj.lesson.id,
        checkAnswerIndex: selectedOption,
      });
      onWorkspaceUpdated(
        res.workspace,
        res.awardedXp > 0
          ? `Lesson completed! +${res.awardedXp} XP earned.`
          : 'Lesson check verified (XP already awarded for this lesson).',
      );
      setLessonFeedback({
        type: 'success',
        message:
          res.awardedXp > 0
            ? `Verified and marked completed (+${res.awardedXp} XP).`
            : 'Verified as completed.',
      });
    } catch (err) {
      setLessonFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Concept check did not pass.',
      });
    } finally {
      setSubmittingLesson(false);
    }
  };

  if (!lmsWorkspace) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-sm text-slate-500 dark:text-slate-400">
        Loading courses and interactive learning modules…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400">
            <GraduationCap className="w-4 h-4" />
            <span>SkillPath AI Learning Studio</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">
            Courses, Interactive Modules &amp; Curated Resources
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
            Career-aligned interactive lessons and concept checks with idempotent XP tracking.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start shrink-0">
          <button
            type="button"
            onClick={() => setTab('my-courses')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap ${
              tab === 'my-courses'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            My Courses ({enrolledCourses.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('modules')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap ${
              tab === 'modules'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            Module Player
          </button>
          <button
            type="button"
            onClick={() => setTab('discover')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap ${
              tab === 'discover'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            Join Course &amp; Catalog
          </button>
        </div>
      </div>

      {/* Tab 1: My Courses */}
      {tab === 'my-courses' && (
        <div className="space-y-4">
          {enrolledCourses.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                No enrolled courses yet.
              </p>
              <button
                type="button"
                onClick={() => setTab('discover')}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                Browse &amp; Join a Course
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {enrolledCourses.map((course) => (
                <div
                  key={course.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-lg bg-emerald-600 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
                          {getCourseInitials(course.title)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {course.code} · {course.difficulty}
                            {course.recommendedForCareer ? ' · Recommended for Career' : ''}
                          </p>
                          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                            {course.title}
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {course.instructor}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md shrink-0 ${
                          course.status === 'Completed'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        }`}
                      >
                        {course.status}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {course.description}
                    </p>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                        <span className="text-slate-500 dark:text-slate-400">
                          {course.completedLessons}/{course.totalLessons} lessons
                        </span>
                        <span className="font-semibold text-blue-700 dark:text-blue-400">
                          {course.progressPercent}%
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-600 transition-all"
                          style={{ width: `${course.progressPercent}%` }}
                        />
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Skills: {course.skillNames.join(' · ')}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {course.nextLesson ? `Next: ${course.nextLesson.title}` : 'All lessons finished'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenCourseModules(course.id, course.nextLesson?.id)
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 dark:bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-slate-800 dark:hover:bg-blue-600 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      {course.nextLesson ? 'Continue' : 'Review'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Interactive Module & Lesson Player */}
      {tab === 'modules' && currentCourse && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Course & Lesson Selector */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <label
                htmlFor="course-select"
                className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
              >
                Active Course
              </label>
              <select
                id="course-select"
                value={currentCourse.id}
                onChange={(e) => {
                  setActiveCourseId(e.target.value);
                  setActiveLessonId('');
                  setSelectedOption(null);
                  setLessonFeedback(null);
                }}
                className="w-full px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.title}
                    {c.recommendedForCareer ? ' (Career Match)' : ''}
                  </option>
                ))}
              </select>
            </div>

            {!currentCourse.enrolled && (
              <button
                type="button"
                disabled={enrollingId === currentCourse.id}
                onClick={() => handleEnroll(currentCourse.id)}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                {enrollingId === currentCourse.id ? 'Enrolling…' : 'Enroll in This Course'}
              </button>
            )}

            <div className="space-y-4">
              {currentCourse.modules.map((mod) => (
                <div key={mod.id} className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {mod.title}
                  </p>
                  <div className="space-y-1">
                    {mod.lessons.map((les) => {
                      const done = completedSet.has(les.id);
                      const active = activeLessonObj?.lesson.id === les.id;
                      return (
                        <button
                          key={les.id}
                          type="button"
                          onClick={() => {
                            setActiveLessonId(les.id);
                            setSelectedOption(null);
                            setLessonFeedback(null);
                          }}
                          className={`w-full text-left p-2.5 rounded-lg border text-xs transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                            active
                              ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/50 text-slate-900 dark:text-slate-100'
                              : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-medium leading-snug">{les.title}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                              {les.durationMinutes} min · +{les.xpReward} XP
                            </p>
                          </div>
                          {done ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <BookOpen className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Active Lesson Workspace */}
          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            {activeLessonObj ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                      {activeLessonObj.moduleTitle}
                    </p>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                      {activeLessonObj.lesson.title}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Mapped Skill:{' '}
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {skillMap.get(activeLessonObj.lesson.skillId)?.name ||
                          activeLessonObj.lesson.skillId}
                      </span>{' '}
                      · <Clock className="w-3 h-3 inline" />{' '}
                      {activeLessonObj.lesson.durationMinutes} min ·{' '}
                      <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                        +{activeLessonObj.lesson.xpReward} XP
                      </span>
                    </p>
                  </div>
                  {completedSet.has(activeLessonObj.lesson.id) && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded-md">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Completed
                    </span>
                  )}
                </div>

                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Technical Lesson Brief
                  </h3>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {activeLessonObj.lesson.summary}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                    Key Technical Takeaways
                  </h3>
                  <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc list-inside">
                    {activeLessonObj.lesson.keyPoints.map((pt) => (
                      <li key={pt}>{pt}</li>
                    ))}
                  </ul>
                </div>

                {/* Concept Check Verification */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Concept Verification Check
                    </h3>
                  </div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {activeLessonObj.lesson.checkQuestion}
                  </p>

                  <div className="space-y-2">
                    {activeLessonObj.lesson.checkOptions.map((opt, idx) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setSelectedOption(idx)}
                        className={`w-full text-left px-4 py-2.5 text-sm rounded-lg border transition-colors cursor-pointer ${
                          selectedOption === idx
                            ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/60 text-blue-950 dark:text-blue-100 font-medium'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>

                  {lessonFeedback && (
                    <div
                      role="status"
                      className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                        lessonFeedback.type === 'success'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                          : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800 text-red-900 dark:text-red-200'
                      }`}
                    >
                      {lessonFeedback.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{lessonFeedback.message}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('assessment')}
                      className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Take Full Diagnostic Skill Quiz →
                    </button>
                    <button
                      type="button"
                      disabled={submittingLesson}
                      onClick={handleCompleteLesson}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {submittingLesson
                        ? 'Verifying…'
                        : completedSet.has(activeLessonObj.lesson.id)
                          ? 'Re-verify Concept Check'
                          : `Complete Lesson (+${activeLessonObj.lesson.xpReward} XP)`}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-sm text-slate-500">Select a lesson to begin.</p>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Join Course & Offline TF-IDF Resource Catalog */}
      {tab === 'discover' && (
        <div className="space-y-6">
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Interactive Courses ({visibleDiscoverCourses.length})
              </h2>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setDiscoverScope('career')}
                  className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                    discoverScope === 'career'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Recommended for Your Career
                </button>
                <button
                  type="button"
                  onClick={() => setDiscoverScope('all')}
                  className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                    discoverScope === 'all'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  All Domains ({courses.length})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {visibleDiscoverCourses.map((course) => (
                <div
                  key={course.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-slate-500 dark:text-slate-400">
                        {course.code} · {course.difficulty}
                      </span>
                      <span className="font-mono text-blue-700 dark:text-blue-400">
                        {course.totalLessons} lessons
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {course.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{course.instructor}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {course.description}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                    {course.enrolled ? (
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenCourseModules(course.id, course.nextLesson?.id)
                        }
                        className="w-full py-2 px-3 bg-slate-900 dark:bg-slate-800 text-white text-xs font-medium rounded-lg hover:bg-slate-800 cursor-pointer"
                      >
                        Open Enrolled Course ({course.progressPercent}%)
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={enrollingId === course.id}
                        onClick={() => handleEnroll(course.id)}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 cursor-pointer"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        {enrollingId === course.id ? 'Joining…' : 'Join Course'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Member 3 · Curated Offline Course Resource Dataset
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Filtered by your active career goal &amp; TF-IDF cosine similarity (no fabricated live external links).
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('courses')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
              >
                Open Full TF-IDF Recommender →
              </button>
            </div>

            {loadingRecs ? (
              <p className="text-xs text-slate-500">Loading course catalog…</p>
            ) : catalogRecs.length === 0 ? (
              <p className="text-xs text-amber-800 dark:text-amber-300">
                No verified resource currently available for this specific career filter. Switch to All Domains above to explore the full catalog.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {catalogRecs.slice(0, 4).map((rec) => (
                  <div
                    key={rec.course.id}
                    className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {rec.course.title}
                      </p>
                      <span className="text-xs font-mono tabular-nums text-blue-700 dark:text-blue-400 shrink-0">
                        {rec.course.durationHours}h
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {rec.course.provider} · {rec.course.difficulty}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {rec.course.description}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
