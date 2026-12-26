import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  CalendarCheck,
  ChevronDown,
  ClipboardCheck,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Loader2,
  LogOut,
  Map,
  Menu,
  Moon,
  Settings,
  Sparkles,
  StickyNote,
  Sun,
  Target,
  User,
  X,
} from 'lucide-react';
import { api, setAuthToken } from './api';
import type {
  ActivityLogEntry,
  AssignedAssessmentForLearner,
  CareerGoal,
  LearnerProfile,
  LearningPathResult,
  PageId,
  PlatformNotification,
  ProficiencyScaleEntry,
  PublicUser,
  Skill,
  SkillGapReport,
} from './types';
import {
  ADMIN_PATH_BY_NAV,
  computeProfileCompletion,
  isAdminLoginPath,
  isAdminUserRole,
  normalizePageIdToView,
  parseAdminLocationRoute,
  parseCertificateVerifyCode,
  parseLocationRoute,
  routeViewToPath,
} from './utils/navigation';
import type { AdminNavId, RouteState, StudentNavId, StudentRouteView } from './utils/navigation';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { LearnerProfilePage } from './pages/LearnerProfilePage';
import { AssessmentPage } from './pages/AssessmentPage';
import { LearningRoadmapPage } from './pages/LearningRoadmapPage';
import { CoursesPage } from './pages/CoursesPage';
import { AchievementsPage } from './pages/AchievementsPage';
import { SettingsPage } from './pages/SettingsPage';
import { MyCoursesPage } from './pages/MyCoursesPage';
import { CoursePlayerPage } from './pages/CoursePlayerPage';
import { AssignmentsPage } from './pages/AssignmentsPage';
import { LearningCalendarPage } from './pages/LearningCalendarPage';
import { LearningPlannerPage } from './pages/LearningPlannerPage';
import { MySkillsPage } from './pages/MySkillsPage';
import { SkillGapPage } from './pages/SkillGapPage';
import { NotesPage } from './pages/NotesPage';
import { TutorPage } from './pages/TutorPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { CertificateVerifyPage } from './pages/CertificateVerifyPage';
import { AdminLayout } from './pages/admin/AdminLayout';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';

interface NavItem {
  id: StudentNavId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'my-courses', label: 'My Courses', icon: GraduationCap },
  { id: 'assignments', label: 'Assignments', icon: FileText },
  { id: 'assessment', label: 'Assessments', icon: ClipboardCheck },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'planner', label: 'Study Planner', icon: CalendarCheck },
  { id: 'skills', label: 'My Skills', icon: Award },
  { id: 'skill-gaps', label: 'Skill Gaps', icon: Target },
  { id: 'roadmap', label: 'My Learning Path', icon: Map },
  { id: 'resources', label: 'Resources', icon: BookOpen },
  { id: 'notes', label: 'My Notes', icon: StickyNote },
  { id: 'progress', label: 'My Progress', icon: BarChart3 },
  { id: 'tutor', label: 'AI Tutor', icon: Sparkles },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'profile', label: 'My Profile', icon: User },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const PAGE_TITLES: Record<StudentRouteView, string> = {
  dashboard: 'Dashboard',
  'my-courses': 'My Courses',
  'course-player': 'Course Player',
  assignments: 'Assignments',
  assessment: 'Assessments',
  'assessment-results': 'Assessment Results',
  calendar: 'Learning Calendar',
  planner: 'Personal Learning Planner',
  skills: 'My Skills',
  'skill-gaps': 'Skill Gap Analysis',
  roadmap: 'My Learning Path',
  resources: 'Courses & Resources',
  notes: 'My Notes',
  progress: 'My Progress',
  tutor: 'AI Learning Tutor',
  notifications: 'Notifications',
  profile: 'My Profile',
  settings: 'Settings',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase() || 'ST';
}

export function App() {
  const [route, setRoute] = useState<RouteState>(() => parseLocationRoute());
  const [adminNav, setAdminNav] = useState<AdminNavId>(() => parseAdminLocationRoute());
  const [adminLoginView, setAdminLoginView] = useState<boolean>(() => isAdminLoginPath());
  const [verifyCode, setVerifyCode] = useState<string | null>(() => parseCertificateVerifyCode());
  const [tutorContext, setTutorContext] = useState<{ courseId: string; lessonId: string } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifMenuOpen, setNotifMenuOpen] = useState(false);
  const [assessmentFocusSkillIds, setAssessmentFocusSkillIds] = useState<string[] | undefined>(
    undefined,
  );

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('skillpath_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('skillpath_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  }, [darkMode]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseLocationRoute());
      setAdminNav(parseAdminLocationRoute());
      setAdminLoginView(isAdminLoginPath());
      setVerifyCode(parseCertificateVerifyCode());
      setMobileMenuOpen(false);
      setProfileMenuOpen(false);
      setNotifMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileMenuOpen(false);
        setNotifMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const navigateView = useCallback(
    (
      view: StudentRouteView,
      params?: Record<string, string | undefined | null>,
      options?: { replace?: boolean },
    ) => {
      const nextUrl = routeViewToPath(view, params);
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (nextUrl !== currentUrl) {
        if (options?.replace) {
          window.history.replaceState({}, '', nextUrl);
        } else {
          window.history.pushState({}, '', nextUrl);
        }
      }
      setRoute(parseLocationRoute());
      setMobileMenuOpen(false);
      setProfileMenuOpen(false);
      setNotifMenuOpen(false);
      if (view !== 'roadmap') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [],
  );

  const navigateAdmin = useCallback((nav: AdminNavId, options?: { replace?: boolean }) => {
    const nextUrl = ADMIN_PATH_BY_NAV[nav] || '/admin';
    const currentUrl = window.location.pathname;
    if (nextUrl !== currentUrl) {
      if (options?.replace) {
        window.history.replaceState({}, '', nextUrl);
      } else {
        window.history.pushState({}, '', nextUrl);
      }
    }
    setAdminNav(nav);
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
    setNotifMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleGoBack = useCallback(() => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      navigateView('dashboard');
    }
  }, [navigateView]);

  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [careers, setCareers] = useState<CareerGoal[]>([]);
  const [proficiencyScale, setProficiencyScale] = useState<ProficiencyScaleEntry[]>([]);
  const [activeLearner, setActiveLearner] = useState<LearnerProfile | null>(null);
  const [gapReport, setGapReport] = useState<SkillGapReport | null>(null);
  const [roadmap, setRoadmap] = useState<LearningPathResult | null>(null);
  const [recentActivity, setRecentActivity] = useState<ActivityLogEntry[]>([]);
  const [assignedAssessments, setAssignedAssessments] = useState<AssignedAssessmentForLearner[]>([]);
  const [platformNotifications, setPlatformNotifications] = useState<PlatformNotification[]>([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3800);
  }, []);

  const reloadCatalog = useCallback(async () => {
    try {
      const [skillsRes, careersRes] = await Promise.all([
        api.getSkills(),
        api.getCareers(),
      ]);
      setSkills(skillsRes.skills);
      setCareers(careersRes.careers);
      setProficiencyScale(careersRes.proficiencyScale);
    } catch {
      // Keep current catalog if reload fails
    }
  }, []);

  const refreshLearnerExtras = useCallback(async () => {
    const [assignedRes, platformNotifRes] = await Promise.all([
      api.getMyAssignedAssessments().catch(() => ({ assignedAssessments: [] as AssignedAssessmentForLearner[] })),
      api.getMyNotifications().catch(() => ({ notifications: [] as PlatformNotification[], unreadCount: 0 })),
    ]);
    setAssignedAssessments(assignedRes.assignedAssessments);
    setPlatformNotifications(platformNotifRes.notifications);
    setUnreadNotificationsCount(platformNotifRes.unreadCount);
  }, []);

  const refreshLearnerData = useCallback(
    async (learnerId: string) => {
      if (!learnerId) return;
      const [gapsRes, pathRes, notifRes] = await Promise.all([
        api.getSkillGaps(learnerId),
        api.getLearningPath(learnerId),
        api.getNotifications().catch(() => ({ items: [] as ActivityLogEntry[], unreadCount: 0 })),
      ]);
      setGapReport(gapsRes);
      setRoadmap(pathRes);
      setRecentActivity(notifRes.items.slice(0, 8));
      await refreshLearnerExtras();
    },
    [refreshLearnerExtras],
  );

  const loadWorkspaceForUser = useCallback(
    async (user: PublicUser) => {
      const learnersRes = await api.getLearners();
      const matched =
        learnersRes.learners.find((l) => l.id === user.learnerId) || learnersRes.learners[0] || null;
      setActiveLearner(matched);
      if (matched) {
        await refreshLearnerData(matched.id);
      }
      return matched;
    },
    [refreshLearnerData],
  );

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      setLoading(true);
      setLoadError(null);
      try {
        const [skillsRes, careersRes] = await Promise.all([
          api.getSkills(),
          api.getCareers(),
        ]);
        if (cancelled) return;
        setSkills(skillsRes.skills);
        setCareers(careersRes.careers);
        setProficiencyScale(careersRes.proficiencyScale);

        // Always attempt session restore so both HttpOnly cookie sessions and Bearer tokens work seamlessly
        try {
          const me = await api.getMe();
          if (!cancelled) {
            setCurrentUser(me.user);
            const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
            if (isAdminUserRole(me.user.role)) {
              setAdminLoginView(false);
              if (!currentPath.startsWith('/admin') || currentPath === '/admin/login') {
                navigateAdmin('overview', { replace: true });
              } else {
                setAdminNav(parseAdminLocationRoute(currentPath));
              }
            } else {
              await loadWorkspaceForUser(me.user);
              if (currentPath === '/' || currentPath.startsWith('/admin')) {
                navigateView(me.user.profileCompleted ? 'dashboard' : 'profile', undefined, {
                  replace: true,
                });
              } else {
                setRoute(parseLocationRoute());
              }
            }
          }
        } catch {
          setAuthToken(null);
          if (!cancelled) {
            setCurrentUser(null);
            setActiveLearner(null);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load portal data.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    bootstrap();
    return () => {
      cancelled = true;
    };
  }, [loadWorkspaceForUser, navigateAdmin, navigateView]);

  const handleAuthenticated = async (user: PublicUser, initialLearner?: LearnerProfile) => {
    setCurrentUser(user);
    if (isAdminUserRole(user.role)) {
      setActiveLearner(null);
      setGapReport(null);
      setRoadmap(null);
      setAssignedAssessments([]);
      setPlatformNotifications([]);
      setUnreadNotificationsCount(0);
      navigateAdmin('overview', { replace: true });
      showToast(`Signed in to Admin Control Centre as ${user.displayName}.`);
      return;
    }
    let matched: LearnerProfile | null = initialLearner || null;
    if (initialLearner) {
      setActiveLearner(initialLearner);
      await refreshLearnerData(initialLearner.id);
    } else {
      matched = await loadWorkspaceForUser(user);
    }
    const isComplete = matched ? computeProfileCompletion(matched).isComplete : user.profileCompleted;
    navigateView(isComplete ? 'dashboard' : 'profile', undefined, { replace: true });
    showToast(`Welcome, ${user.displayName.split(' ')[0]}.`);
  };

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setAuthToken(null);
    setCurrentUser(null);
    setActiveLearner(null);
    setGapReport(null);
    setRoadmap(null);
    setRecentActivity([]);
    setAssignedAssessments([]);
    setPlatformNotifications([]);
    setUnreadNotificationsCount(0);
    setAdminNav('overview');
    setProfileMenuOpen(false);
    setNotifMenuOpen(false);
    setMobileMenuOpen(false);
    window.history.replaceState({}, '', '/');
    setRoute(parseLocationRoute('/'));
    showToast('You have been signed out.');
  };

  const handleLegacyNavigate = (
    target: PageId,
    options?: { skillIds?: string[]; unassessedOnly?: boolean },
  ) => {
    const view = normalizePageIdToView(target);
    setAssessmentFocusSkillIds(view === 'assessment' ? options?.skillIds : undefined);
    navigateView(view);
  };

  const handleLearnerUpdated = async (updated: LearnerProfile) => {
    setActiveLearner(updated);
    if (currentUser && currentUser.learnerId === updated.id) {
      const complete = computeProfileCompletion(updated).isComplete;
      setCurrentUser({ ...currentUser, displayName: updated.name, profileCompleted: complete });
    }
    await refreshLearnerData(updated.id);
  };

  const handleProfileSaved = async (updated: LearnerProfile) => {
    await handleLearnerUpdated(updated);
    showToast('Your profile has been saved.');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 flex items-center justify-center p-6">
        <div className="flex items-center gap-2.5 text-sm">
          <Loader2 className="w-4 h-4 animate-spin text-blue-700 dark:text-blue-400" />
          <span>Loading SkillPath AI...</span>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-xl p-6 space-y-3">
          <h1 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
            Could not start portal
          </h1>
          <p className="text-sm text-red-700 dark:text-red-300">{loadError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (verifyCode) {
    return <CertificateVerifyPage code={verifyCode} />;
  }

  if (!currentUser) {
    if (adminLoginView) {
      return (
        <AdminLoginPage
          onAuthenticated={async (user, opts) => {
            setAdminLoginView(false);
            setCurrentUser(user);
            setActiveLearner(null);
            navigateAdmin(opts?.openSecurity ? 'security' : 'overview', { replace: true });
            showToast(`Signed in to Admin Control Centre as ${user.displayName}.`);
          }}
          onBackToPortal={() => {
            window.history.pushState({}, '', '/');
            setAdminLoginView(false);
          }}
        />
      );
    }
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        {toast && (
          <div className="max-w-5xl mx-auto pt-4 px-4">
            <div
              role="status"
              className="p-3 rounded-lg bg-slate-900 text-white text-xs flex items-center justify-between gap-4"
            >
              <span>{toast}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
        <AuthPage
          careers={careers}
          onAuthenticated={handleAuthenticated}
          onNavigate={handleLegacyNavigate}
        />
      </div>
    );
  }

  if (isAdminUserRole(currentUser.role)) {
    return (
      <AdminLayout
        user={currentUser}
        navId={adminNav}
        careers={careers}
        skills={skills}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        onNavigate={(nav) => navigateAdmin(nav)}
        onCatalogChanged={reloadCatalog}
        onLogout={handleLogout}
        onNotify={showToast}
        toast={toast}
        onDismissToast={() => setToast(null)}
      />
    );
  }

  const handleMarkNotificationRead = async (notification: PlatformNotification) => {
    if (!notification.readAt) {
      await api.markMyNotificationRead(notification.id).catch(() => {});
      setPlatformNotifications((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, readAt: new Date().toISOString() } : n)),
      );
      setUnreadNotificationsCount((c) => Math.max(0, c - 1));
    }
    setNotifMenuOpen(false);
    if (notification.link && notification.link.startsWith('/')) {
      const target = notification.link.split('?')[0];
      if (target === '/assessment' || target === '/assessment/results') {
        navigateView(target === '/assessment/results' ? 'assessment-results' : 'assessment');
      } else if (target === '/learning-path' || target === '/roadmap') {
        navigateView('roadmap');
      } else if (target === '/resources' || target === '/courses') {
        navigateView('resources');
      } else if (target === '/progress') {
        navigateView('progress');
      } else {
        navigateView('dashboard');
      }
    }
  };

  const handleMarkAllRead = async () => {
    await api.markAllMyNotificationsRead().catch(() => {});
    const now = new Date().toISOString();
    setPlatformNotifications((prev) => prev.map((n) => ({ ...n, readAt: n.readAt || now })));
    setUnreadNotificationsCount(0);
  };

  const handleAssignedUpdated = async () => {
    if (activeLearner) {
      await refreshLearnerData(activeLearner.id);
      const learnersRes = await api.getLearners().catch(() => null);
      if (learnersRes) {
        const matched = learnersRes.learners.find((l) => l.id === activeLearner.id);
        if (matched) setActiveLearner(matched);
      }
    } else {
      await refreshLearnerExtras();
    }
  };

  const careerTitle =
    activeLearner?.customTargetRole?.trim() ||
    careers.find((c) => c.id === activeLearner?.careerGoalId)?.title ||
    roadmap?.careerGoalTitle ||
    '';

  const renderNavLinks = () => (
    <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto" aria-label="Main navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = route.navId === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => {
              setAssessmentFocusSkillIds(undefined);
              navigateView(item.id);
            }}
            className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
              active
                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-60 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shrink-0 sticky top-0 h-screen">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => navigateView('dashboard')}
            className="flex items-center gap-2.5 cursor-pointer text-left"
          >
            <div className="w-8 h-8 rounded-lg bg-blue-700 text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
              SP
            </div>
            <span className="font-display font-bold text-base text-slate-900 dark:text-slate-100 tracking-tight">
              SkillPath AI
            </span>
          </button>
        </div>

        {renderNavLinks()}

        <div className="p-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-300 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] bg-white dark:bg-slate-900 h-full border-r border-slate-200 dark:border-slate-800 flex flex-col z-10">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={() => navigateView('dashboard')}
                className="flex items-center gap-2.5 cursor-pointer"
              >
                <div className="w-8 h-8 rounded-lg bg-blue-700 text-white font-display font-bold text-xs flex items-center justify-center">
                  SP
                </div>
                <span className="font-display font-bold text-base text-slate-900 dark:text-slate-100">
                  SkillPath AI
                </span>
              </button>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 dark:text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavLinks()}
            <div className="p-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-300 cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="font-display font-semibold text-base sm:text-lg text-slate-900 dark:text-slate-100 truncate">
              {PAGE_TITLES[route.view]}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="relative">
              <button
                type="button"
                aria-label={`Notifications${unreadNotificationsCount > 0 ? ` (${unreadNotificationsCount} unread)` : ''}`}
                onClick={() => {
                  setNotifMenuOpen((open) => !open);
                  setProfileMenuOpen(false);
                }}
                className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                  </span>
                )}
              </button>

              {notifMenuOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      Notifications
                    </span>
                    {unreadNotificationsCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {platformNotifications.length === 0 ? (
                      <p className="px-4 py-6 text-xs text-slate-500 dark:text-slate-400 text-center">
                        No notifications yet.
                      </p>
                    ) : (
                      platformNotifications.slice(0, 12).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleMarkNotificationRead(n)}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer space-y-1 ${
                            !n.readAt ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {n.title}
                            </span>
                            {!n.readAt && (
                              <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1" />
                            )}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                            {n.message}
                          </p>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {new Date(n.createdAt).toLocaleString()}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={() => setDarkMode((d) => !d)}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((open) => !open);
                  setNotifMenuOpen(false);
                }}
                className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full bg-blue-700 text-white text-xs font-semibold flex items-center justify-center">
                  {getInitials(currentUser.displayName)}
                </span>
                <span className="hidden sm:inline text-sm font-medium text-slate-800 dark:text-slate-200 max-w-[140px] truncate">
                  {currentUser.displayName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg py-1.5 z-50 text-sm">
                  <div className="px-3.5 py-2 border-b border-slate-100 dark:border-slate-800">
                    <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {currentUser.displayName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {currentUser.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateView('profile')}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-2.5 cursor-pointer"
                  >
                    <User className="w-4 h-4" />
                    My Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateView('settings')}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Settings className="w-4 h-4" />
                    Settings
                  </button>
                  <div className="border-t border-slate-100 dark:border-slate-800 mt-1 pt-1">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full text-left px-3.5 py-2 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center gap-2.5 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-5xl w-full mx-auto space-y-6">
          {toast && (
            <div
              role="status"
              className="px-4 py-3 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-sm flex items-center justify-between gap-4 border border-slate-700"
            >
              <span>{toast}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {!activeLearner ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                No student profile is linked to this account yet.
              </p>
              <button
                type="button"
                onClick={handleLogout}
                className="px-4 py-2 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 cursor-pointer"
              >
                Return to Sign In
              </button>
            </div>
          ) : (
            <>
              {route.view === 'dashboard' && (
                <DashboardPage
                  learner={activeLearner}
                  careerTitle={careerTitle}
                  gapReport={gapReport}
                  roadmap={roadmap}
                  recentActivity={recentActivity}
                  assignedAssessments={assignedAssessments}
                  onNavigateView={navigateView}
                  onLearnerUpdated={handleLearnerUpdated}
                />
              )}
              {route.view === 'my-courses' && (
                <MyCoursesPage
                  learner={activeLearner}
                  onNavigateView={navigateView}
                  onNotify={showToast}
                />
              )}
              {route.view === 'course-player' && (
                <CoursePlayerPage
                  learner={activeLearner}
                  courseId={route.params.get('courseId')}
                  initialLessonId={route.params.get('lessonId')}
                  onNavigateView={navigateView}
                  onAskTutorWithContext={(cId, lId) => {
                    setTutorContext({ courseId: cId, lessonId: lId });
                    navigateView('tutor');
                  }}
                  onNotify={showToast}
                />
              )}
              {route.view === 'assignments' && (
                <AssignmentsPage
                  learner={activeLearner}
                  onOpenCourse={(courseId) => navigateView('course-player', { courseId })}
                  onNotify={showToast}
                />
              )}
              {route.view === 'calendar' && (
                <LearningCalendarPage onNotify={showToast} />
              )}
              {route.view === 'planner' && (
                <LearningPlannerPage onNotify={showToast} />
              )}
              {route.view === 'skills' && (
                <MySkillsPage
                  learner={activeLearner}
                  skills={skills}
                  onLearnerUpdated={handleLearnerUpdated}
                  onStartSkillTest={(ids) => {
                    setAssessmentFocusSkillIds(ids);
                    navigateView('assessment');
                  }}
                  onNotify={showToast}
                />
              )}
              {route.view === 'skill-gaps' && (
                <SkillGapPage
                  gapReport={gapReport}
                  onStartSkillTest={(ids) => {
                    setAssessmentFocusSkillIds(ids);
                    navigateView('assessment');
                  }}
                  onNavigateView={navigateView}
                />
              )}
              {route.view === 'notes' && <NotesPage onNotify={showToast} />}
              {route.view === 'tutor' && (
                <TutorPage
                  initialContext={tutorContext}
                  onClearContext={() => setTutorContext(null)}
                  onNotify={showToast}
                />
              )}
              {route.view === 'notifications' && (
                <NotificationsPage
                  user={currentUser}
                  notifications={platformNotifications}
                  onMarkRead={handleMarkNotificationRead}
                  onMarkAllRead={handleMarkAllRead}
                  onUserPrefsUpdated={(prefs) =>
                    setCurrentUser({ ...currentUser, notificationPreferences: prefs })
                  }
                  onNotify={showToast}
                />
              )}
              {route.view === 'profile' && (
                <LearnerProfilePage
                  learner={activeLearner}
                  careers={careers}
                  skills={skills}
                  proficiencyScale={proficiencyScale}
                  onProfileSaved={handleProfileSaved}
                  onNavigateView={navigateView}
                  onBack={handleGoBack}
                />
              )}
              {(route.view === 'assessment' || route.view === 'assessment-results') && (
                <AssessmentPage
                  learner={activeLearner}
                  careers={careers}
                  skills={skills}
                  gapReport={gapReport}
                  assignedAssessments={assignedAssessments}
                  focusSkillIds={assessmentFocusSkillIds}
                  mode={route.view === 'assessment-results' ? 'results' : 'test'}
                  onAssessmentCompleted={(updated) => handleLearnerUpdated(updated)}
                  onAssignedUpdated={handleAssignedUpdated}
                  onNavigateView={navigateView}
                  onBack={handleGoBack}
                  onNotify={showToast}
                />
              )}
              {route.view === 'roadmap' && (
                <LearningRoadmapPage
                  learner={activeLearner}
                  careerTitle={careerTitle}
                  roadmap={roadmap}
                  routeParams={route.params}
                  onRoadmapUpdated={(updatedLearner, updatedRoadmap) => {
                    setActiveLearner(updatedLearner);
                    setRoadmap(updatedRoadmap);
                    refreshLearnerData(updatedLearner.id);
                    showToast('Progress updated.');
                  }}
                  onLearnerUpdated={handleLearnerUpdated}
                  onNavigateView={navigateView}
                  onBack={handleGoBack}
                  onNotify={showToast}
                />
              )}
              {route.view === 'resources' && (
                <CoursesPage
                  learner={activeLearner}
                  skills={skills}
                  careers={careers}
                  routeParams={route.params}
                  onNavigateView={navigateView}
                  onBack={handleGoBack}
                  onLearnerUpdated={handleLearnerUpdated}
                  onNotify={showToast}
                />
              )}
              {route.view === 'progress' && (
                <AchievementsPage
                  learner={activeLearner}
                  careerTitle={careerTitle}
                  roadmap={roadmap}
                  gapReport={gapReport}
                  recentActivity={recentActivity}
                  onNavigateView={navigateView}
                  onLearnerUpdated={handleLearnerUpdated}
                  onBack={handleGoBack}
                />
              )}
              {route.view === 'settings' && (
                <SettingsPage
                  user={currentUser}
                  learner={activeLearner}
                  onLearnerUpdated={handleLearnerUpdated}
                  onSignOut={handleLogout}
                  onGoDashboard={() => navigateView('dashboard')}
                  onBack={handleGoBack}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
