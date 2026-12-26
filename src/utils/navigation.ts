import type { LearnerProfile, PageId, UserRole } from '../types';

export type AdminNavId =
  | 'overview'
  | 'users'
  | 'activity'
  | 'assessments'
  | 'results'
  | 'skill-analytics'
  | 'courses'
  | 'interventions'
  | 'organisations'
  | 'reports'
  | 'notifications'
  | 'security'
  | 'audit-logs'
  | 'settings';

export const ADMIN_PATH_BY_NAV: Record<AdminNavId, string> = {
  overview: '/admin',
  users: '/admin/users',
  activity: '/admin/activity',
  assessments: '/admin/assessments',
  results: '/admin/results',
  'skill-analytics': '/admin/skill-analytics',
  courses: '/admin/courses',
  interventions: '/admin/interventions',
  organisations: '/admin/organisations',
  reports: '/admin/reports',
  notifications: '/admin/notifications',
  security: '/admin/security',
  'audit-logs': '/admin/audit-logs',
  settings: '/admin/settings',
};

export function isAdminUserRole(role?: UserRole): boolean {
  return Boolean(role && role !== 'student');
}

export function isAdminLoginPath(pathname: string = window.location.pathname): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return clean === '/admin/login';
}

export function parseCertificateVerifyCode(pathname: string = window.location.pathname): string | null {
  const clean = pathname.replace(/\/+$/, '');
  const match = clean.match(/^\/certificates\/verify\/([^/]+)$/i);
  return match ? decodeURIComponent(match[1]) : null;
}

export function parseAdminLocationRoute(pathname: string = window.location.pathname): AdminNavId {
  const clean = pathname.replace(/\/+$/, '') || '/admin';
  const entry = Object.entries(ADMIN_PATH_BY_NAV).find(([, p]) => p === clean);
  if (entry) return entry[0] as AdminNavId;
  if (clean.startsWith('/admin/users/')) return 'users';
  return 'overview';
}

export type StudentNavId =
  | 'dashboard'
  | 'my-courses'
  | 'assignments'
  | 'assessment'
  | 'calendar'
  | 'planner'
  | 'skills'
  | 'skill-gaps'
  | 'roadmap'
  | 'resources'
  | 'notes'
  | 'progress'
  | 'tutor'
  | 'notifications'
  | 'profile'
  | 'settings';

export type StudentRouteView = StudentNavId | 'assessment-results' | 'course-player';

export interface RouteState {
  view: StudentRouteView;
  navId: StudentNavId;
  params: URLSearchParams;
}

const PATH_BY_VIEW: Record<StudentRouteView, string> = {
  dashboard: '/dashboard',
  'my-courses': '/my-courses',
  'course-player': '/course',
  assignments: '/assignments',
  assessment: '/assessment',
  'assessment-results': '/assessment/results',
  calendar: '/calendar',
  planner: '/planner',
  skills: '/skills',
  'skill-gaps': '/skill-gaps',
  roadmap: '/learning-path',
  resources: '/resources',
  notes: '/notes',
  progress: '/progress',
  tutor: '/tutor',
  notifications: '/notifications',
  profile: '/profile',
  settings: '/settings',
};

export function routeViewToPath(
  view: StudentRouteView,
  params?: Record<string, string | undefined | null>,
): string {
  const base = PATH_BY_VIEW[view] || '/dashboard';
  if (!params) return base;
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && val !== '') {
      qs.set(key, val);
    }
  }
  const str = qs.toString();
  return str ? `${base}?${str}` : base;
}

export function navIdForView(view: StudentRouteView): StudentNavId {
  if (view === 'assessment-results') return 'assessment';
  if (view === 'course-player') return 'my-courses';
  return view;
}

export function parseLocationRoute(
  pathname: string = window.location.pathname,
  search: string = window.location.search,
): RouteState {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  let view: StudentRouteView = 'dashboard';
  switch (clean) {
    case '/':
    case '/dashboard':
      view = 'dashboard';
      break;
    case '/my-courses':
      view = 'my-courses';
      break;
    case '/course':
      view = 'course-player';
      break;
    case '/assignments':
      view = 'assignments';
      break;
    case '/calendar':
      view = 'calendar';
      break;
    case '/planner':
      view = 'planner';
      break;
    case '/skills':
      view = 'skills';
      break;
    case '/skill-gaps':
      view = 'skill-gaps';
      break;
    case '/notes':
      view = 'notes';
      break;
    case '/tutor':
      view = 'tutor';
      break;
    case '/notifications':
      view = 'notifications';
      break;
    case '/profile':
      view = 'profile';
      break;
    case '/assessment':
    case '/skill-test':
      view = 'assessment';
      break;
    case '/assessment/results':
    case '/results':
      view = 'assessment-results';
      break;
    case '/learning-path':
    case '/roadmap':
      view = 'roadmap';
      break;
    case '/resources':
    case '/courses':
      view = 'resources';
      break;
    case '/progress':
    case '/achievements':
      view = 'progress';
      break;
    case '/settings':
      view = 'settings';
      break;
    default:
      view = 'dashboard';
      break;
  }

  return {
    view,
    navId: navIdForView(view),
    params,
  };
}

export function normalizePageIdToView(target: PageId): StudentRouteView {
  switch (target) {
    case 'profile':
      return 'profile';
    case 'my-courses':
    case 'learning-modules':
      return 'my-courses';
    case 'assignments':
      return 'assignments';
    case 'skills':
      return 'skills';
    case 'gaps':
    case 'skill-analytics':
      return 'skill-gaps';
    case 'assessment':
    case 'quizzes':
      return 'assessment';
    case 'roadmap':
      return 'roadmap';
    case 'courses':
    case 'learning-resources':
      return 'resources';
    case 'notifications':
      return 'notifications';
    case 'assistant':
      return 'tutor';
    case 'achievements':
    case 'learning-progress':
    case 'reports':
      return 'progress';
    case 'settings':
      return 'settings';
    default:
      return 'dashboard';
  }
}

export interface ProfileCompletionItem {
  key: 'education' | 'department' | 'skills' | 'careerGoal';
  label: string;
  done: boolean;
}

export interface ProfileCompletionResult {
  percent: number;
  completedCount: number;
  totalCount: number;
  isComplete: boolean;
  items: ProfileCompletionItem[];
  missingLabels: string[];
}

export function computeProfileCompletion(learner: LearnerProfile): ProfileCompletionResult {
  const hasEducation = Boolean(
    learner.educationLevel?.trim() && learner.educationLevel.trim() !== 'Not specified',
  );
  const hasDepartment = Boolean(learner.department?.trim());
  const hasSkills = learner.skills.some(
    (s) => s.selfAssessedLevel > 0 || s.assessedLevel !== null,
  );
  const hasCareerGoal = Boolean(
    learner.careerGoalId?.trim() || learner.customTargetRole?.trim(),
  );

  const items: ProfileCompletionItem[] = [
    { key: 'education', label: 'Education details', done: hasEducation },
    { key: 'department', label: 'Department', done: hasDepartment },
    { key: 'skills', label: 'Existing skills', done: hasSkills },
    { key: 'careerGoal', label: 'Career goal', done: hasCareerGoal },
  ];

  const completedCount = items.filter((i) => i.done).length;
  const totalCount = items.length;
  const percent = Math.round((completedCount / totalCount) * 100);
  const missingLabels = items.filter((i) => !i.done).map((i) => i.label);

  return {
    percent,
    completedCount,
    totalCount,
    isComplete: completedCount === totalCount,
    items,
    missingLabels,
  };
}

export function getStartOfCurrentWeek(): Date {
  const now = new Date();
  const day = now.getDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);
  monday.setHours(0, 0, 0, 0);
  return monday;
}

export function computeWeeklyProgress(learner: LearnerProfile): {
  targetSkills: number;
  completedSkillsThisWeek: number;
  targetHours: number;
  loggedHoursThisWeek: number;
  skillsPercent: number;
  hoursPercent: number;
  weekLogsCount: number;
} {
  const weekStart = getStartOfCurrentWeek().getTime();
  const targetSkills = learner.weeklyGoal?.skillsPerWeek || 2;
  const targetHours = learner.weeklyGoal?.hoursPerWeek || learner.hoursPerWeek || 6;

  const completedDates = learner.completedSkillDates || {};
  const completedSkillsThisWeek = Object.entries(completedDates).filter(([skillId, iso]) => {
    if (learner.roadmapProgress[skillId] !== 'Completed') return false;
    const ts = new Date(iso).getTime();
    return Number.isFinite(ts) && ts >= weekStart;
  }).length;

  const weekLogs = (learner.weeklyStudyLogs || []).filter((log) => {
    const ts = new Date(log.loggedAt).getTime();
    return Number.isFinite(ts) && ts >= weekStart;
  });

  const loggedHoursThisWeek = Number(
    weekLogs.reduce((sum, entry) => sum + (Number(entry.hours) || 0), 0).toFixed(1),
  );

  return {
    targetSkills,
    completedSkillsThisWeek,
    targetHours,
    loggedHoursThisWeek,
    skillsPercent: Math.min(100, Math.round((completedSkillsThisWeek / Math.max(1, targetSkills)) * 100)),
    hoursPercent: Math.min(100, Math.round((loggedHoursThisWeek / Math.max(1, targetHours)) * 100)),
    weekLogsCount: weekLogs.length,
  };
}
