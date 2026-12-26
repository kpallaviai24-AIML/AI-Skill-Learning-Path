import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  LayoutGrid,
  List,
  PlayCircle,
  Search,
} from 'lucide-react';
import { api } from '../api';
import type { CertificateRecord, LearnerProfile, LmsCourseWithProgress, LmsWorkspace } from '../types';
import type { StudentRouteView } from '../utils/navigation';

interface MyCoursesPageProps {
  learner: LearnerProfile;
  onNavigateView: (view: StudentRouteView, params?: Record<string, string>) => void;
  onNotify: (msg: string) => void;
}

type TabId = 'all' | 'enrolled' | 'in_progress' | 'completed' | 'upcoming' | 'recommended';

export function MyCoursesPage({ learner, onNavigateView, onNotify }: MyCoursesPageProps) {
  const [workspace, setWorkspace] = useState<LmsWorkspace | null>(null);
  const [certs, setCerts] = useState<CertificateRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabId>('all');
  const [search, setSearch] = useState('');
  const [difficulty, setDifficulty] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'title' | 'progress' | 'lessons'>('progress');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [busyCourseId, setBusyCourseId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [ws, certRes] = await Promise.all([
        api.getLmsWorkspace(learner.id),
        api.getMyCertificates().catch(() => ({ certificates: [] as CertificateRecord[] })),
      ]);
      setWorkspace(ws);
      setCerts(certRes.certificates);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [learner.id]);

  const certByCourse = useMemo(() => {
    const map = new Map<string, CertificateRecord>();
    for (const c of certs) map.set(c.courseId, c);
    return map;
  }, [certs]);

  const filteredCourses = useMemo(() => {
    const list = workspace?.courses || [];
    const q = search.trim().toLowerCase();
    return list
      .filter((c) => {
        if (tab === 'enrolled' && !c.enrolled) return false;
        if (tab === 'in_progress' && !(c.enrolled && c.completedLessons > 0 && c.completedLessons < c.totalLessons))
          return false;
        if (tab === 'completed' && !(c.totalLessons > 0 && c.completedLessons >= c.totalLessons)) return false;
        if (tab === 'upcoming' && !(c.enrolled && c.completedLessons === 0)) return false;
        if (tab === 'recommended' && !c.recommendedForCareer) return false;
        if (difficulty !== 'all' && c.difficulty !== difficulty) return false;
        if (
          q &&
          !c.title.toLowerCase().includes(q) &&
          !c.code.toLowerCase().includes(q) &&
          !c.instructor.toLowerCase().includes(q) &&
          !c.category.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        if (sortBy === 'lessons') return b.totalLessons - a.totalLessons;
        return b.progressPercent - a.progressPercent;
      });
  }, [workspace, tab, difficulty, search, sortBy]);

  const handleEnroll = async (course: LmsCourseWithProgress) => {
    setBusyCourseId(course.id);
    try {
      const res = await api.enrollLmsCourse({ learnerId: learner.id, courseId: course.id });
      setWorkspace(res.workspace);
      onNotify(`Enrolled in ${course.title}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to enrol.');
    } finally {
      setBusyCourseId(null);
    }
  };

  const handleClaimCertificate = async (courseId: string) => {
    setBusyCourseId(courseId);
    try {
      const res = await api.issueCertificate(courseId);
      setCerts((prev) => (prev.some((c) => c.id === res.certificate.id) ? prev : [res.certificate, ...prev]));
      onNotify(`Certificate ready: ${res.certificate.certificateCode}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Complete all lessons to earn this certificate.');
    } finally {
      setBusyCourseId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl text-slate-900 dark:text-slate-100">
            My Courses
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track enrolled courses, explore recommended paths, and continue lessons at your own pace.
          </p>
        </div>
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              viewMode === 'cards'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-500'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" /> Cards
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              viewMode === 'table'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-500'
            }`}
          >
            <List className="w-3.5 h-3.5" /> Table
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
        {(
          [
            { id: 'all', label: 'All Courses' },
            { id: 'enrolled', label: 'Enrolled' },
            { id: 'in_progress', label: 'In Progress' },
            { id: 'completed', label: 'Completed' },
            { id: 'upcoming', label: 'Upcoming' },
            { id: 'recommended', label: 'Recommended' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              tab === t.id
                ? 'border-blue-700 text-blue-700 dark:text-blue-400 dark:border-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search courses, codes, or instructors..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>
        <select
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="all">All Levels</option>
          <option value="Beginner">Beginner</option>
          <option value="Intermediate">Intermediate</option>
          <option value="Advanced">Advanced</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="progress">Sort: Completion</option>
          <option value="title">Sort: Title</option>
          <option value="lessons">Sort: Lesson Count</option>
        </select>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading courses...</p>
      ) : filteredCourses.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
          <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-medium">No courses match your current view.</p>
          <button
            type="button"
            onClick={() => {
              setTab('all');
              setSearch('');
              setDifficulty('all');
            }}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredCourses.map((course) => {
            const isComplete = course.totalLessons > 0 && course.completedLessons >= course.totalLessons;
            const cert = certByCourse.get(course.id);
            return (
              <article
                key={course.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="h-24 bg-gradient-to-br from-blue-700 to-indigo-800 px-5 py-4 flex flex-col justify-between text-white">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold opacity-90">{course.code}</span>
                    <span className="px-2 py-0.5 rounded bg-white/15 text-[11px] font-medium">
                      {course.difficulty}
                    </span>
                  </div>
                  <p className="text-xs opacity-90 truncate">{course.category}</p>
                </div>
                <div className="p-5 flex-1 flex flex-col gap-4">
                  <div className="space-y-1">
                    <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100 leading-snug">
                      {course.title}
                    </h3>
                    <p className="text-xs text-slate-500">{course.instructor}</p>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                    {course.description}
                  </p>

                  <div className="space-y-1.5 mt-auto">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">
                        {course.completedLessons}/{course.totalLessons} lessons
                      </span>
                      <span className="font-semibold tabular-nums">{course.progressPercent}%</span>
                    </div>
                    <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${isComplete ? 'bg-emerald-600' : 'bg-blue-700'}`}
                        style={{ width: `${course.progressPercent}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {course.enrolled ? (
                      <button
                        type="button"
                        onClick={() =>
                          onNavigateView('course-player', {
                            courseId: course.id,
                            ...(course.nextLesson ? { lessonId: course.nextLesson.id } : {}),
                          })
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                      >
                        <PlayCircle className="w-3.5 h-3.5" />
                        {isComplete ? 'Review Course' : 'Continue Learning'}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={busyCourseId === course.id}
                          onClick={() => handleEnroll(course)}
                          className="flex-1 px-3 py-2 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                        >
                          {busyCourseId === course.id ? 'Enrolling...' : 'Enrol Now'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigateView('course-player', { courseId: course.id })}
                          className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Preview
                        </button>
                      </>
                    )}

                    {isComplete && (
                      <button
                        type="button"
                        disabled={busyCourseId === course.id}
                        onClick={() =>
                          cert
                            ? onNavigateView('progress')
                            : handleClaimCertificate(course.id)
                        }
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 cursor-pointer"
                      >
                        <Award className="w-3.5 h-3.5" />
                        {cert ? 'View Cert' : 'Claim Cert'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Course</th>
                <th className="px-4 py-3">Instructor</th>
                <th className="px-4 py-3">Level</th>
                <th className="px-4 py-3">Lessons</th>
                <th className="px-4 py-3">Progress</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredCourses.map((course) => {
                const isComplete = course.totalLessons > 0 && course.completedLessons >= course.totalLessons;
                return (
                  <tr key={course.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">{course.title}</p>
                      <p className="text-xs font-mono text-slate-500">{course.code}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{course.instructor}</td>
                    <td className="px-4 py-3 text-xs">{course.difficulty}</td>
                    <td className="px-4 py-3 text-xs tabular-nums">
                      {course.completedLessons}/{course.totalLessons}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        {isComplete && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                        {course.progressPercent}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          course.enrolled
                            ? onNavigateView('course-player', {
                                courseId: course.id,
                                ...(course.nextLesson ? { lessonId: course.nextLesson.id } : {}),
                              })
                            : handleEnroll(course)
                        }
                        className="px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                      >
                        {course.enrolled ? 'Open' : 'Enrol'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
