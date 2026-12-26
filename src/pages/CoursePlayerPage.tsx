import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  Flag,
  Lock,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import { api } from '../api';
import type { LearnerProfile, LmsLesson, LmsWorkspace } from '../types';
import type { StudentRouteView } from '../utils/navigation';

interface CoursePlayerPageProps {
  learner: LearnerProfile;
  courseId?: string | null;
  initialLessonId?: string | null;
  onNavigateView: (view: StudentRouteView, params?: Record<string, string>) => void;
  onAskTutorWithContext: (courseId: string, lessonId: string) => void;
  onNotify: (msg: string) => void;
}

export function CoursePlayerPage({
  learner,
  courseId,
  initialLessonId,
  onNavigateView,
  onAskTutorWithContext,
  onNotify,
}: CoursePlayerPageProps) {
  const [workspace, setWorkspace] = useState<LmsWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(initialLessonId || null);
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>([]);
  const [checkIndex, setCheckIndex] = useState<number | null>(null);
  const [completing, setCompleting] = useState(false);

  // Quick lesson note
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  // Report issue drawer
  const [showReport, setShowReport] = useState(false);
  const [issueText, setIssueText] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      api.getLmsWorkspace(learner.id),
      api.getMeHome().catch(() => null),
    ])
      .then(([ws, home]) => {
        if (cancelled) return;
        setWorkspace(ws);
        if (home) setBookmarkedIds(home.bookmarkedLessonIds);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [learner.id]);

  const course = useMemo(() => {
    if (!workspace) return null;
    return workspace.courses.find((c) => c.id === courseId) || workspace.activeCourse || workspace.courses[0] || null;
  }, [workspace, courseId]);

  const flatLessons: LmsLesson[] = useMemo(() => {
    return course ? course.modules.flatMap((m) => m.lessons) : [];
  }, [course]);

  const completedSet = useMemo(
    () => new Set(workspace?.progress.completedLessonIds || []),
    [workspace],
  );

  useEffect(() => {
    if (!course || flatLessons.length === 0) return;
    const valid = selectedLessonId && flatLessons.some((l) => l.id === selectedLessonId);
    if (!valid) {
      const next =
        (initialLessonId && flatLessons.find((l) => l.id === initialLessonId)?.id) ||
        course.nextLesson?.id ||
        flatLessons[0].id;
      setSelectedLessonId(next);
    }
  }, [course, flatLessons, initialLessonId, selectedLessonId]);

  const currentIdx = flatLessons.findIndex((l) => l.id === selectedLessonId);
  const activeLesson = currentIdx >= 0 ? flatLessons[currentIdx] : null;
  const prevLesson = currentIdx > 0 ? flatLessons[currentIdx - 1] : null;
  const nextLesson = currentIdx >= 0 && currentIdx < flatLessons.length - 1 ? flatLessons[currentIdx + 1] : null;

  useEffect(() => {
    if (course && activeLesson) {
      setCheckIndex(null);
      api.trackLessonAccess(course.id, activeLesson.id).catch(() => {});
    }
  }, [course?.id, activeLesson?.id]);

  const isLessonUnlocked = (idx: number) => {
    if (!course?.enrolled) return idx === 0;
    if (idx === 0) return true;
    return completedSet.has(flatLessons[idx - 1].id) || completedSet.has(flatLessons[idx].id);
  };

  const handleCompleteLesson = async () => {
    if (!course || !activeLesson) return;
    setCompleting(true);
    try {
      const res = await api.completeLmsLesson({
        learnerId: learner.id,
        courseId: course.id,
        lessonId: activeLesson.id,
        checkAnswerIndex: checkIndex ?? undefined,
      });
      setWorkspace(res.workspace);
      onNotify(
        res.awardedXp > 0
          ? `Lesson completed! +${res.awardedXp} XP earned.`
          : 'Lesson marked completed.',
      );
      if (nextLesson) {
        setSelectedLessonId(nextLesson.id);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to complete lesson.');
    } finally {
      setCompleting(false);
    }
  };

  const handleToggleBookmark = async () => {
    if (!activeLesson) return;
    try {
      const res = await api.toggleLessonBookmark(activeLesson.id);
      setBookmarkedIds(res.bookmarkedLessonIds);
      onNotify(
        res.bookmarkedLessonIds.includes(activeLesson.id)
          ? 'Lesson bookmarked.'
          : 'Bookmark removed.',
      );
    } catch {
      onNotify('Unable to update bookmark.');
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!course || !activeLesson || !noteText.trim()) return;
    setSavingNote(true);
    try {
      await api.saveMyNote({
        title: `Note: ${activeLesson.title}`,
        content: noteText.trim(),
        folder: course.title,
        courseId: course.id,
        lessonId: activeLesson.id,
        skillId: activeLesson.skillId,
      });
      setNoteText('');
      onNotify('Saved to My Notes.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save note.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleReportIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!course || !activeLesson || !issueText.trim()) return;
    try {
      await api.reportLessonIssue({
        courseId: course.id,
        lessonId: activeLesson.id,
        issue: issueText.trim(),
      });
      setIssueText('');
      setShowReport(false);
      onNotify('Issue reported for review. Thank you.');
    } catch {
      onNotify('Unable to submit issue report.');
    }
  };

  const handleClaimCert = async () => {
    if (!course) return;
    try {
      const res = await api.issueCertificate(course.id);
      onNotify(`Certificate issued: ${res.certificate.certificateCode}`);
      onNavigateView('progress');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Complete all lessons first.');
    }
  };

  if (loading) return <p className="text-sm text-slate-500">Loading course player...</p>;
  if (!course) {
    return (
      <div className="p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-center">
        <p className="text-sm text-slate-500">Course not found.</p>
      </div>
    );
  }

  const courseComplete = course.totalLessons > 0 && course.completedLessons >= course.totalLessons;
  const isBookmarked = activeLesson ? bookmarkedIds.includes(activeLesson.id) : false;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigateView('my-courses')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to My Courses
        </button>
        {courseComplete && (
          <button
            type="button"
            onClick={handleClaimCert}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Award className="w-3.5 h-3.5" />
            Claim Certificate
          </button>
        )}
      </div>

      {/* Course header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">{course.code}</span>
            <span>·</span>
            <span>{course.difficulty}</span>
            <span>·</span>
            <span>{course.instructor}</span>
          </div>
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-100">
            {course.title}
          </h2>
        </div>
        <div className="w-full sm:w-56 space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-slate-500">
              {course.completedLessons}/{course.totalLessons} lessons done
            </span>
            <span className="font-semibold tabular-nums">{course.progressPercent}%</span>
          </div>
          <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${courseComplete ? 'bg-emerald-600' : 'bg-blue-700'}`}
              style={{ width: `${course.progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Curriculum Sidebar */}
        <aside className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4 h-fit">
          <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">Curriculum</h3>
          {course.modules.map((mod) => (
            <div key={mod.id} className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                {mod.title}
              </p>
              {mod.lessons.map((lesson) => {
                const idx = flatLessons.findIndex((l) => l.id === lesson.id);
                const done = completedSet.has(lesson.id);
                const unlocked = isLessonUnlocked(idx);
                const active = activeLesson?.id === lesson.id;
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => setSelectedLessonId(lesson.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-start gap-2.5 transition-colors ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-semibold'
                        : unlocked
                        ? 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer'
                        : 'opacity-50 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : unlocked ? (
                      <span className="w-4 h-4 rounded-full border-2 border-slate-300 dark:border-slate-600 shrink-0 mt-0.5" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate">{lesson.title}</p>
                      <p className="text-[10px] text-slate-400">
                        {lesson.durationMinutes} min · +{lesson.xpReward} XP
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
        </aside>

        {/* Lesson Viewer */}
        <section className="lg:col-span-2 space-y-5">
          {!activeLesson ? (
            <p className="text-sm text-slate-500">Select a lesson to begin.</p>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="font-display font-bold text-xl text-slate-900 dark:text-slate-100">
                    {activeLesson.title}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Estimated {activeLesson.durationMinutes} minutes · {activeLesson.xpReward} XP reward
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleToggleBookmark}
                    className={`p-2 rounded-lg border text-xs cursor-pointer ${
                      isBookmarked
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                    aria-label="Bookmark lesson"
                  >
                    <Bookmark className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onAskTutorWithContext(course.id, activeLesson.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 text-xs font-medium cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Ask AI about this lesson
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowReport((v) => !v)}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    aria-label="Report issue"
                  >
                    <Flag className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {showReport && (
                <form
                  onSubmit={handleReportIssue}
                  className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 space-y-2"
                >
                  <label className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                    Report a content issue or correction
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={issueText}
                    onChange={(e) => setIssueText(e.target.value)}
                    placeholder="Describe what needs fixing in this lesson..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-amber-600 text-white cursor-pointer"
                  >
                    Submit Report
                  </button>
                </form>
              )}

              <div className="space-y-3 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                <p>{activeLesson.summary}</p>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Key Concepts
                  </p>
                  <ul className="space-y-1.5 list-disc pl-5 text-sm">
                    {activeLesson.keyPoints.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Quick Knowledge Check */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-400">
                  Knowledge Check
                </p>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {activeLesson.checkQuestion}
                </p>
                <div className="space-y-2">
                  {activeLesson.checkOptions.map((opt, idx) => (
                    <label
                      key={idx}
                      className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer ${
                        checkIndex === idx
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`check_${activeLesson.id}`}
                        checked={checkIndex === idx}
                        onChange={() => setCheckIndex(idx)}
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Quick Note */}
              <form onSubmit={handleSaveNote} className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <label className="text-xs font-semibold flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                  <StickyNote className="w-3.5 h-3.5 text-blue-700" />
                  Quick Private Lesson Note
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Capture a key takeaway to review later..."
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <button
                    type="submit"
                    disabled={savingNote || !noteText.trim()}
                    className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    Save Note
                  </button>
                </div>
              </form>

              {/* Bottom Navigation */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  disabled={!prevLesson}
                  onClick={() => prevLesson && setSelectedLessonId(prevLesson.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={completing || !course.enrolled}
                  onClick={handleCompleteLesson}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {!course.enrolled
                    ? 'Enrol to track completion'
                    : completedSet.has(activeLesson.id)
                    ? nextLesson
                      ? 'Next Lesson'
                      : 'Completed'
                    : completing
                    ? 'Saving...'
                    : 'Mark Complete & Continue'}
                </button>
                <button
                  type="button"
                  disabled={!nextLesson || !isLessonUnlocked(currentIdx + 1)}
                  onClick={() => nextLesson && setSelectedLessonId(nextLesson.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  Next
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
