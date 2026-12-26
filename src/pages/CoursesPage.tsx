import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  ExternalLink,
  Loader2,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { api } from '../api';
import { isSafeExternalUrl } from '../constants/profileOptions';
import { PageHeader } from '../components/PageHeader';
import type { CareerGoal, CourseRecommendation, LearnerProfile, Skill } from '../types';
import type { StudentRouteView } from '../utils/navigation';

interface CoursesPageProps {
  learner: LearnerProfile;
  skills: Skill[];
  careers: CareerGoal[];
  routeParams: URLSearchParams;
  onNavigateView: (
    view: StudentRouteView,
    params?: Record<string, string | undefined | null>,
  ) => void;
  onBack: () => void;
  onLearnerUpdated: (updated: LearnerProfile) => Promise<void> | void;
  onNotify: (msg: string) => void;
}

export function CoursesPage({
  learner,
  skills,
  careers,
  routeParams,
  onNavigateView,
  onBack,
  onLearnerUpdated,
  onNotify,
}: CoursesPageProps) {
  const initialSkillId = routeParams.get('skill') || '';
  const initialDifficulty = routeParams.get('difficulty') || 'All';
  const initialQuery = routeParams.get('q') || '';
  const initialTab = routeParams.get('tab') === 'saved' ? 'saved' : 'all';
  const fromRoadmap = routeParams.get('from') === 'roadmap';
  const returnSkillId = routeParams.get('returnSkill') || initialSkillId;

  const [tab, setTab] = useState<'all' | 'saved'>(initialTab);
  const [query, setQuery] = useState(initialQuery);
  const [skillId, setSkillId] = useState(initialSkillId);
  const [difficulty, setDifficulty] = useState(initialDifficulty);
  const [careerScope, setCareerScope] = useState<string>(
    initialSkillId ? '' : learner.careerGoalId || '',
  );

  const [recommendations, setRecommendations] = useState<CourseRecommendation[]>([]);
  const [allCatalog, setAllCatalog] = useState<CourseRecommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Sync local state when route params change (e.g., clicking View Resources on another skill or Back/Forward)
  useEffect(() => {
    const nextSkill = routeParams.get('skill') || '';
    const nextDiff = routeParams.get('difficulty') || 'All';
    const nextQuery = routeParams.get('q') || '';
    const nextTab = routeParams.get('tab') === 'saved' ? 'saved' : 'all';
    setSkillId(nextSkill);
    setDifficulty(nextDiff);
    setQuery(nextQuery);
    setTab(nextTab);
    if (nextSkill) {
      setCareerScope('');
    }
  }, [routeParams]);

  const skillMap = useMemo(() => new Map(skills.map((s) => [s.id, s])), [skills]);
  const selectedSkill = skillId ? skillMap.get(skillId) || null : null;
  const bookmarkedIds = useMemo(
    () => new Set(learner.bookmarkedCourseIds || []),
    [learner.bookmarkedCourseIds],
  );

  const loadRecommendations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [filteredRes, fullRes] = await Promise.all([
        api.getRecommendations({
          query: query.trim() || undefined,
          skillId: skillId || undefined,
          careerGoalId: !skillId && careerScope ? careerScope : undefined,
          preferredLanguage: learner.preferredLanguage || undefined,
          difficulty: difficulty !== 'All' ? difficulty : undefined,
          limit: 30,
        }),
        api.getRecommendations({ limit: 50 }),
      ]);
      setRecommendations(filteredRes.recommendations);
      setAllCatalog(fullRes.recommendations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load courses and resources.');
    } finally {
      setLoading(false);
    }
  }, [query, skillId, careerScope, difficulty, learner.preferredLanguage]);

  useEffect(() => {
    loadRecommendations();
  }, [loadRecommendations]);

  const syncParams = (overrides: {
    skill?: string;
    difficulty?: string;
    q?: string;
    tab?: 'all' | 'saved';
  }) => {
    const nextSkill = overrides.skill !== undefined ? overrides.skill : skillId;
    const nextDiff = overrides.difficulty !== undefined ? overrides.difficulty : difficulty;
    const nextQuery = overrides.q !== undefined ? overrides.q : query;
    const nextTab = overrides.tab !== undefined ? overrides.tab : tab;
    onNavigateView('resources', {
      skill: nextSkill || undefined,
      difficulty: nextDiff !== 'All' ? nextDiff : undefined,
      q: nextQuery.trim() || undefined,
      tab: nextTab === 'saved' ? 'saved' : undefined,
      from: fromRoadmap ? 'roadmap' : undefined,
      returnSkill: fromRoadmap && returnSkillId ? returnSkillId : undefined,
    });
  };

  const handleToggleBookmark = async (courseId: string) => {
    setTogglingId(courseId);
    setError(null);
    try {
      const res = await api.toggleBookmark(learner.id, courseId);
      await onLearnerUpdated(res.learner);
      onNotify(res.bookmarked ? 'Resource saved to bookmarks.' : 'Removed from bookmarks.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update bookmark.');
    } finally {
      setTogglingId(null);
    }
  };

  const savedCourses = useMemo(() => {
    const base = allCatalog.filter((rec) => bookmarkedIds.has(rec.course.id));
    return base.filter((rec) => {
      if (difficulty !== 'All' && rec.course.difficulty !== difficulty) return false;
      if (skillId && !rec.course.skillsCovered.includes(skillId)) return false;
      if (query.trim()) {
        const needle = query.trim().toLowerCase();
        const hay = `${rec.course.title} ${rec.course.provider} ${rec.course.description}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [allCatalog, bookmarkedIds, difficulty, skillId, query]);

  const visibleItems = tab === 'saved' ? savedCourses : recommendations;

  const breadcrumbs = fromRoadmap
    ? [
        { label: 'Dashboard', onClick: () => onNavigateView('dashboard') },
        {
          label: 'My Learning Path',
          onClick: () =>
            onNavigateView('roadmap', returnSkillId ? { focus: returnSkillId } : undefined),
        },
        ...(selectedSkill
          ? [
              {
                label: selectedSkill.name,
                onClick: () =>
                  onNavigateView('roadmap', { focus: selectedSkill.id }),
              },
            ]
          : []),
        { label: 'Resources' },
      ]
    : [
        { label: 'Dashboard', onClick: () => onNavigateView('dashboard') },
        { label: 'Courses & Resources' },
        ...(selectedSkill ? [{ label: selectedSkill.name }] : []),
      ];

  const handleReturnToRoadmap = () => {
    onNavigateView('roadmap', returnSkillId ? { focus: returnSkillId } : undefined);
  };

  const handleExploreOtherSkills = () => {
    setSkillId('');
    setQuery('');
    setDifficulty('All');
    setCareerScope('');
    setTab('all');
    onNavigateView('resources', {
      from: fromRoadmap ? 'roadmap' : undefined,
      returnSkill: fromRoadmap && returnSkillId ? returnSkillId : undefined,
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        sectionLabel="Step 5 · Courses & Resources"
        title={selectedSkill ? `${selectedSkill.name} Resources` : 'Courses & Resources'}
        subtitle={
          selectedSkill
            ? `Curated free learning resources mapped to ${selectedSkill.name}.`
            : 'Explore free official courses and bookmark the ones you want to revisit.'
        }
        breadcrumbs={breadcrumbs}
        onBack={fromRoadmap ? handleReturnToRoadmap : onBack}
        backLabel={fromRoadmap ? 'Back to Learning Path' : 'Back'}
        actions={
          <>
            {fromRoadmap && (
              <button
                type="button"
                onClick={handleReturnToRoadmap}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Return to Learning Path
              </button>
            )}
            {skillId && (
              <button
                type="button"
                onClick={handleExploreOtherSkills}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer"
              >
                Explore Other Skills
              </button>
            )}
          </>
        }
      />

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={loadRecommendations}
            className="text-xs font-medium underline cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Active Skill Context Banner */}
      {selectedSkill && (
        <div className="bg-blue-50/80 dark:bg-blue-950/35 border border-blue-200 dark:border-blue-900 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs font-semibold text-blue-800 dark:text-blue-300">
              Filtered for skill: {selectedSkill.name}
            </p>
            <p className="text-xs text-blue-700/90 dark:text-blue-200/80">
              {selectedSkill.description}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSkillId('');
              syncParams({ skill: '' });
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-800 dark:text-blue-300 hover:underline shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Clear skill filter
          </button>
        </div>
      )}

      {/* Tabs & Filters */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800/60">
            <button
              type="button"
              onClick={() => {
                setTab('all');
                syncParams({ tab: 'all' });
              }}
              className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer ${
                tab === 'all'
                  ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              All Resources
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('saved');
                syncParams({ tab: 'saved' });
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer ${
                tab === 'saved'
                  ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              Saved ({bookmarkedIds.size})
            </button>
          </div>

          {(skillId || query || difficulty !== 'All' || careerScope) && (
            <button
              type="button"
              onClick={() => {
                setSkillId('');
                setQuery('');
                setDifficulty('All');
                setCareerScope('');
                syncParams({ skill: '', q: '', difficulty: 'All' });
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onBlur={() => syncParams({ q: query })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') syncParams({ q: query });
              }}
              placeholder="Search by topic or keyword..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by skill"
              value={skillId}
              onChange={(e) => {
                const next = e.target.value;
                setSkillId(next);
                if (next) setCareerScope('');
                syncParams({ skill: next });
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="">All Skills</option>
              {skills.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by career goal"
              value={careerScope}
              disabled={Boolean(skillId) || tab === 'saved'}
              onChange={(e) => setCareerScope(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-50"
            >
              <option value="">All Career Tracks</option>
              {careers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by difficulty"
              value={difficulty}
              onChange={(e) => {
                const next = e.target.value;
                setDifficulty(next);
                syncParams({ difficulty: next });
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="All">All Levels</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>
        </div>
      </section>

      {/* Resource Cards */}
      {loading ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 flex items-center justify-center gap-2.5 text-sm text-slate-500 dark:text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-blue-700 dark:text-blue-400" />
          <span>Loading courses and resources...</span>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
          {tab === 'saved' ? (
            <>
              <Bookmark className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                No bookmarked resources yet
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                Click the Save button on any course or tutorial to keep it here for quick access later.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setTab('all');
                    syncParams({ tab: 'all' });
                  }}
                  className="px-4 py-2 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 cursor-pointer"
                >
                  Browse All Resources
                </button>
              </div>
            </>
          ) : (
            <>
              <BookOpen className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                No resources match your filters
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                {selectedSkill
                  ? `We do not have a verified resource mapped directly to ${selectedSkill.name} yet.`
                  : 'Try clearing a filter or searching for another topic.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleExploreOtherSkills}
                  className="px-4 py-2 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 cursor-pointer"
                >
                  Explore Other Skills
                </button>
                {fromRoadmap && (
                  <button
                    type="button"
                    onClick={handleReturnToRoadmap}
                    className="px-4 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Return to Learning Path
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleItems.map((rec) => {
            const safeUrl = isSafeExternalUrl(rec.course.url) ? rec.course.url : null;
            const isSaved = bookmarkedIds.has(rec.course.id);
            const busy = togglingId === rec.course.id;

            return (
              <article
                key={rec.course.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {rec.course.provider} · {rec.course.difficulty} ·{' '}
                      <span className="tabular-nums">{rec.course.durationHours} hrs</span>
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleBookmark(rec.course.id)}
                      aria-label={isSaved ? `Remove ${rec.course.title} from saved` : `Save ${rec.course.title}`}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors cursor-pointer shrink-0 disabled:opacity-60 ${
                        isSaved
                          ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                      <span>{isSaved ? 'Saved' : 'Save'}</span>
                    </button>
                  </div>

                  <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                    {rec.course.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {rec.course.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-200">Skills:</span>{' '}
                    {rec.course.skillsCovered.map((id) => skillMap.get(id)?.name || id).join(', ')}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {rec.course.cost || 'Free'}
                      {rec.course.language ? ` · ${rec.course.language}` : ''}
                    </span>

                    <div className="flex items-center gap-2">
                      {safeUrl ? (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 transition-colors"
                        >
                          <span>Open Course</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          Link unavailable
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
