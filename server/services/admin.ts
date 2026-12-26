import crypto from 'node:crypto';
import {
  getActivityLogs,
  getAdminAssessments,
  getAssessmentAssignments,
  getAssessmentSubmissions,
  getAuditLogs,
  getCareers,
  getCourses,
  getInterventions,
  getLearners,
  getLmsCatalog,
  getLmsProgressList,
  getOrganisations,
  getPlatformNotifications,
  getSkills,
  getUsers,
  saveAdminAssessments,
  saveAssessmentAssignments,
  saveAssessmentSubmissions,
  saveAuditLogs,
  saveInterventions,
  saveLearners,
  saveOrganisations,
  savePlatformNotifications,
  saveUsers,
} from '../store.ts';
import type {
  AdminAssessment,
  AdminAssessmentQuestion,
  AdminQuestionFormat,
  AssessmentAssignment,
  AssessmentAttempt,
  AssessmentSubmission,
  AssignmentLifecycleStatus,
  AssignmentPriority,
  AuditLogEntry,
  AuthUser,
  LearnerProfile,
  LearnerSkillRecord,
  LearningIntervention,
  Organisation,
  PlatformNotification,
  ProficiencyLevel,
  SkillScoreSnapshot,
  SubmissionAnswerItem,
  SubmissionSkillImpact,
  UserRole,
} from '../types.ts';
import { isUserOnline, toPublicUser } from './auth.ts';
import { logActivity } from './activity.ts';
import { analyzeSkillGaps } from './member2.ts';
import { generateLearningPath } from './member3.ts';

export type AdminPermission =
  | 'overview.read'
  | 'users.read'
  | 'users.manage'
  | 'users.roles'
  | 'activity.read'
  | 'assessments.manage'
  | 'assessments.evaluate'
  | 'courses.manage'
  | 'skills.manage'
  | 'interventions.manage'
  | 'notifications.send'
  | 'organisations.manage'
  | 'reports.export'
  | 'audit.read'
  | 'settings.manage';

const ALL_PERMISSIONS: AdminPermission[] = [
  'overview.read',
  'users.read',
  'users.manage',
  'users.roles',
  'activity.read',
  'assessments.manage',
  'assessments.evaluate',
  'courses.manage',
  'skills.manage',
  'interventions.manage',
  'notifications.send',
  'organisations.manage',
  'reports.export',
  'audit.read',
  'settings.manage',
];

export const ROLE_PERMISSIONS: Record<UserRole, AdminPermission[]> = {
  super_admin: ALL_PERMISSIONS,
  admin: ALL_PERMISSIONS,
  platform_admin: ALL_PERMISSIONS.filter((p) => p !== 'users.roles'),
  assessment_manager: [
    'overview.read',
    'users.read',
    'activity.read',
    'assessments.manage',
    'assessments.evaluate',
    'interventions.manage',
    'notifications.send',
    'reports.export',
  ],
  instructor: [
    'overview.read',
    'users.read',
    'activity.read',
    'assessments.manage',
    'assessments.evaluate',
    'interventions.manage',
    'notifications.send',
    'reports.export',
  ],
  professor: [
    'overview.read',
    'users.read',
    'activity.read',
    'assessments.manage',
    'assessments.evaluate',
    'interventions.manage',
    'notifications.send',
    'reports.export',
  ],
  org_admin: [
    'overview.read',
    'users.read',
    'users.manage',
    'activity.read',
    'assessments.manage',
    'assessments.evaluate',
    'interventions.manage',
    'notifications.send',
    'reports.export',
  ],
  student: [],
};

export function isAdminRole(role: UserRole): boolean {
  return role !== 'student';
}

export function hasPermission(role: UserRole, permission: AdminPermission): boolean {
  return (ROLE_PERMISSIONS[role] || []).includes(permission);
}

export function getActorScopeOrgId(actor: { role: UserRole; organisationId?: string }): string | null {
  if (actor.role === 'org_admin') {
    return actor.organisationId || '__unassigned_org__';
  }
  return null;
}

export function isAllowedInOrg(
  actor: { role: UserRole; organisationId?: string },
  targetOrgId?: string,
): boolean {
  const scope = getActorScopeOrgId(actor);
  if (!scope) return true;
  return targetOrgId === scope;
}

export function recordAuditLog(input: {
  actorUserId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  resourceType: AuditLogEntry['resourceType'];
  resourceId: string;
  targetUserId?: string;
  previousValue?: unknown;
  updatedValue?: unknown;
  reason?: string;
}): AuditLogEntry {
  const logs = getAuditLogs();
  const entry: AuditLogEntry = {
    id: `aud_${crypto.randomUUID().slice(0, 8)}`,
    actorUserId: input.actorUserId,
    actorName: input.actorName,
    actorRole: input.actorRole,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    targetUserId: input.targetUserId,
    previousValue: input.previousValue,
    updatedValue: input.updatedValue,
    reason: input.reason,
    timestamp: new Date().toISOString(),
  };
  logs.unshift(entry);
  saveAuditLogs(logs);
  return entry;
}

export function createPlatformNotification(input: {
  recipientUserId: string;
  recipientName?: string;
  type: PlatformNotification['type'];
  title: string;
  message: string;
  link?: string;
  channel?: 'in_app' | 'email';
  sentByUserId: string;
  sentByName: string;
}): PlatformNotification {
  const list = getPlatformNotifications();
  const channel = input.channel === 'email' ? 'email' : 'in_app';
  const entry: PlatformNotification = {
    id: `ntf_${crypto.randomUUID().slice(0, 8)}`,
    recipientUserId: input.recipientUserId,
    recipientName: input.recipientName,
    type: input.type,
    title: input.title,
    message: input.message,
    link: input.link,
    channel,
    deliveryStatus: channel === 'in_app' ? 'delivered' : 'not_configured',
    sentByUserId: input.sentByUserId,
    sentByName: input.sentByName,
    readAt: null,
    createdAt: new Date().toISOString(),
  };
  list.unshift(entry);
  savePlatformNotifications(list);
  return entry;
}

// CSV Formula-Injection Safe Escaping
export function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  const needsPrefix = /^[=+\-@\t\r]/.test(str);
  const safe = needsPrefix ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return lines.join('\n');
}

function resolveDateRange(range?: string, startParam?: string, endParam?: string) {
  const now = new Date();
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  const start = new Date(now);
  let label = 'Last 30 days';

  if (range === 'today') {
    start.setHours(0, 0, 0, 0);
    label = 'Today';
  } else if (range === '7d') {
    start.setDate(now.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    label = 'Last 7 days';
  } else if (range === '90d') {
    start.setDate(now.getDate() - 89);
    start.setHours(0, 0, 0, 0);
    label = 'Last 90 days';
  } else if (range === 'custom' && startParam && endParam) {
    const ps = new Date(startParam);
    const pe = new Date(endParam);
    if (!Number.isNaN(ps.getTime()) && !Number.isNaN(pe.getTime())) {
      ps.setHours(0, 0, 0, 0);
      pe.setHours(23, 59, 59, 999);
      return { start: ps, end: pe, label: `${startParam} to ${endParam}` };
    }
    start.setDate(now.getDate() - 29);
    start.setHours(0, 0, 0, 0);
  } else {
    start.setDate(now.getDate() - 29);
    start.setHours(0, 0, 0, 0);
  }
  return { start, end, label };
}

function getScopedUsers(actor: { role: UserRole; organisationId?: string }): AuthUser[] {
  const users = getUsers();
  const scope = getActorScopeOrgId(actor);
  if (!scope) return users;
  return users.filter((u) => u.organisationId === scope);
}

function computeUserMetrics(user: AuthUser) {
  const learners = getLearners();
  const careers = getCareers();
  const orgs = getOrganisations();
  const assignments = getAssessmentAssignments();
  const submissions = getAssessmentSubmissions();
  const lmsProgressList = getLmsProgressList();
  const lmsCatalog = getLmsCatalog();

  const learner = learners.find((l) => l.id === user.learnerId);
  const career = careers.find((c) => c.id === learner?.careerGoalId);
  const gapReport = learner ? analyzeSkillGaps(learner.id) : null;
  const org = user.organisationId ? orgs.find((o) => o.id === user.organisationId) : undefined;
  const lmsProg = learner ? lmsProgressList.find((p) => p.learnerId === learner.id) : undefined;

  const enrolledCourseIds = lmsProg?.enrolledCourseIds || [];
  let completedCoursesCount = 0;
  for (const cid of enrolledCourseIds) {
    const course = lmsCatalog.courses.find((c) => c.id === cid);
    if (!course) continue;
    const totalLessons = course.modules.reduce((acc, m) => acc + m.lessons.length, 0);
    const doneLessons = course.modules.reduce(
      (acc, m) => acc + m.lessons.filter((l) => lmsProg?.completedLessonIds.includes(l.id)).length,
      0,
    );
    if (totalLessons > 0 && doneLessons >= totalLessons) {
      completedCoursesCount += 1;
    }
  }

  const userAssignments = assignments.filter((a) => a.userId === user.id || (learner && a.learnerId === learner.id));
  const pendingStatuses: AssignmentLifecycleStatus[] = ['Scheduled', 'Assigned', 'In Progress'];
  const pendingAssessmentsCount = userAssignments.filter((a) => pendingStatuses.includes(a.status)).length;

  const learnerAttempts = learner?.assessmentHistory || [];
  const userSubmissions = submissions.filter((s) => s.userId === user.id || (learner && s.learnerId === learner.id));
  const completedAssessmentsCount = learnerAttempts.length;

  const scores = learnerAttempts.map((a) => a.scorePercent).filter((n) => Number.isFinite(n));
  const averageScorePercent =
    scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;

  const supportReasons: string[] = [];
  const readinessScore = gapReport?.readinessScore ?? 0;
  const failedSubs = userSubmissions.filter((s) => s.status === 'Failed').length;
  const lastSeenIso = user.lastActiveAt || user.lastLoginAt || learner?.updatedAt || user.createdAt;
  const daysSinceActive = Math.floor((Date.now() - new Date(lastSeenIso).getTime()) / (1000 * 60 * 60 * 24));

  if (user.role === 'student') {
    if (failedSubs > 0) supportReasons.push(`${failedSubs} failed assessment(s)`);
    if (readinessScore < 40 && (learner?.skills.length || 0) >= 0) {
      supportReasons.push(`Low readiness (${readinessScore}%)`);
    }
    if (averageScorePercent !== null && averageScorePercent < 55) {
      supportReasons.push(`Avg score ${averageScorePercent}%`);
    }
    if (pendingAssessmentsCount > 0) {
      const overdue = userAssignments.some(
        (a) =>
          pendingStatuses.includes(a.status) &&
          a.dueDate &&
          new Date(a.dueDate).getTime() < Date.now(),
      );
      if (overdue) supportReasons.push('Overdue assessment');
    }
    if (daysSinceActive >= 14) {
      supportReasons.push(`Inactive ${daysSinceActive}d`);
    }
  }

  return {
    id: user.id,
    displayName: user.displayName,
    email: user.email,
    role: user.role || 'student',
    status: user.status || 'active',
    organisationId: user.organisationId,
    organisationName: org?.name,
    department: user.department || learner?.department || '—',
    educationLevel: user.educationLevel || learner?.educationLevel || '—',
    careerGoalId: learner?.careerGoalId || '',
    careerGoalTitle: learner?.customTargetRole?.trim() || career?.title || 'Not selected',
    readinessScore,
    enrolledCoursesCount: enrolledCourseIds.length,
    completedCoursesCount,
    pendingAssessmentsCount,
    completedAssessmentsCount,
    averageScorePercent,
    skillsCount: learner?.skills.length || 0,
    needsSupport: supportReasons.length > 0,
    supportReasons,
    isOnline: isUserOnline(user.id),
    isDemo: user.isDemo,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt || null,
    lastActiveAt: user.lastActiveAt || null,
    learnerId: user.learnerId,
  };
}

export function getAdminOverview(
  actor: { role: UserRole; organisationId?: string },
  options?: { range?: string; start?: string; end?: string },
) {
  const { start, end, label } = resolveDateRange(options?.range, options?.start, options?.end);
  const startMs = start.getTime();
  const endMs = end.getTime();

  const users = getScopedUsers(actor);
  const userIds = new Set(users.map((u) => u.id));
  const learnerIds = new Set(users.map((u) => u.learnerId));
  const rows = users.map(computeUserMetrics);

  const activities = getActivityLogs().filter((a) => userIds.has(a.userId) || (a.targetUserId && userIds.has(a.targetUserId)));
  const rangeActivities = activities.filter((a) => {
    const ts = new Date(a.timestamp).getTime();
    return ts >= startMs && ts <= endMs;
  });

  const activeUserIdsInRange = new Set<string>();
  for (const act of rangeActivities) {
    if (userIds.has(act.userId)) activeUserIdsInRange.add(act.userId);
  }
  for (const u of users) {
    const la = u.lastActiveAt || u.lastLoginAt;
    if (la) {
      const ts = new Date(la).getTime();
      if (ts >= startMs && ts <= endMs) activeUserIdsInRange.add(u.id);
    }
  }

  const newRegistrations = users.filter((u) => {
    const ts = new Date(u.createdAt).getTime();
    return ts >= startMs && ts <= endMs;
  }).length;

  const onlineUsers = users.filter((u) => isUserOnline(u.id)).length;
  const activeUsers = activeUserIdsInRange.size;
  const inactiveUsers = Math.max(0, users.length - activeUsers);

  const totalEnrolledCourses = rows.reduce((sum, r) => sum + r.enrolledCoursesCount, 0);
  const completedCourses = rows.reduce((sum, r) => sum + r.completedCoursesCount, 0);
  const coursesInProgress = Math.max(0, totalEnrolledCourses - completedCourses);

  const assignments = getAssessmentAssignments().filter((a) => userIds.has(a.userId) || learnerIds.has(a.learnerId));
  const pendingStatuses: AssignmentLifecycleStatus[] = ['Scheduled', 'Assigned', 'In Progress'];
  const pendingAssessments = assignments.filter((a) => pendingStatuses.includes(a.status)).length;

  const learners = getLearners().filter((l) => learnerIds.has(l.id));
  const allAttempts = learners.flatMap((l) => l.assessmentHistory || []);
  const rangeAttempts = allAttempts.filter((att) => {
    const ts = new Date(att.attemptedAt).getTime();
    return ts >= startMs && ts <= endMs;
  });
  const completedAssessments = rangeAttempts.length;
  const allScores = allAttempts.map((a) => a.scorePercent).filter((n) => Number.isFinite(n));
  const averageAssessmentScore =
    allScores.length > 0 ? Math.round(allScores.reduce((a, b) => a + b, 0) / allScores.length) : null;

  const learnersNeedingSupport = rows
    .filter((r) => r.needsSupport)
    .map((r) => ({
      userId: r.id,
      learnerId: r.learnerId,
      name: r.displayName,
      email: r.email,
      careerGoalTitle: r.careerGoalTitle,
      readinessScore: r.readinessScore,
      reasons: r.supportReasons,
      pendingAssessments: r.pendingAssessmentsCount,
    }));

  // Daily Active Users chart (up to 14 visible buckets or full range)
  const dayBuckets = new Map<string, { activeUsers: Set<string>; registrations: number }>();
  const dayCount = Math.min(31, Math.max(1, Math.ceil((endMs - startMs) / (1000 * 60 * 60 * 24))));
  for (let i = dayCount - 1; i >= 0; i--) {
    const d = new Date(end);
    d.setDate(end.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    dayBuckets.set(key, { activeUsers: new Set(), registrations: 0 });
  }
  for (const act of rangeActivities) {
    const key = act.timestamp.slice(0, 10);
    const bucket = dayBuckets.get(key);
    if (bucket && userIds.has(act.userId)) bucket.activeUsers.add(act.userId);
  }
  for (const u of users) {
    const regKey = u.createdAt.slice(0, 10);
    const rb = dayBuckets.get(regKey);
    if (rb) rb.registrations += 1;
    const actKey = (u.lastActiveAt || u.lastLoginAt || '').slice(0, 10);
    const ab = dayBuckets.get(actKey);
    if (ab) ab.activeUsers.add(u.id);
  }
  const dailyActiveUsers = Array.from(dayBuckets.entries()).map(([date, v]) => ({
    date: date.slice(5),
    active: v.activeUsers.size,
    registrations: v.registrations,
  }));

  // Assessment completion status breakdown
  const submissions = getAssessmentSubmissions().filter((s) => userIds.has(s.userId) || learnerIds.has(s.learnerId));
  const assessmentCompletion = [
    { name: 'Assigned', count: assignments.filter((a) => a.status === 'Assigned' || a.status === 'Scheduled').length },
    { name: 'In Progress', count: assignments.filter((a) => a.status === 'In Progress').length },
    { name: 'Under Review', count: assignments.filter((a) => a.status === 'Under Review' || a.status === 'Submitted').length },
    { name: 'Passed', count: assignments.filter((a) => a.status === 'Passed').length },
    { name: 'Failed', count: assignments.filter((a) => a.status === 'Failed').length },
  ];

  // Score distribution across real attempts
  const scoreBands = [
    { range: '0-39%', count: 0 },
    { range: '40-59%', count: 0 },
    { range: '60-79%', count: 0 },
    { range: '80-100%', count: 0 },
  ];
  for (const score of allScores) {
    if (score < 40) scoreBands[0].count += 1;
    else if (score < 60) scoreBands[1].count += 1;
    else if (score < 80) scoreBands[2].count += 1;
    else scoreBands[3].count += 1;
  }

  // Course participation
  const lmsCatalog = getLmsCatalog();
  const lmsProgressList = getLmsProgressList().filter((p) => learnerIds.has(p.learnerId));
  const courseParticipation = lmsCatalog.courses.map((course) => {
    const enrolled = lmsProgressList.filter((p) => p.enrolledCourseIds.includes(course.id)).length;
    const totalLessons = course.modules.reduce((acc, m) => acc + m.lessons.length, 0);
    const completed = lmsProgressList.filter((p) => {
      if (!p.enrolledCourseIds.includes(course.id)) return false;
      const done = course.modules.reduce(
        (acc, m) => acc + m.lessons.filter((l) => p.completedLessonIds.includes(l.id)).length,
        0,
      );
      return totalLessons > 0 && done >= totalLessons;
    }).length;
    return { name: course.code || course.title.slice(0, 18), enrolled, completed };
  });

  // Top skill gaps & most assessed skills
  const skillMap = new Map(getSkills().map((s) => [s.id, s]));
  const gapCounter = new Map<string, { skill: string; gapCount: number; levelSum: number; count: number }>();
  const assessedCounter = new Map<string, { skill: string; assessments: number }>();

  for (const learner of learners) {
    const report = analyzeSkillGaps(learner.id);
    if (report) {
      for (const item of report.items) {
        if (item.status !== 'Acquired') {
          const prev = gapCounter.get(item.skillId) || {
            skill: item.skillName,
            gapCount: 0,
            levelSum: 0,
            count: 0,
          };
          prev.gapCount += 1;
          prev.levelSum += item.currentLevel;
          prev.count += 1;
          gapCounter.set(item.skillId, prev);
        }
      }
    }
    for (const att of learner.assessmentHistory || []) {
      for (const sName of att.skillsEvaluated || []) {
        const key = sName.toLowerCase();
        const prev = assessedCounter.get(key) || { skill: sName, assessments: 0 };
        prev.assessments += 1;
        assessedCounter.set(key, prev);
      }
    }
  }
  for (const sub of submissions) {
    for (const imp of sub.skillImpact || []) {
      const name = skillMap.get(imp.skillId)?.name || imp.skillName;
      const key = name.toLowerCase();
      const prev = assessedCounter.get(key) || { skill: name, assessments: 0 };
      prev.assessments += 1;
      assessedCounter.set(key, prev);
    }
  }

  const topSkillGaps = Array.from(gapCounter.values())
    .sort((a, b) => b.gapCount - a.gapCount)
    .slice(0, 8)
    .map((g) => ({
      skill: g.skill.length > 24 ? `${g.skill.slice(0, 22)}…` : g.skill,
      gapCount: g.gapCount,
      avgLevel: Number((g.levelSum / Math.max(1, g.count)).toFixed(1)),
    }));

  const popularSkillsAssessed = Array.from(assessedCounter.values())
    .sort((a, b) => b.assessments - a.assessments)
    .slice(0, 8);

  const incompleteAssessments = assignments
    .filter((a) => pendingStatuses.includes(a.status))
    .slice(0, 10)
    .map((a) => ({
      assignmentId: a.id,
      assessmentTitle: a.assessmentTitle,
      learnerName: a.learnerName,
      status: a.status,
      dueDate: a.dueDate,
      priority: a.priority,
    }));

  return {
    dateRange: { label, start: start.toISOString(), end: end.toISOString() },
    kpis: {
      totalRegisteredUsers: users.length,
      activeUsers,
      onlineUsers,
      newRegistrations,
      inactiveUsers,
      totalEnrolledCourses,
      coursesInProgress,
      completedCourses,
      pendingAssessments,
      completedAssessments,
      averageAssessmentScore,
      usersRequiringSupport: learnersNeedingSupport.length,
    },
    charts: {
      dailyActiveUsers,
      assessmentCompletion,
      scoreDistribution: scoreBands,
      courseParticipation,
      topSkillGaps,
      popularSkillsAssessed,
    },
    learnersNeedingSupport,
    incompleteAssessments,
    presenceNote: 'Online counts reflect authenticated users active within the last 5 minutes.',
  };
}

export function listAdminUsers(
  actor: { role: UserRole; organisationId?: string },
  filters?: {
    search?: string;
    role?: string;
    status?: string;
    careerGoalId?: string;
    department?: string;
    organisationId?: string;
    supportOnly?: boolean;
    page?: number;
    pageSize?: number;
  },
) {
  let rows = getScopedUsers(actor).map(computeUserMetrics);

  if (filters?.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    rows = rows.filter(
      (r) =>
        r.displayName.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q) ||
        r.careerGoalTitle.toLowerCase().includes(q),
    );
  }
  if (filters?.role && filters.role !== 'all') {
    rows = rows.filter((r) => r.role === filters.role);
  }
  if (filters?.status && filters.status !== 'all') {
    rows = rows.filter((r) => r.status === filters.status);
  }
  if (filters?.careerGoalId && filters.careerGoalId !== 'all') {
    rows = rows.filter((r) => r.careerGoalId === filters.careerGoalId);
  }
  if (filters?.department && filters.department !== 'all') {
    rows = rows.filter((r) => r.department.toLowerCase() === filters.department!.toLowerCase());
  }
  if (filters?.organisationId && filters.organisationId !== 'all') {
    rows = rows.filter((r) => r.organisationId === filters.organisationId);
  }
  if (filters?.supportOnly) {
    rows = rows.filter((r) => r.needsSupport);
  }

  const total = rows.length;
  const pageSize = Math.max(5, Math.min(100, Number(filters?.pageSize) || 20));
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(totalPages, Number(filters?.page) || 1));
  const start = (page - 1) * pageSize;

  return {
    users: rows.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export function getAdminUser360(
  actor: { role: UserRole; organisationId?: string },
  userId: string,
  filters?: { eventType?: string; start?: string; end?: string },
) {
  const user = getUsers().find((u) => u.id === userId);
  if (!user) return { error: 'User not found.', status: 404 as const };
  if (!isAllowedInOrg(actor, user.organisationId)) {
    return { error: 'Access denied: user belongs to another organisation.', status: 403 as const };
  }

  const learner = getLearners().find((l) => l.id === user.learnerId) || null;
  const metrics = computeUserMetrics(user);
  const gapReport = learner ? analyzeSkillGaps(learner.id) : null;
  const roadmap = learner ? generateLearningPath(learner.id) : null;
  const skillsMap = new Map(getSkills().map((s) => [s.id, s]));

  const skillInventory = (learner?.skills || []).map((s) => ({
    ...s,
    skillName: skillsMap.get(s.skillId)?.name || s.skillId,
    category: skillsMap.get(s.skillId)?.category || 'General',
  }));

  const assignments = getAssessmentAssignments().filter(
    (a) => a.userId === user.id || (learner && a.learnerId === learner.id),
  );
  const submissions = getAssessmentSubmissions().filter(
    (s) => s.userId === user.id || (learner && s.learnerId === learner.id),
  );
  const interventions = getInterventions().filter(
    (i) => i.userId === user.id || (learner && i.learnerId === learner.id),
  );
  const notifications = getPlatformNotifications().filter((n) => n.recipientUserId === user.id);

  let timeline = getActivityLogs().filter(
    (a) => a.userId === user.id || a.targetUserId === user.id,
  );
  if (filters?.eventType && filters.eventType !== 'all') {
    const t = filters.eventType.toLowerCase();
    timeline = timeline.filter(
      (a) => (a.eventType || a.action).toLowerCase().includes(t),
    );
  }
  if (filters?.start) {
    const sMs = new Date(filters.start).getTime();
    if (Number.isFinite(sMs)) timeline = timeline.filter((a) => new Date(a.timestamp).getTime() >= sMs);
  }
  if (filters?.end) {
    const eMs = new Date(filters.end).getTime();
    if (Number.isFinite(eMs)) timeline = timeline.filter((a) => new Date(a.timestamp).getTime() <= eMs + 86_400_000);
  }

  return {
    user: toPublicUser(user),
    metrics,
    learner,
    gapReport,
    roadmap,
    skillInventory,
    assignments,
    submissions,
    interventions,
    notifications,
    timeline,
  };
}

export function updateAdminUserProfile(
  actor: { id: string; displayName: string; role: UserRole; organisationId?: string },
  targetUserId: string,
  patch: {
    displayName?: string;
    department?: string;
    educationLevel?: string;
    institution?: string;
    organisationId?: string | null;
    careerGoalId?: string;
    role?: UserRole;
  },
) {
  const users = getUsers();
  const idx = users.findIndex((u) => u.id === targetUserId);
  if (idx === -1) return { error: 'User not found.', status: 404 as const };
  const target = users[idx];

  if (!isAllowedInOrg(actor, target.organisationId)) {
    return { error: 'Access denied for user outside your organisation.', status: 403 as const };
  }
  if (patch.role !== undefined && patch.role !== target.role && !hasPermission(actor.role, 'users.roles')) {
    return { error: 'Only Super Administrators can modify user roles.', status: 403 as const };
  }

  const prevSnapshot = {
    displayName: target.displayName,
    department: target.department,
    educationLevel: target.educationLevel,
    organisationId: target.organisationId,
    role: target.role,
  };

  users[idx] = {
    ...target,
    displayName: patch.displayName?.trim() || target.displayName,
    department: patch.department !== undefined ? patch.department.trim() : target.department,
    educationLevel:
      patch.educationLevel !== undefined ? patch.educationLevel.trim() : target.educationLevel,
    institution: patch.institution !== undefined ? patch.institution.trim() : target.institution,
    organisationId:
      patch.organisationId === null
        ? undefined
        : patch.organisationId !== undefined
          ? patch.organisationId
          : target.organisationId,
    role: patch.role || target.role,
  };
  saveUsers(users);

  if (patch.careerGoalId || patch.displayName || patch.department !== undefined || patch.educationLevel !== undefined) {
    const learners = getLearners();
    const lIdx = learners.findIndex((l) => l.id === target.learnerId);
    if (lIdx >= 0) {
      learners[lIdx] = {
        ...learners[lIdx],
        name: patch.displayName?.trim() || learners[lIdx].name,
        department: patch.department !== undefined ? patch.department.trim() : learners[lIdx].department,
        educationLevel:
          patch.educationLevel !== undefined ? patch.educationLevel.trim() : learners[lIdx].educationLevel,
        careerGoalId: patch.careerGoalId || learners[lIdx].careerGoalId,
        updatedAt: new Date().toISOString(),
      };
      saveLearners(learners);
    }
  }

  recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.displayName,
    actorRole: actor.role,
    action: 'Updated User Account',
    resourceType: 'user',
    resourceId: target.id,
    targetUserId: target.id,
    previousValue: prevSnapshot,
    updatedValue: {
      displayName: users[idx].displayName,
      department: users[idx].department,
      educationLevel: users[idx].educationLevel,
      organisationId: users[idx].organisationId,
      role: users[idx].role,
    },
  });

  return { user: toPublicUser(users[idx]) };
}

export function setAccountStatus(
  actor: { id: string; displayName: string; role: UserRole; organisationId?: string },
  targetUserId: string,
  status: 'active' | 'suspended',
  reason?: string,
) {
  const users = getUsers();
  const idx = users.findIndex((u) => u.id === targetUserId);
  if (idx === -1) return { error: 'User not found.', status: 404 as const };
  const target = users[idx];
  if (!isAllowedInOrg(actor, target.organisationId)) {
    return { error: 'Access denied for user outside your organisation.', status: 403 as const };
  }
  if (target.id === actor.id && status === 'suspended') {
    return { error: 'You cannot suspend your own administrator account.', status: 400 as const };
  }
  if (target.isDemo && status === 'suspended') {
    return { error: 'Demo showcase accounts cannot be suspended.', status: 400 as const };
  }

  const prevStatus = target.status || 'active';
  users[idx] = {
    ...target,
    status,
    suspendedReason: status === 'suspended' ? reason?.trim() || 'Suspended by administrator' : undefined,
    suspendedAt: status === 'suspended' ? new Date().toISOString() : undefined,
  };
  saveUsers(users);

  recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.displayName,
    actorRole: actor.role,
    action: status === 'suspended' ? 'Suspended User Account' : 'Reactivated User Account',
    resourceType: 'user',
    resourceId: target.id,
    targetUserId: target.id,
    previousValue: { status: prevStatus },
    updatedValue: { status },
    reason: reason?.trim(),
  });

  logActivity({
    userId: actor.id,
    actorName: actor.displayName,
    role: actor.role,
    eventType: status === 'suspended' ? 'account_suspended' : 'account_reactivated',
    targetUserId: target.id,
    action: status === 'suspended' ? 'Account Suspended' : 'Account Reactivated',
    details: `${target.displayName} (${target.email}) marked ${status}${reason ? ` · ${reason.trim()}` : ''}.`,
  });

  return { user: toPublicUser(users[idx]) };
}

// ---------- Assessment Management ----------

export function listAdminAssessments(actor: { role: UserRole; organisationId?: string }) {
  const scope = getActorScopeOrgId(actor);
  const assessments = getAdminAssessments().filter((a) => !scope || !a.organisationId || a.organisationId === scope);
  const assignments = getAssessmentAssignments();
  const submissions = getAssessmentSubmissions();

  return assessments.map((assessment) => {
    const relatedAssignments = assignments.filter((a) => a.assessmentId === assessment.id);
    const relatedSubmissions = submissions.filter((s) => s.assessmentId === assessment.id);
    return {
      ...assessment,
      assignedCount: relatedAssignments.length,
      pendingCount: relatedAssignments.filter((a) => ['Scheduled', 'Assigned', 'In Progress'].includes(a.status)).length,
      underReviewCount: relatedSubmissions.filter((s) => s.status === 'Under Review' || s.status === 'Submitted').length,
      evaluatedCount: relatedSubmissions.filter((s) => s.status === 'Passed' || s.status === 'Failed' || s.status === 'Evaluated').length,
    };
  });
}

const VALID_FORMATS = new Set<AdminQuestionFormat>([
  'mcq',
  'multi_select',
  'true_false',
  'short_answer',
  'scenario',
  'practical',
  'project',
]);

export function createOrUpdateAdminAssessment(
  actor: { id: string; displayName: string; role: UserRole; organisationId?: string },
  input: {
    id?: string;
    title: string;
    description?: string;
    skillIds: string[];
    careerGoalId?: string;
    difficulty?: 'Beginner' | 'Intermediate' | 'Advanced';
    passingScore?: number;
    timeLimitMinutes?: number;
    maxAttempts?: number;
    instructions?: string;
    showFeedbackImmediately?: boolean;
    startDate?: string;
    dueDate?: string;
    status?: AdminAssessment['status'];
    isReassessment?: boolean;
    questions: Array<{
      id?: string;
      format: AdminQuestionFormat;
      prompt: string;
      skillId: string;
      difficulty?: number;
      marks?: number;
      options?: string[];
      correctIndex?: number;
      correctIndices?: number[];
      acceptedKeywords?: string[];
      rubricGuide?: string;
      explanation?: string;
    }>;
  },
) {
  const title = (input.title || '').trim();
  if (title.length < 3) {
    return { error: 'Assessment title must be at least 3 characters.', status: 400 as const };
  }
  if (!Array.isArray(input.questions) || input.questions.length === 0) {
    return { error: 'Add at least one question to the assessment.', status: 400 as const };
  }

  const validSkillIds = new Set(getSkills().map((s) => s.id));
  const sanitizedQuestions: AdminAssessmentQuestion[] = [];
  for (const q of input.questions) {
    if (!q.prompt?.trim()) {
      return { error: 'Every question requires a prompt.', status: 400 as const };
    }
    const format: AdminQuestionFormat = VALID_FORMATS.has(q.format) ? q.format : 'mcq';
    const skillId = validSkillIds.has(q.skillId)
      ? q.skillId
      : input.skillIds?.find((id) => validSkillIds.has(id)) || '';
    if (!skillId) {
      return { error: 'Every question must map to a valid skill.', status: 400 as const };
    }
    const difficulty = Math.max(1, Math.min(5, Math.round(Number(q.difficulty) || 3))) as ProficiencyLevel;
    const marks = Math.max(1, Math.min(100, Number(q.marks) || 10));

    let options = Array.isArray(q.options) ? q.options.map((o) => String(o).trim()).filter(Boolean) : undefined;
    if (format === 'true_false' && (!options || options.length < 2)) {
      options = ['True', 'False'];
    }
    if ((format === 'mcq' || format === 'multi_select') && (!options || options.length < 2)) {
      return { error: `Question "${q.prompt.slice(0, 30)}..." requires at least 2 options.`, status: 400 as const };
    }

    sanitizedQuestions.push({
      id: q.id?.trim() || `aq_${crypto.randomUUID().slice(0, 8)}`,
      format,
      prompt: q.prompt.trim(),
      skillId,
      difficulty,
      marks,
      options,
      correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : 0,
      correctIndices: Array.isArray(q.correctIndices) ? q.correctIndices.map(Number) : undefined,
      acceptedKeywords: Array.isArray(q.acceptedKeywords)
        ? q.acceptedKeywords.map((k) => String(k).trim()).filter(Boolean)
        : undefined,
      rubricGuide: q.rubricGuide?.trim() || undefined,
      explanation: q.explanation?.trim() || undefined,
    });
  }

  const totalMarks = sanitizedQuestions.reduce((acc, q) => acc + q.marks, 0);
  const derivedSkillIds = Array.from(
    new Set([
      ...(input.skillIds || []).filter((id) => validSkillIds.has(id)),
      ...sanitizedQuestions.map((q) => q.skillId),
    ]),
  );

  const now = new Date().toISOString();
  const list = getAdminAssessments();
  const existingIdx = input.id ? list.findIndex((a) => a.id === input.id) : -1;

  const record: AdminAssessment = {
    id: existingIdx >= 0 ? list[existingIdx].id : `asm_${crypto.randomUUID().slice(0, 8)}`,
    title,
    description: input.description?.trim() || '',
    skillIds: derivedSkillIds,
    careerGoalId: input.careerGoalId?.trim() || undefined,
    difficulty:
      input.difficulty === 'Beginner' || input.difficulty === 'Advanced'
        ? input.difficulty
        : 'Intermediate',
    passingScore: Math.max(1, Math.min(100, Number(input.passingScore) || 60)),
    totalMarks,
    timeLimitMinutes: Math.max(5, Math.min(240, Number(input.timeLimitMinutes) || 20)),
    maxAttempts: Math.max(1, Math.min(10, Math.round(Number(input.maxAttempts) || 2))),
    instructions: input.instructions?.trim() || 'Answer all questions thoughtfully before submitting.',
    showFeedbackImmediately: input.showFeedbackImmediately !== false,
    startDate: input.startDate || undefined,
    dueDate: input.dueDate || undefined,
    status: input.status || 'Active',
    isReassessment: Boolean(input.isReassessment),
    questions: sanitizedQuestions,
    organisationId: existingIdx >= 0 ? list[existingIdx].organisationId : actor.organisationId,
    createdByUserId: existingIdx >= 0 ? list[existingIdx].createdByUserId : actor.id,
    createdByName: existingIdx >= 0 ? list[existingIdx].createdByName : actor.displayName,
    createdAt: existingIdx >= 0 ? list[existingIdx].createdAt : now,
    updatedAt: now,
  };

  if (existingIdx >= 0) {
    const prev = list[existingIdx];
    list[existingIdx] = record;
    saveAdminAssessments(list);
    recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.displayName,
      actorRole: actor.role,
      action: 'Updated Assessment',
      resourceType: 'assessment',
      resourceId: record.id,
      previousValue: { title: prev.title, status: prev.status, questionsCount: prev.questions.length },
      updatedValue: { title: record.title, status: record.status, questionsCount: record.questions.length },
    });
    return { assessment: record, created: false };
  }

  list.unshift(record);
  saveAdminAssessments(list);
  recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.displayName,
    actorRole: actor.role,
    action: 'Created Assessment',
    resourceType: 'assessment',
    resourceId: record.id,
    updatedValue: {
      title: record.title,
      skillIds: record.skillIds,
      questionsCount: record.questions.length,
      totalMarks: record.totalMarks,
      isReassessment: record.isReassessment,
    },
  });
  logActivity({
    userId: actor.id,
    actorName: actor.displayName,
    role: actor.role,
    eventType: 'assessment_created',
    action: 'Created Assessment',
    details: `Created "${record.title}" (${record.questions.length} question(s), ${record.totalMarks} marks).`,
  });

  return { assessment: record, created: true };
}

export function assignAssessmentToTargets(
  actor: { id: string; displayName: string; role: UserRole; organisationId?: string },
  input: {
    assessmentId: string;
    targetMode: 'individual' | 'users' | 'department' | 'career' | 'all_students';
    userIds?: string[];
    department?: string;
    careerGoalId?: string;
    startDate?: string;
    dueDate?: string;
    priority?: AssignmentPriority;
    instructions?: string;
    maxAttempts?: number;
    notifyImmediately?: boolean;
  },
) {
  const assessment = getAdminAssessments().find((a) => a.id === input.assessmentId);
  if (!assessment) return { error: 'Assessment not found.', status: 404 as const };

  const scopedUsers = getScopedUsers(actor);
  const learners = getLearners();
  let targets: AuthUser[] = [];

  if (input.targetMode === 'individual' || input.targetMode === 'users') {
    const idSet = new Set(input.userIds || []);
    targets = scopedUsers.filter((u) => idSet.has(u.id));
  } else if (input.targetMode === 'department' && input.department) {
    const dept = input.department.trim().toLowerCase();
    targets = scopedUsers.filter((u) => {
      const l = learners.find((lr) => lr.id === u.learnerId);
      return (u.department || l?.department || '').trim().toLowerCase() === dept;
    });
  } else if (input.targetMode === 'career' && input.careerGoalId) {
    targets = scopedUsers.filter((u) => {
      const l = learners.find((lr) => lr.id === u.learnerId);
      return l?.careerGoalId === input.careerGoalId;
    });
  } else if (input.targetMode === 'all_students') {
    targets = scopedUsers.filter((u) => u.role === 'student' && (u.status || 'active') === 'active');
  }

  if (targets.length === 0) {
    return { error: 'No matching learners found for the selected assignment target.', status: 400 as const };
  }

  const now = new Date().toISOString();
  const status: AssignmentLifecycleStatus =
    input.startDate && new Date(input.startDate).getTime() > Date.now() ? 'Scheduled' : 'Assigned';
  const assignments = getAssessmentAssignments();
  const created: AssessmentAssignment[] = [];

  for (const target of targets) {
    const assignment: AssessmentAssignment = {
      id: `asg_${crypto.randomUUID().slice(0, 8)}`,
      assessmentId: assessment.id,
      assessmentTitle: assessment.title,
      userId: target.id,
      learnerId: target.learnerId,
      learnerName: target.displayName,
      learnerEmail: target.email,
      organisationId: target.organisationId,
      assignedByUserId: actor.id,
      assignedByName: actor.displayName,
      assignedAt: now,
      startDate: input.startDate || undefined,
      dueDate: input.dueDate || assessment.dueDate || undefined,
      priority: input.priority || 'Normal',
      instructions: input.instructions?.trim() || assessment.instructions,
      maxAttempts: Math.max(1, Number(input.maxAttempts) || assessment.maxAttempts || 2),
      attemptsUsed: 0,
      passingScore: assessment.passingScore,
      status,
      deadlineHistory: [],
      updatedAt: now,
    };
    assignments.unshift(assignment);
    created.push(assignment);

    if (input.notifyImmediately !== false) {
      createPlatformNotification({
        recipientUserId: target.id,
        recipientName: target.displayName,
        type: 'assessment_assigned',
        title: `New Assessment Assigned: ${assessment.title}`,
        message: `${actor.displayName} assigned "${assessment.title}" to you${assignment.dueDate ? ` (due ${assignment.dueDate.slice(0, 10)})` : ''}. Your existing learning roadmap progress is preserved.`,
        link: '/assessment',
        channel: 'in_app',
        sentByUserId: actor.id,
        sentByName: actor.displayName,
      });
    }

    logActivity({
      userId: actor.id,
      actorName: actor.displayName,
      role: actor.role,
      eventType: 'assessment_assigned',
      targetUserId: target.id,
      action: 'Assessment Assigned',
      details: `Assigned "${assessment.title}" to ${target.displayName} (${assignment.priority} priority).`,
    });
  }

  saveAssessmentAssignments(assignments);

  recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.displayName,
    actorRole: actor.role,
    action: 'Assigned Assessment',
    resourceType: 'assignment',
    resourceId: created.map((c) => c.id).join(','),
    targetUserId: targets.length === 1 ? targets[0].id : undefined,
    updatedValue: {
      assessmentId: assessment.id,
      assessmentTitle: assessment.title,
      targetMode: input.targetMode,
      assignedCount: created.length,
      dueDate: input.dueDate,
      priority: input.priority || 'Normal',
    },
  });

  return { assignments: created };
}

export function listAdminAssignments(actor: { role: UserRole; organisationId?: string }, assessmentId?: string) {
  const scope = getActorScopeOrgId(actor);
  return getAssessmentAssignments().filter(
    (a) =>
      (!scope || a.organisationId === scope) &&
      (!assessmentId || a.assessmentId === assessmentId),
  );
}

export function manageAssignmentLifecycle(
  actor: { id: string; displayName: string; role: UserRole; organisationId?: string },
  assignmentId: string,
  action: 'extend_deadline' | 'reopen_attempt' | 'cancel' | 'send_reminder',
  payload: { newDueDate?: string; reason?: string; extraAttempts?: number },
) {
  const assignments = getAssessmentAssignments();
  const idx = assignments.findIndex((a) => a.id === assignmentId);
  if (idx === -1) return { error: 'Assignment not found.', status: 404 as const };
  const existing = assignments[idx];
  if (!isAllowedInOrg(actor, existing.organisationId)) {
    return { error: 'Access denied for assignment outside your organisation.', status: 403 as const };
  }

  const now = new Date().toISOString();
  const prev = { status: existing.status, dueDate: existing.dueDate, maxAttempts: existing.maxAttempts };

  if (action === 'extend_deadline') {
    if (!payload.newDueDate) return { error: 'A new due date is required.', status: 400 as const };
    const hist = [...(existing.deadlineHistory || [])];
    hist.push({
      previousDueDate: existing.dueDate,
      newDueDate: payload.newDueDate,
      reason: payload.reason?.trim() || 'Deadline extended by administrator',
      changedBy: actor.displayName,
      changedAt: now,
    });
    assignments[idx] = {
      ...existing,
      dueDate: payload.newDueDate,
      status: existing.status === 'Expired' ? 'Assigned' : existing.status,
      deadlineHistory: hist,
      updatedAt: now,
    };
  } else if (action === 'reopen_attempt') {
    const add = Math.max(1, Number(payload.extraAttempts) || 1);
    assignments[idx] = {
      ...existing,
      maxAttempts: existing.maxAttempts + add,
      status: 'Assigned',
      updatedAt: now,
    };
    createPlatformNotification({
      recipientUserId: existing.userId,
      recipientName: existing.learnerName,
      type: 'assessment_assigned',
      title: `Attempt Reopened: ${existing.assessmentTitle}`,
      message: `${actor.displayName} granted ${add} additional attempt(s) for "${existing.assessmentTitle}".`,
      link: '/assessment',
      sentByUserId: actor.id,
      sentByName: actor.displayName,
    });
  } else if (action === 'cancel') {
    assignments[idx] = {
      ...existing,
      status: 'Cancelled',
      cancelReason: payload.reason?.trim() || 'Cancelled by administrator',
      updatedAt: now,
    };
  } else if (action === 'send_reminder') {
    createPlatformNotification({
      recipientUserId: existing.userId,
      recipientName: existing.learnerName,
      type: 'assessment_reminder',
      title: `Reminder: Complete ${existing.assessmentTitle}`,
      message: payload.reason?.trim() || `Please complete your assigned assessment "${existing.assessmentTitle}".`,
      link: '/assessment',
      sentByUserId: actor.id,
      sentByName: actor.displayName,
    });
  }

  saveAssessmentAssignments(assignments);
  recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.displayName,
    actorRole: actor.role,
    action: `Assignment Action: ${action}`,
    resourceType: 'assignment',
    resourceId: existing.id,
    targetUserId: existing.userId,
    previousValue: prev,
    updatedValue: {
      status: assignments[idx].status,
      dueDate: assignments[idx].dueDate,
      maxAttempts: assignments[idx].maxAttempts,
    },
    reason: payload.reason?.trim(),
  });

  return { assignment: assignments[idx] };
}

// ---------- Learner Assigned Assessment Flow ----------

export function getAssignedAssessmentsForLearner(userId: string, learnerId: string) {
  const skillsMap = new Map(getSkills().map((s) => [s.id, s]));
  const assessments = getAdminAssessments();
  const submissions = getAssessmentSubmissions();
  const assignments = getAssessmentAssignments().filter(
    (a) => (a.userId === userId || a.learnerId === learnerId) && a.status !== 'Cancelled',
  );

  return assignments
    .map((assignment) => {
      const assessment = assessments.find((a) => a.id === assignment.assessmentId);
      if (!assessment) return null;
      const latestSubmission =
        submissions.find((s) => s.id === assignment.lastSubmissionId) ||
        submissions.find((s) => s.assignmentId === assignment.id) ||
        null;

      // Strip answer keys before returning to learner
      return {
        assignment,
        assessment: {
          id: assessment.id,
          title: assessment.title,
          description: assessment.description,
          skillIds: assessment.skillIds,
          skillNames: assessment.skillIds.map((id) => skillsMap.get(id)?.name || id),
          difficulty: assessment.difficulty,
          passingScore: assessment.passingScore,
          totalMarks: assessment.totalMarks,
          timeLimitMinutes: assessment.timeLimitMinutes,
          maxAttempts: assignment.maxAttempts,
          instructions: assignment.instructions || assessment.instructions,
          showFeedbackImmediately: assessment.showFeedbackImmediately,
          questions: assessment.questions.map((q) => ({
            id: q.id,
            format: q.format,
            prompt: q.prompt,
            skillId: q.skillId,
            skillName: skillsMap.get(q.skillId)?.name || q.skillId,
            difficulty: q.difficulty,
            marks: q.marks,
            options: q.options,
            rubricGuide: q.rubricGuide,
          })),
        },
        latestSubmission,
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
}

export function startAssignedAssessment(userId: string, learnerId: string, assignmentId: string) {
  const assignments = getAssessmentAssignments();
  const idx = assignments.findIndex((a) => a.id === assignmentId);
  if (idx === -1) return { error: 'Assigned assessment not found.', status: 404 as const };
  const asg = assignments[idx];
  if (asg.userId !== userId && asg.learnerId !== learnerId) {
    return { error: 'Access denied.', status: 403 as const };
  }
  if (asg.status === 'Cancelled' || asg.status === 'Expired') {
    return { error: `This assessment is ${asg.status.toLowerCase()}.`, status: 400 as const };
  }
  if (asg.attemptsUsed >= asg.maxAttempts) {
    return { error: 'Maximum attempts reached for this assessment.', status: 400 as const };
  }
  assignments[idx] = { ...asg, status: 'In Progress', updatedAt: new Date().toISOString() };
  saveAssessmentAssignments(assignments);
  return { assignment: assignments[idx] };
}

function applySubmissionToLearnerEvidence(
  submission: AssessmentSubmission,
  assessment: AdminAssessment,
  evaluatorName?: string,
  feedback?: string,
) {
  const learners = getLearners();
  const lIdx = learners.findIndex((l) => l.id === submission.learnerId);
  if (lIdx === -1) {
    return { skillImpact: [] as SubmissionSkillImpact[], readinessBefore: 0, readinessAfter: 0, roadmapAdapted: false, summary: '' };
  }

  const learner = learners[lIdx];
  const beforeGaps = analyzeSkillGaps(learner.id);
  const beforePath = generateLearningPath(learner.id);
  const readinessBefore = beforeGaps?.readinessScore ?? 0;
  const beforeStageIds = (beforePath?.stages || []).map((s) => s.skillId);

  const skillMap = new Map(getSkills().map((s) => [s.id, s]));
  const qMap = new Map(assessment.questions.map((q) => [q.id, q]));

  // Aggregate earned/possible marks per skill
  const perSkill = new Map<string, { earned: number; possible: number; items: number; maxDiff: number }>();
  for (const ans of submission.answers) {
    const q = qMap.get(ans.questionId);
    if (!q) continue;
    const prev = perSkill.get(q.skillId) || { earned: 0, possible: 0, items: 0, maxDiff: 1 };
    prev.earned += ans.awardedMarks;
    prev.possible += ans.maxMarks;
    prev.items += 1;
    prev.maxDiff = Math.max(prev.maxDiff, q.difficulty);
    perSkill.set(q.skillId, prev);
  }

  const now = new Date().toISOString();
  const updatedSkills: LearnerSkillRecord[] = [...learner.skills];
  const skillImpact: SubmissionSkillImpact[] = [];
  const skillScores: SkillScoreSnapshot[] = [];

  for (const [skillId, stats] of perSkill.entries()) {
    const ratio = stats.possible > 0 ? stats.earned / stats.possible : 0;
    const scorePercent = Math.round(ratio * 100);
    const rawLevel = Math.round(1 + ratio * stats.maxDiff);
    const evidenceCap = stats.items < 2 && stats.maxDiff <= 3 ? 3 : stats.items < 2 ? 4 : 5;
    const assessedLevel = Math.max(1, Math.min(evidenceCap, rawLevel));

    const existingIdx = updatedSkills.findIndex((s) => s.skillId === skillId);
    const prevRec = existingIdx >= 0 ? updatedSkills[existingIdx] : null;
    const previousLevel = prevRec?.effectiveLevel ?? 0;
    const selfLevel = prevRec && prevRec.selfAssessedLevel > 0 ? prevRec.selfAssessedLevel : assessedLevel;
    const newEffectiveLevel =
      prevRec && prevRec.selfAssessedLevel > 0
        ? Number((selfLevel * 0.35 + assessedLevel * 0.65).toFixed(1))
        : assessedLevel;

    const rubricNote = `${assessment.title}: ${scorePercent}% (${stats.earned}/${stats.possible} marks, ${stats.items} item(s)${evidenceCap < 5 ? `, capped at ${evidenceCap}/5 for small sample` : ''}).`;
    const record: LearnerSkillRecord = {
      skillId,
      selfAssessedLevel: selfLevel,
      assessedLevel,
      effectiveLevel: newEffectiveLevel,
      evidenceSource: evaluatorName ? 'project_verified' : 'quiz_assessed',
      evidenceNote: rubricNote,
      verifiedBy: evaluatorName,
      lastAssessedAt: now,
    };

    if (existingIdx >= 0) updatedSkills[existingIdx] = record;
    else updatedSkills.push(record);

    const skillName = skillMap.get(skillId)?.name || skillId;
    skillImpact.push({
      skillId,
      skillName,
      previousLevel,
      assessedLevel,
      newEffectiveLevel,
      scorePercent,
      rubricNote,
    });
    skillScores.push({
      skillId,
      skillName,
      correct: Math.round(stats.earned),
      total: Math.round(stats.possible),
      scorePercent,
      assessedLevel,
      effectiveLevel: newEffectiveLevel,
    });
  }

  // Record a new immutable AssessmentAttempt in learner history
  const activeCareer = getCareers().find((c) => c.id === learner.careerGoalId);
  const attempt: AssessmentAttempt = {
    id: `att_${crypto.randomUUID().slice(0, 8)}`,
    attemptedAt: now,
    careerGoalId: learner.careerGoalId,
    careerGoalTitle: learner.customTargetRole?.trim() || activeCareer?.title,
    totalQuestions: submission.answers.length,
    totalCorrect: submission.answers.filter((a) => a.isCorrect || a.awardedMarks >= a.maxMarks * 0.6).length,
    scorePercent: submission.scorePercent,
    readinessBefore,
    skillsEvaluated: skillImpact.map((i) => i.skillName),
    skillScores,
    source: 'assigned_assessment',
    assignmentId: submission.assignmentId,
    assessmentTitle: assessment.title,
    evaluatorName,
    feedback,
  };

  learners[lIdx] = {
    ...learner,
    skills: updatedSkills,
    assessmentHistory: [attempt, ...(learner.assessmentHistory || [])],
    updatedAt: now,
  };
  saveLearners(learners);

  const afterGaps = analyzeSkillGaps(learner.id);
  const afterPath = generateLearningPath(learner.id, { previousStageIds: beforeStageIds });
  const readinessAfter = afterGaps?.readinessScore ?? readinessBefore;

  // Backfill readinessAfter on the newly prepended attempt
  const latestLearners = getLearners();
  const li2 = latestLearners.findIndex((l) => l.id === learner.id);
  if (li2 >= 0 && latestLearners[li2].assessmentHistory?.[0]?.id === attempt.id) {
    latestLearners[li2].assessmentHistory![0].readinessAfter = readinessAfter;
    saveLearners(latestLearners);
  }

  const afterStageIds = (afterPath?.stages || []).map((s) => s.skillId);
  const roadmapAdapted =
    readinessAfter !== readinessBefore || beforeStageIds.join(',') !== afterStageIds.join(',');
  const summary = roadmapAdapted
    ? `Readiness updated ${readinessBefore}% → ${readinessAfter}%. ${afterPath?.recalculationDiff?.summary || 'Roadmap priorities recalculated based on new verified evidence.'}`
    : `Evidence recorded (${readinessAfter}% readiness). Existing roadmap order remains optimal.`;

  return { skillImpact, readinessBefore, readinessAfter, roadmapAdapted, summary };
}

export function submitAssignedAssessment(
  actor: { id: string; displayName: string; role: UserRole; learnerId: string },
  assignmentId: string,
  answersInput: Array<{
    questionId: string;
    selectedIndex?: number;
    selectedIndices?: number[];
    answerText?: string;
  }>,
) {
  const assignments = getAssessmentAssignments();
  const aIdx = assignments.findIndex((a) => a.id === assignmentId);
  if (aIdx === -1) return { error: 'Assignment not found.', status: 404 as const };
  const assignment = assignments[aIdx];

  if (assignment.userId !== actor.id && assignment.learnerId !== actor.learnerId) {
    return { error: 'Access denied for this assessment.', status: 403 as const };
  }
  if (assignment.status === 'Cancelled' || assignment.status === 'Expired') {
    return { error: `Cannot submit: assignment is ${assignment.status.toLowerCase()}.`, status: 400 as const };
  }
  if (assignment.attemptsUsed >= assignment.maxAttempts) {
    return { error: 'Maximum attempts reached.', status: 400 as const };
  }

  const assessment = getAdminAssessments().find((a) => a.id === assignment.assessmentId);
  if (!assessment) return { error: 'Assessment definition not found.', status: 404 as const };

  const ansMap = new Map(answersInput.map((a) => [a.questionId, a]));
  let autoScoreMarks = 0;
  let totalMarksPossible = 0;
  let requiresManualReview = false;

  const evaluatedAnswers: SubmissionAnswerItem[] = assessment.questions.map((q) => {
    totalMarksPossible += q.marks;
    const raw = ansMap.get(q.id);
    const isManualFormat = q.format === 'scenario' || q.format === 'practical' || q.format === 'project';

    if (isManualFormat) {
      requiresManualReview = true;
      return {
        questionId: q.id,
        answerText: raw?.answerText?.trim() || '',
        autoGraded: false,
        awardedMarks: 0,
        maxMarks: q.marks,
      };
    }

    if (q.format === 'short_answer') {
      const text = (raw?.answerText || '').trim();
      const keywords = q.acceptedKeywords || [];
      if (keywords.length === 0) {
        requiresManualReview = true;
        return {
          questionId: q.id,
          answerText: text,
          autoGraded: false,
          awardedMarks: 0,
          maxMarks: q.marks,
        };
      }
      const lower = text.toLowerCase();
      const hits = keywords.filter((kw) => lower.includes(kw.toLowerCase())).length;
      const needed = keywords.length <= 2 ? 1 : Math.ceil(keywords.length * 0.5);
      const isCorrect = text.length >= 10 && hits >= needed;
      const awarded = isCorrect ? q.marks : 0;
      autoScoreMarks += awarded;
      return {
        questionId: q.id,
        answerText: text,
        autoGraded: true,
        awardedMarks: awarded,
        maxMarks: q.marks,
        isCorrect,
      };
    }

    if (q.format === 'multi_select') {
      const expected = [...new Set(q.correctIndices || [q.correctIndex ?? 0])].sort();
      const got = [...new Set(raw?.selectedIndices || [])].sort();
      const isCorrect =
        expected.length === got.length && expected.every((val, idx) => val === got[idx]);
      const awarded = isCorrect ? q.marks : 0;
      autoScoreMarks += awarded;
      return {
        questionId: q.id,
        selectedIndices: got,
        autoGraded: true,
        awardedMarks: awarded,
        maxMarks: q.marks,
        isCorrect,
      };
    }

    // mcq or true_false
    const selected = typeof raw?.selectedIndex === 'number' ? raw.selectedIndex : -1;
    const isCorrect = selected === (q.correctIndex ?? 0);
    const awarded = isCorrect ? q.marks : 0;
    autoScoreMarks += awarded;
    return {
      questionId: q.id,
      selectedIndex: selected,
      autoGraded: true,
      awardedMarks: awarded,
      maxMarks: q.marks,
      isCorrect,
    };
  });

  const scorePercent =
    totalMarksPossible > 0 ? Math.round((autoScoreMarks / totalMarksPossible) * 100) : 0;
  const now = new Date().toISOString();
  const attemptNumber = assignment.attemptsUsed + 1;
  const passed = !requiresManualReview ? scorePercent >= assignment.passingScore : undefined;

  const submission: AssessmentSubmission = {
    id: `sub_${crypto.randomUUID().slice(0, 8)}`,
    assignmentId: assignment.id,
    assessmentId: assessment.id,
    assessmentTitle: assessment.title,
    userId: assignment.userId,
    learnerId: assignment.learnerId,
    learnerName: assignment.learnerName,
    organisationId: assignment.organisationId,
    attemptNumber,
    submittedAt: now,
    answers: evaluatedAnswers,
    autoScoreMarks,
    manualScoreMarks: 0,
    totalMarksEarned: autoScoreMarks,
    totalMarksPossible,
    scorePercent,
    requiresManualReview,
    status: requiresManualReview ? 'Under Review' : passed ? 'Passed' : 'Failed',
    passed,
  };

  if (!requiresManualReview) {
    const impact = applySubmissionToLearnerEvidence(submission, assessment);
    submission.skillImpact = impact.skillImpact;
    submission.readinessBefore = impact.readinessBefore;
    submission.readinessAfter = impact.readinessAfter;
    submission.roadmapAdapted = impact.roadmapAdapted;
    submission.roadmapAdaptationSummary = impact.summary;
    submission.evaluatedAt = now;
  }

  const submissions = getAssessmentSubmissions();
  submissions.unshift(submission);
  saveAssessmentSubmissions(submissions);

  assignments[aIdx] = {
    ...assignment,
    attemptsUsed: attemptNumber,
    lastSubmissionId: submission.id,
    latestScorePercent: scorePercent,
    status: requiresManualReview ? 'Under Review' : passed ? 'Passed' : 'Failed',
    updatedAt: now,
  };
  saveAssessmentAssignments(assignments);

  logActivity({
    userId: actor.id,
    actorName: actor.displayName,
    role: actor.role,
    eventType: 'assessment_submitted',
    targetUserId: actor.id,
    action: 'Submitted Assigned Assessment',
    details: requiresManualReview
      ? `Submitted "${assessment.title}" (Attempt #${attemptNumber}) — queued for evaluator review.`
      : `Submitted "${assessment.title}" — ${scorePercent}% (${passed ? 'Passed' : 'Failed'}).`,
  });

  // Notify admin who assigned it
  createPlatformNotification({
    recipientUserId: assignment.assignedByUserId,
    recipientName: assignment.assignedByName,
    type: 'assessment_evaluated',
    title: `Submission Received: ${assessment.title}`,
    message: requiresManualReview
      ? `${assignment.learnerName} submitted "${assessment.title}" and awaits manual evaluation.`
      : `${assignment.learnerName} completed "${assessment.title}" with ${scorePercent}%.`,
    link: '/admin/results',
    sentByUserId: actor.id,
    sentByName: actor.displayName,
  });

  return { submission, assignment: assignments[aIdx] };
}

export function listAdminSubmissions(
  actor: { role: UserRole; organisationId?: string },
  filters?: { status?: string; assessmentId?: string },
) {
  const scope = getActorScopeOrgId(actor);
  return getAssessmentSubmissions().filter(
    (s) =>
      (!scope || s.organisationId === scope) &&
      (!filters?.status || filters.status === 'all' || s.status === filters.status) &&
      (!filters?.assessmentId || s.assessmentId === filters.assessmentId),
  );
}

export function evaluateSubmission(
  actor: { id: string; displayName: string; role: UserRole; organisationId?: string },
  submissionId: string,
  payload: {
    questionScores: Array<{ questionId: string; awardedMarks: number; reviewerComment?: string }>;
    feedback?: string;
  },
) {
  const submissions = getAssessmentSubmissions();
  const sIdx = submissions.findIndex((s) => s.id === submissionId);
  if (sIdx === -1) return { error: 'Submission not found.', status: 404 as const };
  const submission = submissions[sIdx];
  if (!isAllowedInOrg(actor, submission.organisationId)) {
    return { error: 'Access denied for submission outside your organisation.', status: 403 as const };
  }

  const assessment = getAdminAssessments().find((a) => a.id === submission.assessmentId);
  if (!assessment) return { error: 'Assessment definition not found.', status: 404 as const };

  const overrideMap = new Map(payload.questionScores.map((q) => [q.questionId, q]));
  let autoScoreMarks = 0;
  let manualScoreMarks = 0;

  const updatedAnswers = submission.answers.map((ans) => {
    const ov = overrideMap.get(ans.questionId);
    const awarded =
      ov !== undefined
        ? Math.max(0, Math.min(ans.maxMarks, Number(ov.awardedMarks) || 0))
        : ans.awardedMarks;
    if (ans.autoGraded) autoScoreMarks += awarded;
    else manualScoreMarks += awarded;
    return {
      ...ans,
      awardedMarks: awarded,
      isCorrect: awarded >= ans.maxMarks * 0.6,
      reviewerComment: ov?.reviewerComment !== undefined ? ov.reviewerComment.trim() : ans.reviewerComment,
    };
  });

  const totalMarksEarned = Number((autoScoreMarks + manualScoreMarks).toFixed(1));
  const scorePercent =
    submission.totalMarksPossible > 0
      ? Math.round((totalMarksEarned / submission.totalMarksPossible) * 100)
      : 0;
  const passed = scorePercent >= assessment.passingScore;
  const now = new Date().toISOString();

  const updatedSub: AssessmentSubmission = {
    ...submission,
    answers: updatedAnswers,
    autoScoreMarks,
    manualScoreMarks,
    totalMarksEarned,
    scorePercent,
    requiresManualReview: false,
    status: passed ? 'Passed' : 'Failed',
    passed,
    evaluatorUserId: actor.id,
    evaluatorName: actor.displayName,
    evaluatedAt: now,
    feedback: payload.feedback?.trim() || '',
  };

  const impact = applySubmissionToLearnerEvidence(
    updatedSub,
    assessment,
    actor.displayName,
    updatedSub.feedback,
  );
  updatedSub.skillImpact = impact.skillImpact;
  updatedSub.readinessBefore = impact.readinessBefore;
  updatedSub.readinessAfter = impact.readinessAfter;
  updatedSub.roadmapAdapted = impact.roadmapAdapted;
  updatedSub.roadmapAdaptationSummary = impact.summary;

  submissions[sIdx] = updatedSub;
  saveAssessmentSubmissions(submissions);

  const assignments = getAssessmentAssignments();
  const aIdx = assignments.findIndex((a) => a.id === submission.assignmentId);
  if (aIdx >= 0) {
    assignments[aIdx] = {
      ...assignments[aIdx],
      status: passed ? 'Passed' : 'Failed',
      latestScorePercent: scorePercent,
      updatedAt: now,
    };
    saveAssessmentAssignments(assignments);
  }

  createPlatformNotification({
    recipientUserId: submission.userId,
    recipientName: submission.learnerName,
    type: 'assessment_evaluated',
    title: `Assessment Evaluated: ${submission.assessmentTitle}`,
    message: `${actor.displayName} evaluated your submission: ${scorePercent}% (${passed ? 'Passed' : 'Needs Review'}).${updatedSub.feedback ? ` Feedback: ${updatedSub.feedback}` : ''}`,
    link: '/assessment',
    sentByUserId: actor.id,
    sentByName: actor.displayName,
  });

  recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.displayName,
    actorRole: actor.role,
    action: 'Evaluated Assessment Submission',
    resourceType: 'submission',
    resourceId: updatedSub.id,
    targetUserId: submission.userId,
    previousValue: { status: submission.status, scorePercent: submission.scorePercent },
    updatedValue: {
      status: updatedSub.status,
      scorePercent: updatedSub.scorePercent,
      readinessBefore: impact.readinessBefore,
      readinessAfter: impact.readinessAfter,
      roadmapAdapted: impact.roadmapAdapted,
    },
    reason: updatedSub.feedback,
  });

  logActivity({
    userId: actor.id,
    actorName: actor.displayName,
    role: actor.role,
    eventType: 'assessment_evaluated',
    targetUserId: submission.userId,
    action: 'Assessment Evaluated',
    details: `Evaluated ${submission.learnerName}'s "${submission.assessmentTitle}" — ${scorePercent}% (${passed ? 'Passed' : 'Failed'}).`,
  });

  return { submission: updatedSub };
}

// ---------- Interventions ----------

export function listInterventions(actor: { role: UserRole; organisationId?: string }) {
  const scope = getActorScopeOrgId(actor);
  return getInterventions().filter((i) => !scope || i.organisationId === scope);
}

export function createIntervention(
  actor: { id: string; displayName: string; role: UserRole; organisationId?: string },
  input: {
    userId: string;
    reason: string;
    targetNote?: string;
    recommendedCourseIds?: string[];
    prerequisiteSkillIds?: string[];
    reassessmentId?: string;
    followUpDate?: string;
  },
) {
  const target = getUsers().find((u) => u.id === input.userId);
  if (!target) return { error: 'Learner not found.', status: 404 as const };
  if (!isAllowedInOrg(actor, target.organisationId)) {
    return { error: 'Access denied for user outside your organisation.', status: 403 as const };
  }
  if (!input.reason?.trim()) {
    return { error: 'Provide a reason for this learning intervention.', status: 400 as const };
  }

  const now = new Date().toISOString();
  const intervention: LearningIntervention = {
    id: `int_${crypto.randomUUID().slice(0, 8)}`,
    userId: target.id,
    learnerId: target.learnerId,
    learnerName: target.displayName,
    organisationId: target.organisationId,
    reason: input.reason.trim(),
    targetNote: input.targetNote?.trim() || '',
    recommendedCourseIds: Array.isArray(input.recommendedCourseIds) ? input.recommendedCourseIds : [],
    prerequisiteSkillIds: Array.isArray(input.prerequisiteSkillIds) ? input.prerequisiteSkillIds : [],
    reassessmentId: input.reassessmentId || undefined,
    followUpDate: input.followUpDate || undefined,
    status: 'Active',
    createdByUserId: actor.id,
    createdByName: actor.displayName,
    createdAt: now,
    updatedAt: now,
  };

  const list = getInterventions();
  list.unshift(intervention);
  saveInterventions(list);

  createPlatformNotification({
    recipientUserId: target.id,
    recipientName: target.displayName,
    type: 'intervention_created',
    title: 'Support Plan Added to Your Learning Path',
    message: `${actor.displayName} created a guided support plan: ${intervention.reason}`,
    link: '/learning-path',
    sentByUserId: actor.id,
    sentByName: actor.displayName,
  });

  recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.displayName,
    actorRole: actor.role,
    action: 'Created Learning Intervention',
    resourceType: 'intervention',
    resourceId: intervention.id,
    targetUserId: target.id,
    updatedValue: { reason: intervention.reason, followUpDate: intervention.followUpDate },
  });

  return { intervention };
}

export function updateInterventionStatus(
  actor: { id: string; displayName: string; role: UserRole; organisationId?: string },
  interventionId: string,
  status: LearningIntervention['status'],
) {
  const list = getInterventions();
  const idx = list.findIndex((i) => i.id === interventionId);
  if (idx === -1) return { error: 'Intervention not found.', status: 404 as const };
  if (!isAllowedInOrg(actor, list[idx].organisationId)) {
    return { error: 'Access denied.', status: 403 as const };
  }
  const prev = list[idx].status;
  list[idx] = { ...list[idx], status, updatedAt: new Date().toISOString() };
  saveInterventions(list);

  recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.displayName,
    actorRole: actor.role,
    action: 'Updated Learning Intervention Status',
    resourceType: 'intervention',
    resourceId: interventionId,
    targetUserId: list[idx].userId,
    previousValue: { status: prev },
    updatedValue: { status },
  });

  return { intervention: list[idx] };
}

// ---------- Organisations ----------

export function listOrganisations() {
  const users = getUsers();
  return getOrganisations().map((org) => ({
    ...org,
    memberCount: users.filter((u) => u.organisationId === org.id).length,
  }));
}

export function upsertOrganisation(
  actor: { id: string; displayName: string; role: UserRole },
  input: { id?: string; name: string; domain: string; description?: string; adminUserId?: string },
) {
  const name = (input.name || '').trim();
  const domain = (input.domain || '').trim().toLowerCase();
  if (name.length < 2) return { error: 'Organisation name is required.', status: 400 as const };
  if (!domain) return { error: 'Domain is required (e.g., college.ac.in).', status: 400 as const };

  const list = getOrganisations();
  const now = new Date().toISOString();
  const idx = input.id ? list.findIndex((o) => o.id === input.id) : -1;
  const org: Organisation = {
    id: idx >= 0 ? list[idx].id : `org_${crypto.randomUUID().slice(0, 8)}`,
    name,
    domain,
    description: input.description?.trim() || '',
    adminUserId: input.adminUserId || undefined,
    createdAt: idx >= 0 ? list[idx].createdAt : now,
    updatedAt: now,
  };

  if (idx >= 0) list[idx] = org;
  else list.unshift(org);
  saveOrganisations(list);

  recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.displayName,
    actorRole: actor.role,
    action: idx >= 0 ? 'Updated Organisation' : 'Created Organisation',
    resourceType: 'organisation',
    resourceId: org.id,
    updatedValue: { name: org.name, domain: org.domain },
  });

  return { organisation: org };
}

// ---------- Reports (CSV & Print Data) ----------

export function generateReportData(
  actor: { role: UserRole; organisationId?: string },
  type: 'users' | 'assessments' | 'skills' | 'interventions' | 'activity',
) {
  if (type === 'users') {
    const rows = getScopedUsers(actor).map(computeUserMetrics);
    return {
      title: 'Users & Learning Readiness Report',
      headers: [
        'Name',
        'Email',
        'Role',
        'Status',
        'Department',
        'Career Goal',
        'Readiness %',
        'Enrolled Courses',
        'Completed Courses',
        'Assessments Completed',
        'Avg Score %',
        'Needs Support',
        'Last Active',
      ],
      rows: rows.map((r) => [
        r.displayName,
        r.email,
        r.role,
        r.status,
        r.department,
        r.careerGoalTitle,
        r.readinessScore,
        r.enrolledCoursesCount,
        r.completedCoursesCount,
        r.completedAssessmentsCount,
        r.averageScorePercent ?? 'N/A',
        r.needsSupport ? 'Yes' : 'No',
        r.lastActiveAt || r.lastLoginAt || 'Never',
      ]),
    };
  }
  if (type === 'assessments') {
    const scope = getActorScopeOrgId(actor);
    const items = getAssessmentAssignments().filter((a) => !scope || a.organisationId === scope);
    return {
      title: 'Assessment Assignments & Results Report',
      headers: ['Assessment', 'Learner', 'Email', 'Status', 'Priority', 'Attempts', 'Score %', 'Due Date', 'Assigned By'],
      rows: items.map((a) => [
        a.assessmentTitle,
        a.learnerName,
        a.learnerEmail,
        a.status,
        a.priority,
        `${a.attemptsUsed}/${a.maxAttempts}`,
        a.latestScorePercent ?? 'Pending',
        a.dueDate ? a.dueDate.slice(0, 10) : '—',
        a.assignedByName,
      ]),
    };
  }
  if (type === 'skills') {
    const users = getScopedUsers(actor);
    const learnerIds = new Set(users.map((u) => u.learnerId));
    const learners = getLearners().filter((l) => learnerIds.has(l.id));
    const gapCounts = new Map<string, { name: string; category: string; learners: number; sumLevel: number; sumGap: number }>();
    for (const l of learners) {
      const report = analyzeSkillGaps(l.id);
      if (!report) continue;
      for (const item of report.items) {
        const prev = gapCounts.get(item.skillId) || {
          name: item.skillName,
          category: item.category,
          learners: 0,
          sumLevel: 0,
          sumGap: 0,
        };
        prev.learners += 1;
        prev.sumLevel += item.currentLevel;
        prev.sumGap += item.proficiencyGap;
        gapCounts.set(item.skillId, prev);
      }
    }
    return {
      title: 'Skill Gap & Competency Coverage Report',
      headers: ['Skill', 'Category', 'Learners Mapped', 'Avg Current Level', 'Avg Proficiency Gap'],
      rows: Array.from(gapCounts.values()).map((g) => [
        g.name,
        g.category,
        g.learners,
        (g.sumLevel / Math.max(1, g.learners)).toFixed(2),
        (g.sumGap / Math.max(1, g.learners)).toFixed(2),
      ]),
    };
  }
  if (type === 'interventions') {
    const items = listInterventions(actor);
    return {
      title: 'Learning Interventions Report',
      headers: ['Learner', 'Reason', 'Status', 'Follow-Up Date', 'Created By', 'Created At'],
      rows: items.map((i) => [
        i.learnerName,
        i.reason,
        i.status,
        i.followUpDate || '—',
        i.createdByName,
        i.createdAt.slice(0, 10),
      ]),
    };
  }
  const users = getScopedUsers(actor);
  const userIds = new Set(users.map((u) => u.id));
  const logs = getActivityLogs().filter((a) => userIds.has(a.userId));
  return {
    title: 'Platform Activity Log Report',
    headers: ['Timestamp', 'Actor', 'Role', 'Action', 'Details'],
    rows: logs.map((l) => [l.timestamp, l.actorName, l.role, l.action, l.details]),
  };
}

export function getSkillAnalytics(actor: { role: UserRole; organisationId?: string }) {
  const users = getScopedUsers(actor);
  const learnerIds = new Set(users.map((u) => u.learnerId));
  const learners = getLearners().filter((l) => learnerIds.has(l.id));
  const skills = getSkills();
  const careers = getCareers();

  const skillStats = new Map<
    string,
    { skillId: string; name: string; domain: string; category: string; learnersCount: number; acquiredCount: number; gapCount: number; levelSum: number }
  >();

  for (const s of skills) {
    skillStats.set(s.id, {
      skillId: s.id,
      name: s.name,
      domain: s.domain,
      category: s.category,
      learnersCount: 0,
      acquiredCount: 0,
      gapCount: 0,
      levelSum: 0,
    });
  }

  const careerReadiness: Array<{ careerId: string; title: string; learners: number; avgReadiness: number }> = [];
  const careerBuckets = new Map<string, { title: string; sum: number; count: number }>();

  for (const l of learners) {
    const gap = analyzeSkillGaps(l.id);
    if (!gap) continue;
    const cb = careerBuckets.get(gap.careerGoalId) || { title: gap.careerGoalTitle, sum: 0, count: 0 };
    cb.sum += gap.readinessScore;
    cb.count += 1;
    careerBuckets.set(gap.careerGoalId, cb);

    for (const item of gap.items) {
      const st = skillStats.get(item.skillId);
      if (!st) continue;
      st.learnersCount += 1;
      st.levelSum += item.currentLevel;
      if (item.status === 'Acquired') st.acquiredCount += 1;
      else st.gapCount += 1;
    }
  }

  for (const [id, b] of careerBuckets.entries()) {
    careerReadiness.push({
      careerId: id,
      title: b.title,
      learners: b.count,
      avgReadiness: Math.round(b.sum / Math.max(1, b.count)),
    });
  }

  const courses = getCourses();
  return {
    skills: Array.from(skillStats.values())
      .filter((s) => s.learnersCount > 0)
      .sort((a, b) => b.gapCount - a.gapCount)
      .map((s) => ({
        ...s,
        avgLevel: Number((s.levelSum / Math.max(1, s.learnersCount)).toFixed(1)),
      })),
    careerReadiness: careerReadiness.sort((a, b) => b.learners - a.learners),
    catalogTotals: {
      skills: skills.length,
      careers: careers.length,
      courses: courses.length,
    },
  };
}
