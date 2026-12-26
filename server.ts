import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { createServer as createViteServer } from 'vite';
import {
  analyzeDependencyGraph,
  createOrUpdateSkill,
  createProposedRelationship,
  extractSkillsFromText,
  getSkillDetail,
  listSkills,
  updateRelationshipStatus,
} from './server/services/member1.ts';
import {
  addStudyLog,
  analyzeSkillGaps,
  compareCareers,
  createLearner,
  getLearnerById,
  getQuestionsForCareerOrSkill,
  listCareers,
  listLearners,
  PROFICIENCY_SCALE,
  submitAssessment,
  toggleCourseBookmark,
  updateLearner,
  updateWeeklyLearningGoal,
  upsertCareerTemplate,
} from './server/services/member2.ts';
import {
  generateLearningPath,
  recommendCourses,
  updateLearningProgress,
} from './server/services/member3.ts';
import {
  changePassword,
  getAuthUserRecord,
  getUserById,
  loginDemoUser,
  loginUser,
  registerUser,
  removeUserPresence,
  requestPasswordReset,
  resetPasswordWithToken,
  revokeToken,
  updateUserLastActive,
  updateUserRole,
  verifyToken,
} from './server/services/auth.ts';
import {
  getActivitiesForUser,
  logActivity,
  markActivityRead,
  markAllActivitiesRead,
} from './server/services/activity.ts';
import { addVerifiedCourse, listDatasets } from './server/services/datasets.ts';
import { askProjectAssistant } from './server/services/assistant.ts';
import { getProjectOverview, runLiveTestSuite } from './server/services/projectInfo.ts';
import {
  assignAssessmentToTargets,
  buildCsv,
  createIntervention,
  createOrUpdateAdminAssessment,
  createPlatformNotification,
  evaluateSubmission,
  generateReportData,
  getAdminOverview,
  getAdminUser360,
  getAssignedAssessmentsForLearner,
  getSkillAnalytics,
  hasPermission,
  isAdminRole,
  listAdminAssessments,
  listAdminAssignments,
  listAdminSubmissions,
  listAdminUsers,
  listInterventions,
  listOrganisations,
  manageAssignmentLifecycle,
  recordAuditLog,
  ROLE_PERMISSIONS,
  setAccountStatus,
  startAssignedAssessment,
  submitAssignedAssessment,
  updateAdminUserProfile,
  updateInterventionStatus,
  upsertOrganisation,
} from './server/services/admin.ts';
import type { AdminPermission } from './server/services/admin.ts';
import {
  getActivityLogs,
  getAssignmentUploads,
  getAuditLogs,
  getAuthSessions,
  getContentReports,
  getInterventions,
  getPlatformNotifications,
  getUsers,
  saveContentReports,
  savePlatformNotifications,
  saveUsers,
} from './server/store.ts';
import {
  ADMIN_SESSION_COOKIE,
  authenticateAdminPassword,
  changeAdminPasswordForcedOrNormal,
  clearAuthCookies,
  confirmMfaEnrollment,
  countActiveSuperAdmins,
  createAdminAccount,
  createSession,
  getAdminBootstrapStatus,
  getClientMeta,
  getSecurityCentreData,
  LEARNER_SESSION_COOKIE,
  maybeAutoBootstrapSuperAdmin,
  parseCookies,
  recordSecurityEvent,
  revokeAllSessionsForUser,
  revokeSessionById,
  setAuthCookies,
  setupInitialSuperAdmin,
  startMfaEnrollment,
  updateSecurityPolicy,
  validateSessionToken,
  verifyAdminMfaChallenge,
  verifyStepUpVerification,
} from './server/services/security.ts';
import {
  createContentReport,
  createPersonalCalendarEvent,
  deleteAssignmentUpload,
  deleteLearnerNote,
  deletePersonalCalendarEvent,
  deleteUserAccount,
  exportLearnerPersonalData,
  getLearnerCertificates,
  getLearnerHomeStats,
  getMergedCalendarEvents,
  getOrGenerateStudyPlan,
  getUploadFilePath,
  issueCertificateIfEligible,
  listLearnerNotes,
  saveAssignmentUpload,
  toggleLessonBookmark,
  toggleSkillBookmark,
  toggleStudyPlanSlot,
  trackLessonAccess,
  trackResourceView,
  updateNotificationPreferences,
  updatePersonalCalendarEvent,
  upsertLearnerNote,
  verifyCertificateByCode,
} from './server/services/learnerHub.ts';
import {
  askAiLearningTutor,
  clearTutorHistory,
  listTutorHistory,
} from './server/services/tutor.ts';
import {
  completeLmsLesson,
  enrollInCourse,
  getLmsWorkspace,
  getOrCreateLearnerProgress,
  grantIdempotentXp,
  markSessionAttended,
  saveSingleLearnerProgress,
  submitDailyChallenge,
  submitLmsAssignment,
  updateWeeklyGoal,
} from './server/services/lms.ts';
import {
  getPlacementWorkspace,
  submitAptitudeTest,
  submitMockInterview,
  submitTechnicalRound,
} from './server/services/placement.ts';
import type { RelationshipStatus, StageProgressStatus, UserRole } from './server/types.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

interface AuthenticatedRequest extends express.Request {
  auth?: {
    sub: string;
    role: UserRole;
    learnerId: string;
    isDemo: boolean;
    token: string;
    displayName: string;
    organisationId?: string;
    sessionId?: string;
    authSource?: 'bearer' | 'cookie';
  };
}

function extractBearerToken(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim();
}

function requireAuth(req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) {
  // 1) Support Authorization: Bearer token (backward-compatible for students & automated tests)
  const bearerToken = extractBearerToken(req);
  if (bearerToken) {
    const verified = verifyToken(bearerToken);
    if (!verified) {
      return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    }
    const record = getAuthUserRecord(verified.sub);
    if (!record) {
      return res.status(401).json({ error: 'Account no longer exists.' });
    }
    if (record.status === 'suspended') {
      return res.status(403).json({
        error: record.suspendedReason
          ? `Account suspended: ${record.suspendedReason}`
          : 'Account has been suspended by an administrator.',
      });
    }
    updateUserLastActive(record.id);
    req.auth = {
      sub: record.id,
      role: record.role || 'student',
      learnerId: record.learnerId,
      isDemo: record.isDemo,
      token: bearerToken,
      displayName: record.displayName,
      organisationId: record.organisationId,
      authSource: 'bearer',
    };
    return next();
  }

  // 2) Support secure HttpOnly cookie sessions (mandatory for privileged admin logins)
  const cookies = parseCookies(req.headers.cookie);
  const rawCookieToken = cookies[ADMIN_SESSION_COOKIE] || cookies[LEARNER_SESSION_COOKIE];
  if (!rawCookieToken) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const validated = validateSessionToken(rawCookieToken);
  if (!validated) {
    return res.status(401).json({ error: 'Session expired or revoked. Please sign in again.' });
  }
  // CSRF check on mutating cookie-authenticated requests
  const method = req.method.toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrfHeader = String(req.headers['x-csrf-token'] || '');
    if (!csrfHeader || csrfHeader !== validated.session.csrfToken) {
      return res.status(403).json({ error: 'CSRF validation failed. Please refresh and try again.' });
    }
  }
  updateUserLastActive(validated.user.id);
  req.auth = {
    sub: validated.user.id,
    role: validated.user.role || 'student',
    learnerId: validated.user.learnerId,
    isDemo: validated.user.isDemo,
    token: rawCookieToken,
    displayName: validated.user.displayName,
    organisationId: validated.user.organisationId,
    sessionId: validated.session.id,
    authSource: 'cookie',
  };
  next();
}

function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
    if (!req.auth) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const roleMatch =
      roles.includes(req.auth.role) ||
      (roles.includes('admin') && (req.auth.role === 'super_admin' || req.auth.role === 'platform_admin')) ||
      (roles.includes('professor') && req.auth.role === 'instructor');
    if (!roleMatch) {
      return res.status(403).json({
        error: `Access denied. Requires role: ${roles.join(' or ')}.`,
      });
    }
    next();
  };
}

function requirePermission(permission: AdminPermission) {
  return (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
    if (!req.auth) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!hasPermission(req.auth.role, permission)) {
      return res.status(403).json({
        error: `Access denied. Missing required permission: ${permission}.`,
      });
    }
    next();
  };
}

function canAccessLearner(req: AuthenticatedRequest, targetLearnerId: string): boolean {
  if (!req.auth) return false;
  return (
    req.auth.learnerId === targetLearnerId ||
    isAdminRole(req.auth.role) ||
    req.auth.isDemo
  );
}

export function createApp() {
  maybeAutoBootstrapSuperAdmin();
  const app = express();
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (
          origin.startsWith('http://localhost') ||
          origin.startsWith('http://127.0.0.1') ||
          origin.endsWith('.run.app') ||
          origin.endsWith('.aistudio.google.com')
        ) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      modules: {
        member1: 'Skill Knowledge Base, NLP Extraction & DAG Analysis',
        member2: 'Learner Profiling, RBAC Auth, Diagnostic Assessment & Skill Gap Analysis',
        member3: 'Dependency-Aware Learning Path & TF-IDF Recommendations',
      },
    });
  });

  // Authentication Routes
  app.post('/api/auth/register', (req, res) => {
    const {
      email,
      password,
      displayName,
      educationLevel,
      department,
      institution,
      interests,
      careerGoalId,
      customTargetRole,
      role,
    } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || typeof displayName !== 'string') {
      return res.status(400).json({ error: 'Full name, email address, and password are required.' });
    }
    const safeRole: UserRole = role === 'professor' ? 'professor' : 'student';
    const result = registerUser({
      email,
      password,
      displayName,
      educationLevel: typeof educationLevel === 'string' ? educationLevel : undefined,
      department: typeof department === 'string' ? department : undefined,
      institution: typeof institution === 'string' ? institution : undefined,
      interests: Array.isArray(interests) ? interests.filter((i): i is string => typeof i === 'string') : undefined,
      careerGoalId: typeof careerGoalId === 'string' ? careerGoalId : undefined,
      customTargetRole: typeof customTargetRole === 'string' ? customTargetRole : undefined,
      role: safeRole,
    });
    if (result.error || !result.user) {
      return res.status(400).json({ error: result.error || 'Registration failed.' });
    }
    logActivity({
      userId: result.user.id,
      actorName: result.user.displayName,
      role: result.user.role,
      action: 'Account Registered',
      details: `Registered new ${result.user.role} account (${result.user.email}).`,
    });
    res.status(201).json(result);
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const result = loginUser({ email, password });
    if (result.error || !result.user) {
      return res.status(401).json({ error: result.error || 'Invalid credentials.' });
    }
    logActivity({
      userId: result.user.id,
      actorName: result.user.displayName,
      role: result.user.role,
      action: 'User Sign-In',
      details: `Signed in as ${result.user.role}.`,
    });
    res.json(result);
  });

  app.post('/api/auth/demo-login', (req, res) => {
    const requestedRole = req.body?.role;
    const role: UserRole =
      requestedRole === 'professor' || requestedRole === 'admin' ? requestedRole : 'student';
    const result = loginDemoUser(role);
    if (!result) {
      return res.status(404).json({ error: 'Demo account is not configured.' });
    }
    res.json(result);
  });

  app.post('/api/auth/forgot-password', (req, res) => {
    const { email } = req.body || {};
    if (typeof email !== 'string') {
      return res.status(400).json({ error: 'Email is required.' });
    }
    const result = requestPasswordReset(email);
    if (result.error) {
      return res.status(400).json({ error: result.error });
    }
    res.json({
      resetToken: result.resetToken,
      expiresAt: result.expiresAt,
      notice:
        'Local academic environment: single-use reset token generated (15-minute expiry). Enter this token below to set a new password.',
    });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const { token, newPassword } = req.body || {};
    if (typeof token !== 'string' || typeof newPassword !== 'string') {
      return res.status(400).json({ error: 'Reset token and new password are required.' });
    }
    const result = resetPasswordWithToken(token, newPassword);
    if (result.error) {
      return res.status(400).json({ error: result.error });
    }
    res.json(result);
  });

  app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      return res.status(400).json({ error: 'Current password and new password are required.' });
    }
    const result = changePassword(req.auth!.sub, currentPassword, newPassword);
    if (result.error) {
      return res.status(400).json({ error: result.error });
    }
    res.json(result);
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      const verified = verifyToken(token);
      if (verified) {
        removeUserPresence(verified.sub);
        const user = getUserById(verified.sub);
        if (user) {
          logActivity({
            userId: user.id,
            actorName: user.displayName,
            role: user.role,
            eventType: 'logout',
            action: 'User Sign-Out',
            details: `Signed out from ${user.role} session.`,
          });
        }
      }
      revokeToken(token);
    }
    res.json({ loggedOut: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = getUserById(req.auth!.sub);
    if (!user) {
      return res.status(404).json({ error: 'User account not found.' });
    }
    const learner = getLearnerById(user.learnerId);
    res.json({ user, learner });
  });

  // Notifications & Activity History Routes
  app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
    const items = getActivitiesForUser(req.auth!.sub, req.auth!.role);
    const unreadCount = items.filter((i) => !(i.readByUserIds || []).includes(req.auth!.sub)).length;
    res.json({ items, unreadCount });
  });

  app.post('/api/notifications/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const activityId = req.body?.activityId;
    if (typeof activityId !== 'string') {
      return res.status(400).json({ error: 'activityId is required.' });
    }
    markActivityRead(activityId, req.auth!.sub);
    const items = getActivitiesForUser(req.auth!.sub, req.auth!.role);
    const unreadCount = items.filter((i) => !(i.readByUserIds || []).includes(req.auth!.sub)).length;
    res.json({ items, unreadCount });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
    markAllActivitiesRead(req.auth!.sub);
    const items = getActivitiesForUser(req.auth!.sub, req.auth!.role);
    res.json({ items, unreadCount: 0 });
  });

  // Public / Authenticated Knowledge Base & Project Info Routes
  app.get('/api/project-info', (_req, res) => {
    res.json(getProjectOverview());
  });

  app.get('/api/datasets', requireAuth, (_req, res) => {
    res.json({ datasets: listDatasets() });
  });

  app.post(
    '/api/demo/run-tests',
    requireAuth,
    requireRole('professor', 'admin'),
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const testResult = await runLiveTestSuite();
        const actor = getUserById(req.auth!.sub);
        logActivity({
          userId: req.auth!.sub,
          actorName: actor?.displayName || 'Evaluator',
          role: req.auth!.role,
          action: 'Executed Live Test Suite',
          details: `${testResult.summary.passedCount}/${testResult.summary.total} tests passed (exit ${testResult.exitCode}).`,
        });
        res.json(testResult);
      } catch (err) {
        next(err);
      }
    },
  );

  app.post('/api/assistant/ask', (req, res) => {
    const question = req.body?.question;
    const history = Array.isArray(req.body?.history) ? req.body.history : undefined;
    if (typeof question !== 'string') {
      return res.status(400).json({ error: 'Question must be a string.' });
    }
    res.json(askProjectAssistant(question, history));
  });

  // Member 1 Routes
  app.get('/api/skills', (req, res) => {
    const domain = typeof req.query.domain === 'string' ? req.query.domain : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    res.json({ skills: listSkills({ domain, category, search }) });
  });

  app.get('/api/skills/:skillId', (req, res) => {
    const skillId = String(req.params.skillId);
    const detail = getSkillDetail(skillId);
    if (!detail) {
      return res.status(404).json({ error: `Skill '${skillId}' not found.` });
    }
    res.json(detail);
  });

  app.post('/api/skills/extract', (req, res) => {
    const text = req.body?.text;
    if (typeof text !== 'string' || text.trim().length < 3) {
      return res.status(400).json({ error: 'Provide at least 3 characters of text to extract skills.' });
    }
    res.json(extractSkillsFromText(text));
  });

  app.get('/api/graph', (req, res) => {
    const domain = typeof req.query.domain === 'string' ? req.query.domain : undefined;
    res.json(analyzeDependencyGraph(domain));
  });

  app.get('/api/graph/statistics', (req, res) => {
    const domain = typeof req.query.domain === 'string' ? req.query.domain : undefined;
    const result = analyzeDependencyGraph(domain);
    res.json(result.analysis);
  });

  app.patch(
    '/api/graph/relationships/:id',
    requireAuth,
    requireRole('professor', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const status = req.body?.status as RelationshipStatus | undefined;
      if (!status || !['approved', 'pending', 'rejected'].includes(status)) {
        return res.status(400).json({ error: "Status must be 'approved', 'pending', or 'rejected'." });
      }
      const id = String(req.params.id);
      const result = updateRelationshipStatus(id, status);
      if (!result) {
        return res.status(404).json({ error: `Relationship '${id}' not found.` });
      }
      const actor = getUserById(req.auth!.sub);
      logActivity({
        userId: req.auth!.sub,
        actorName: actor?.displayName || 'Reviewer',
        role: req.auth!.role,
        action: 'Updated Prerequisite Relationship',
        details: `Set edge ${result.updated.sourceId} -> ${result.updated.targetId} to '${status}'.`,
      });
      res.json(result);
    },
  );

  app.post(
    '/api/graph/relationships',
    requireAuth,
    requireRole('professor', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const { sourceId, targetId, evidence } = req.body || {};
      if (typeof sourceId !== 'string' || typeof targetId !== 'string') {
        return res.status(400).json({ error: 'sourceId and targetId are required.' });
      }
      const result = createProposedRelationship({
        sourceId,
        targetId,
        evidence: typeof evidence === 'string' ? evidence : '',
      });
      if (result.error) {
        return res.status(400).json({ error: result.error });
      }
      const actor = getUserById(req.auth!.sub);
      logActivity({
        userId: req.auth!.sub,
        actorName: actor?.displayName || 'Reviewer',
        role: req.auth!.role,
        action: 'Proposed Prerequisite Relationship',
        details: `Proposed pending edge ${sourceId} -> ${targetId} for SME review.`,
      });
      res.status(201).json(result);
    },
  );

  // Member 2 Routes (Protected)
  app.get('/api/careers', (_req, res) => {
    res.json({ careers: listCareers(), proficiencyScale: PROFICIENCY_SCALE });
  });

  app.get('/api/careers/compare', requireAuth, (req: AuthenticatedRequest, res) => {
    const careerA = typeof req.query.careerA === 'string' ? req.query.careerA : '';
    const careerB = typeof req.query.careerB === 'string' ? req.query.careerB : '';
    const requestedLearnerId =
      typeof req.query.learnerId === 'string' ? req.query.learnerId : req.auth!.learnerId;
    if (!careerA || !careerB) {
      return res.status(400).json({ error: 'careerA and careerB query parameters are required.' });
    }
    if (!canAccessLearner(req, requestedLearnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner comparison.' });
    }
    const comparison = compareCareers(careerA, careerB, requestedLearnerId);
    if (!comparison) {
      return res.status(404).json({ error: 'One or both career profiles were not found.' });
    }
    res.json(comparison);
  });

  app.get('/api/learners', requireAuth, (req: AuthenticatedRequest, res) => {
    const all = listLearners();
    const visible =
      req.auth?.role === 'professor' || req.auth?.role === 'admin' || req.auth?.isDemo
        ? all
        : all.filter((l) => l.id === req.auth?.learnerId);
    res.json({ learners: visible });
  });

  app.post('/api/learners', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.auth?.role === 'student' && !req.auth?.isDemo) {
      return res.status(403).json({ error: 'Registered learners manage their own linked learner profile.' });
    }
    const {
      name,
      educationLevel,
      interests,
      careerGoalId,
      customTargetRole,
      preferredLearningStyle,
      hoursPerWeek,
      targetWeeks,
      skills,
    } = req.body || {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Learner name must be at least 2 characters.' });
    }
    if (typeof careerGoalId !== 'string' || !careerGoalId) {
      return res.status(400).json({ error: 'A valid careerGoalId is required.' });
    }
    const learner = createLearner({
      name,
      educationLevel: typeof educationLevel === 'string' ? educationLevel : 'Not specified',
      interests: Array.isArray(interests) ? interests : [],
      careerGoalId,
      customTargetRole: typeof customTargetRole === 'string' ? customTargetRole : '',
      preferredLearningStyle:
        typeof preferredLearningStyle === 'string' ? preferredLearningStyle : 'Hands-on Labs & Visual Diagrams',
      hoursPerWeek: Number(hoursPerWeek) || 6,
      targetWeeks: Number(targetWeeks) || 8,
      skills: Array.isArray(skills) ? skills : [],
    });
    res.status(201).json({ learner });
  });

  app.get('/api/learners/:learnerId', requireAuth, (req: AuthenticatedRequest, res) => {
    const learnerId = String(req.params.learnerId);
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner profile.' });
    }
    const learner = getLearnerById(learnerId);
    if (!learner) {
      return res.status(404).json({ error: `Learner '${learnerId}' not found.` });
    }
    res.json({ learner });
  });

  app.put('/api/learners/:learnerId', requireAuth, (req: AuthenticatedRequest, res) => {
    const learnerId = String(req.params.learnerId);
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner profile.' });
    }
    const updated = updateLearner(learnerId, req.body || {});
    if (!updated) {
      return res.status(404).json({ error: `Learner '${learnerId}' not found.` });
    }
    const actor = getUserById(req.auth!.sub);
    logActivity({
      userId: req.auth!.sub,
      actorName: actor?.displayName || updated.name,
      role: req.auth!.role,
      action: 'Learner Profile Updated',
      details: `Saved profile and ${updated.skills.length} skill rating(s) for ${updated.name}.`,
    });
    res.json({ learner: updated });
  });

  app.get('/api/assessment/questions', requireAuth, (req, res) => {
    const careerGoalId = typeof req.query.careerGoalId === 'string' ? req.query.careerGoalId : undefined;
    const skillId = typeof req.query.skillId === 'string' ? req.query.skillId : undefined;
    const skillIdsParam = typeof req.query.skillIds === 'string' ? req.query.skillIds : undefined;
    const skillIds = skillIdsParam
      ? skillIdsParam.split(',').map((s) => s.trim()).filter(Boolean)
      : undefined;
    const learnerId = typeof req.query.learnerId === 'string' ? req.query.learnerId : undefined;
    const unassessedOnly = req.query.unassessedOnly === 'true';
    res.json({
      questions: getQuestionsForCareerOrSkill({
        careerGoalId,
        skillId,
        skillIds,
        learnerId,
        unassessedOnly,
      }),
    });
  });

  app.post('/api/assessment', requireAuth, (req: AuthenticatedRequest, res) => {
    const { learnerId, answers } = req.body || {};
    if (typeof learnerId !== 'string' || !Array.isArray(answers) || answers.length === 0) {
      return res.status(400).json({ error: 'learnerId and a non-empty answers array are required.' });
    }
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner profile.' });
    }
    const result = submitAssessment({ learnerId, answers });
    if (!result) {
      return res.status(404).json({ error: `Learner '${learnerId}' not found.` });
    }
    let lmsProg = getOrCreateLearnerProgress(learnerId);
    let awardedXp = 0;
    for (const upd of result.skillUpdates) {
      const xpRes = grantIdempotentXp(lmsProg, `quiz:${upd.skillId}`, 25);
      lmsProg = xpRes.progress;
      awardedXp += xpRes.awardedXp;
    }
    const today = new Date().toISOString().slice(0, 10);
    if (!lmsProg.activeDates.includes(today)) {
      lmsProg.activeDates = [...lmsProg.activeDates, today];
      lmsProg.streakDays = Math.max(1, lmsProg.streakDays + 1);
      lmsProg.longestStreak = Math.max(lmsProg.longestStreak, lmsProg.streakDays);
      if (!lmsProg.streakStartedAt) lmsProg.streakStartedAt = today;
    }
    saveSingleLearnerProgress(lmsProg);

    const actor = getUserById(req.auth!.sub);
    logActivity({
      userId: req.auth!.sub,
      actorName: actor?.displayName || result.learner.name,
      role: req.auth!.role,
      action: 'Diagnostic Assessment Completed',
      details: `Scored ${result.totalCorrect}/${result.totalQuestions} (${result.attempt.scorePercent}%) across ${result.skillUpdates.length} skill(s)${awardedXp > 0 ? ` · +${awardedXp} XP` : ''}.`,
    });
    res.json({ ...result, awardedXp, lmsWorkspace: getLmsWorkspace(learnerId) });
  });

  app.get('/api/learners/:learnerId/skill-gaps', requireAuth, (req: AuthenticatedRequest, res) => {
    const learnerId = String(req.params.learnerId);
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner profile.' });
    }
    const overrideCareerId =
      typeof req.query.careerGoalId === 'string' ? req.query.careerGoalId : undefined;
    const report = analyzeSkillGaps(learnerId, overrideCareerId);
    if (!report) {
      return res.status(404).json({ error: `Learner '${learnerId}' not found.` });
    }
    res.json(report);
  });

  // Bookmarks, Weekly Learning Goals & Study Logs (Protected)
  app.post('/api/learners/:learnerId/bookmarks/toggle', requireAuth, (req: AuthenticatedRequest, res) => {
    const learnerId = String(req.params.learnerId);
    const { courseId } = req.body || {};
    if (typeof courseId !== 'string' || !courseId.trim()) {
      return res.status(400).json({ error: 'courseId is required.' });
    }
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner profile.' });
    }
    const result = toggleCourseBookmark(learnerId, courseId.trim());
    if (!result) {
      return res.status(404).json({ error: `Learner '${learnerId}' not found.` });
    }
    res.json(result);
  });

  app.put('/api/learners/:learnerId/goals', requireAuth, (req: AuthenticatedRequest, res) => {
    const learnerId = String(req.params.learnerId);
    const { skillsPerWeek, hoursPerWeek } = req.body || {};
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner profile.' });
    }
    const updated = updateWeeklyLearningGoal(learnerId, {
      skillsPerWeek: Number(skillsPerWeek),
      hoursPerWeek: Number(hoursPerWeek),
    });
    if (!updated) {
      return res.status(404).json({ error: `Learner '${learnerId}' not found.` });
    }
    res.json({ learner: updated });
  });

  app.post('/api/learners/:learnerId/study-logs', requireAuth, (req: AuthenticatedRequest, res) => {
    const learnerId = String(req.params.learnerId);
    const { hours, skillId, note } = req.body || {};
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner profile.' });
    }
    const parsedHours = Number(hours);
    if (!Number.isFinite(parsedHours) || parsedHours <= 0 || parsedHours > 24) {
      return res.status(400).json({ error: 'Please enter study hours between 0.5 and 24.' });
    }
    const result = addStudyLog(learnerId, {
      hours: parsedHours,
      skillId: typeof skillId === 'string' ? skillId : undefined,
      note: typeof note === 'string' ? note : undefined,
    });
    if (!result) {
      return res.status(404).json({ error: `Learner '${learnerId}' not found.` });
    }
    const actor = getUserById(req.auth!.sub);
    logActivity({
      userId: req.auth!.sub,
      actorName: actor?.displayName || result.learner.name,
      role: req.auth!.role,
      action: 'Logged Study Session',
      details: `Logged ${result.entry.hours} hour(s)${result.entry.note ? ` · ${result.entry.note}` : ''}.`,
    });
    res.status(201).json(result);
  });

  // Member 3 Routes (Protected)
  app.post('/api/learning-path/generate', requireAuth, (req: AuthenticatedRequest, res) => {
    const { learnerId, overrideCareerId, previousStageIds, requireCompleteProfile } = req.body || {};
    if (typeof learnerId !== 'string' || !learnerId) {
      return res.status(400).json({ error: 'learnerId is required.' });
    }
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner profile.' });
    }
    if (requireCompleteProfile) {
      const target = getLearnerById(learnerId);
      if (!target) {
        return res.status(404).json({ error: `Learner '${learnerId}' not found.` });
      }
      const missing: string[] = [];
      if (!target.educationLevel?.trim() || target.educationLevel === 'Not specified') {
        missing.push('education level');
      }
      if (!target.department?.trim()) {
        missing.push('department');
      }
      if (!target.careerGoalId?.trim() && !target.customTargetRole?.trim()) {
        missing.push('career goal');
      }
      if (!target.skills.some((s) => s.selfAssessedLevel > 0 || s.assessedLevel !== null)) {
        missing.push('existing skills');
      }
      if (missing.length > 0) {
        return res.status(400).json({
          error: `Please complete your profile before generating a learning path. Missing: ${missing.join(', ')}.`,
          missingFields: missing,
        });
      }
    }
    const roadmap = generateLearningPath(learnerId, {
      overrideCareerId: typeof overrideCareerId === 'string' ? overrideCareerId : undefined,
      previousStageIds: Array.isArray(previousStageIds) ? previousStageIds : undefined,
    });
    if (!roadmap) {
      return res.status(404).json({ error: `Learner '${learnerId}' not found.` });
    }
    res.json(roadmap);
  });

  app.get('/api/learners/:learnerId/learning-path', requireAuth, (req: AuthenticatedRequest, res) => {
    const learnerId = String(req.params.learnerId);
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner profile.' });
    }
    const overrideCareerId =
      typeof req.query.careerGoalId === 'string' ? req.query.careerGoalId : undefined;
    const roadmap = generateLearningPath(learnerId, { overrideCareerId });
    if (!roadmap) {
      return res.status(404).json({ error: `Learner '${learnerId}' not found.` });
    }
    res.json(roadmap);
  });

  app.get('/api/recommendations', (req, res) => {
    const query = typeof req.query.query === 'string' ? req.query.query : undefined;
    const skillId = typeof req.query.skillId === 'string' ? req.query.skillId : undefined;
    const careerGoalId = typeof req.query.careerGoalId === 'string' ? req.query.careerGoalId : undefined;
    const preferredLanguage =
      typeof req.query.preferredLanguage === 'string' ? req.query.preferredLanguage : undefined;
    const difficulty = typeof req.query.difficulty === 'string' ? req.query.difficulty : undefined;
    const learnerLevel = req.query.learnerLevel !== undefined ? Number(req.query.learnerLevel) : undefined;
    const limit = req.query.limit !== undefined ? Number(req.query.limit) : 10;
    res.json({
      recommendations: recommendCourses({
        query,
        skillId,
        careerGoalId,
        preferredLanguage,
        difficulty,
        learnerLevel,
        limit,
      }),
    });
  });

  app.put('/api/progress', requireAuth, (req: AuthenticatedRequest, res) => {
    const { learnerId, skillId, status } = req.body || {};
    if (
      typeof learnerId !== 'string' ||
      typeof skillId !== 'string' ||
      !['Not started', 'In progress', 'Completed'].includes(status)
    ) {
      return res.status(400).json({
        error: "learnerId, skillId, and status ('Not started' | 'In progress' | 'Completed') are required.",
      });
    }
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner profile.' });
    }
    const learner = updateLearningProgress({
      learnerId,
      skillId,
      status: status as StageProgressStatus,
    });
    if (!learner) {
      return res.status(404).json({ error: `Learner '${learnerId}' not found.` });
    }
    const roadmap = generateLearningPath(learnerId);
    const actor = getUserById(req.auth!.sub);
    logActivity({
      userId: req.auth!.sub,
      actorName: actor?.displayName || learner.name,
      role: req.auth!.role,
      action: 'Learning Progress Updated',
      details: `Marked '${skillId}' as '${status}'.`,
    });
    res.json({ learner, roadmap });
  });

  // LMS Courses, Lessons, Assignments, Daily Challenge & Gamification Routes
  app.get('/api/lms/workspace/:learnerId', requireAuth, (req: AuthenticatedRequest, res) => {
    const learnerId = String(req.params.learnerId);
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner workspace.' });
    }
    res.json(getLmsWorkspace(learnerId));
  });

  app.post('/api/lms/enroll', requireAuth, (req: AuthenticatedRequest, res) => {
    const { learnerId, courseId } = req.body || {};
    if (typeof learnerId !== 'string' || typeof courseId !== 'string') {
      return res.status(400).json({ error: 'learnerId and courseId are required.' });
    }
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner workspace.' });
    }
    const result = enrollInCourse(learnerId, courseId);
    if ('error' in result) {
      return res.status(404).json({ error: result.error });
    }
    const actor = getUserById(req.auth!.sub);
    logActivity({
      userId: req.auth!.sub,
      actorName: actor?.displayName || 'Learner',
      role: req.auth!.role,
      action: 'Enrolled in New Course',
      details: `Enrolled in ${result.course.title} (${result.course.code}).`,
    });
    res.json(result);
  });

  app.post('/api/lms/lessons/complete', requireAuth, (req: AuthenticatedRequest, res) => {
    const { learnerId, courseId, lessonId, checkAnswerIndex } = req.body || {};
    if (typeof learnerId !== 'string' || typeof courseId !== 'string' || typeof lessonId !== 'string') {
      return res.status(400).json({ error: 'learnerId, courseId, and lessonId are required.' });
    }
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner workspace.' });
    }
    const result = completeLmsLesson({
      learnerId,
      courseId,
      lessonId,
      checkAnswerIndex: typeof checkAnswerIndex === 'number' ? checkAnswerIndex : undefined,
    });
    if ('error' in result) {
      return res.status(result.checkFailed ? 400 : 404).json({ error: result.error });
    }
    const actor = getUserById(req.auth!.sub);
    logActivity({
      userId: req.auth!.sub,
      actorName: actor?.displayName || 'Learner',
      role: req.auth!.role,
      action: 'Completed Module Lesson',
      details: `Completed "${result.lessonTitle}"${result.awardedXp > 0 ? ` · +${result.awardedXp} XP` : ''}.`,
    });
    res.json(result);
  });

  app.post('/api/lms/assignments/:assignmentId/submit', requireAuth, (req: AuthenticatedRequest, res) => {
    const assignmentId = String(req.params.assignmentId);
    const { learnerId, submissionText } = req.body || {};
    if (typeof learnerId !== 'string' || typeof submissionText !== 'string') {
      return res.status(400).json({ error: 'learnerId and submissionText are required.' });
    }
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner workspace.' });
    }
    const result = submitLmsAssignment({ learnerId, assignmentId, submissionText });
    if ('error' in result) {
      return res.status(400).json({ error: result.error });
    }
    const actor = getUserById(req.auth!.sub);
    logActivity({
      userId: req.auth!.sub,
      actorName: actor?.displayName || 'Learner',
      role: req.auth!.role,
      action: 'Submitted Technical Assignment',
      details: `Score: ${result.submission.score}%${result.awardedXp > 0 ? ` · +${result.awardedXp} XP` : ''}.`,
    });
    res.json(result);
  });

  app.post('/api/lms/daily-challenge/submit', requireAuth, (req: AuthenticatedRequest, res) => {
    const { learnerId, challengeId, answers } = req.body || {};
    if (typeof learnerId !== 'string' || !Array.isArray(answers) || answers.length === 0) {
      return res.status(400).json({ error: 'learnerId and answers array are required.' });
    }
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner workspace.' });
    }
    const result = submitDailyChallenge({
      learnerId,
      challengeId: typeof challengeId === 'string' ? challengeId : undefined,
      answers,
    });
    if (result.passed) {
      const actor = getUserById(req.auth!.sub);
      logActivity({
        userId: req.auth!.sub,
        actorName: actor?.displayName || 'Learner',
        role: req.auth!.role,
        action: "Completed Today's Challenge",
        details: `Scored ${result.correctCount}/${result.totalQuestions}${result.awardedXp > 0 ? ` · +${result.awardedXp} XP` : ''}.`,
      });
    }
    res.json(result);
  });

  app.put('/api/lms/weekly-goal', requireAuth, (req: AuthenticatedRequest, res) => {
    const { learnerId, weeklyGoalLessons } = req.body || {};
    if (typeof learnerId !== 'string' || typeof weeklyGoalLessons !== 'number') {
      return res.status(400).json({ error: 'learnerId and weeklyGoalLessons are required.' });
    }
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner workspace.' });
    }
    res.json(updateWeeklyGoal(learnerId, weeklyGoalLessons));
  });

  app.post('/api/lms/sessions/:sessionId/attend', requireAuth, (req: AuthenticatedRequest, res) => {
    const sessionId = String(req.params.sessionId);
    const { learnerId } = req.body || {};
    if (typeof learnerId !== 'string') {
      return res.status(400).json({ error: 'learnerId is required.' });
    }
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner workspace.' });
    }
    const result = markSessionAttended(learnerId, sessionId);
    if ('error' in result) {
      return res.status(404).json({ error: result.error });
    }
    res.json(result);
  });

  // Placement Preparation Routes (Aptitude, Technical Rounds, Structured Mock Interviews)
  app.get('/api/placement/workspace/:learnerId', requireAuth, (req: AuthenticatedRequest, res) => {
    const learnerId = String(req.params.learnerId);
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this placement workspace.' });
    }
    const workspace = getPlacementWorkspace(learnerId);
    if (!workspace) {
      return res.status(404).json({ error: `Learner '${learnerId}' not found.` });
    }
    res.json(workspace);
  });

  app.post('/api/placement/aptitude/submit', requireAuth, (req: AuthenticatedRequest, res) => {
    const { learnerId, answers } = req.body || {};
    if (typeof learnerId !== 'string' || !Array.isArray(answers) || answers.length === 0) {
      return res.status(400).json({ error: 'learnerId and answers array are required.' });
    }
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner workspace.' });
    }
    const result = submitAptitudeTest({ learnerId, answers });
    const actor = getUserById(req.auth!.sub);
    logActivity({
      userId: req.auth!.sub,
      actorName: actor?.displayName || 'Learner',
      role: req.auth!.role,
      action: 'Completed Placement Aptitude Test',
      details: `${result.attempt.details}${result.awardedXp > 0 ? ` · +${result.awardedXp} XP` : ''}.`,
    });
    res.json(result);
  });

  app.post('/api/placement/technical/submit', requireAuth, (req: AuthenticatedRequest, res) => {
    const { learnerId, roundId, answers } = req.body || {};
    if (
      typeof learnerId !== 'string' ||
      typeof roundId !== 'string' ||
      !Array.isArray(answers) ||
      answers.length === 0
    ) {
      return res.status(400).json({ error: 'learnerId, roundId, and answers array are required.' });
    }
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner workspace.' });
    }
    const result = submitTechnicalRound({ learnerId, roundId, answers });
    if ('error' in result) {
      return res.status(404).json({ error: result.error });
    }
    const actor = getUserById(req.auth!.sub);
    logActivity({
      userId: req.auth!.sub,
      actorName: actor?.displayName || 'Learner',
      role: req.auth!.role,
      action: 'Completed Technical Screening Round',
      details: `${result.roundTitle} · ${result.scorePercent}%${result.awardedXp > 0 ? ` · +${result.awardedXp} XP` : ''}.`,
    });
    res.json(result);
  });

  app.post('/api/placement/mock-interview/submit', requireAuth, (req: AuthenticatedRequest, res) => {
    const { learnerId, interviewId, responseText } = req.body || {};
    if (typeof learnerId !== 'string' || typeof interviewId !== 'string' || typeof responseText !== 'string') {
      return res.status(400).json({ error: 'learnerId, interviewId, and responseText are required.' });
    }
    if (!canAccessLearner(req, learnerId)) {
      return res.status(403).json({ error: 'Access denied for this learner workspace.' });
    }
    const result = submitMockInterview({ learnerId, interviewId, responseText });
    if ('error' in result) {
      return res.status(400).json({ error: result.error });
    }
    const actor = getUserById(req.auth!.sub);
    logActivity({
      userId: req.auth!.sub,
      actorName: actor?.displayName || 'Learner',
      role: req.auth!.role,
      action: 'Completed Structured Mock Interview',
      details: `${result.title} · Rubric Score ${result.scorePercent}%${result.awardedXp > 0 ? ` · +${result.awardedXp} XP` : ''}.`,
    });
    res.json(result);
  });

  // Learner Assigned Assessments, Platform Notifications & Support Plans
  app.get('/api/me/assigned-assessments', requireAuth, (req: AuthenticatedRequest, res) => {
    const items = getAssignedAssessmentsForLearner(req.auth!.sub, req.auth!.learnerId);
    res.json({ assignedAssessments: items });
  });

  app.post(
    '/api/me/assigned-assessments/:assignmentId/start',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const assignmentId = String(req.params.assignmentId);
      const result = startAssignedAssessment(req.auth!.sub, req.auth!.learnerId, assignmentId);
      if ('error' in result) {
        return res.status(result.status ?? 400).json({ error: result.error });
      }
      res.json(result);
    },
  );

  app.post(
    '/api/me/assigned-assessments/:assignmentId/submit',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const assignmentId = String(req.params.assignmentId);
      const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
      const result = submitAssignedAssessment(
        {
          id: req.auth!.sub,
          displayName: req.auth!.displayName,
          role: req.auth!.role,
          learnerId: req.auth!.learnerId,
        },
        assignmentId,
        answers,
      );
      if ('error' in result) {
        return res.status(result.status ?? 400).json({ error: result.error });
      }
      res.status(201).json(result);
    },
  );

  app.get('/api/me/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
    const items = getPlatformNotifications().filter((n) => n.recipientUserId === req.auth!.sub);
    const unreadCount = items.filter((n) => !n.readAt).length;
    res.json({ notifications: items, unreadCount });
  });

  app.post('/api/me/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const list = getPlatformNotifications();
    const idx = list.findIndex((n) => n.id === id && n.recipientUserId === req.auth!.sub);
    if (idx === -1) return res.status(404).json({ error: 'Notification not found.' });
    list[idx] = { ...list[idx], readAt: list[idx].readAt || new Date().toISOString() };
    savePlatformNotifications(list);
    res.json({ notification: list[idx] });
  });

  app.post('/api/me/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
    const now = new Date().toISOString();
    const list = getPlatformNotifications().map((n) =>
      n.recipientUserId === req.auth!.sub && !n.readAt ? { ...n, readAt: now } : n,
    );
    savePlatformNotifications(list);
    res.json({ success: true });
  });

  app.get('/api/me/interventions', requireAuth, (req: AuthenticatedRequest, res) => {
    const items = getInterventions().filter(
      (i) => i.userId === req.auth!.sub || i.learnerId === req.auth!.learnerId,
    );
    res.json({ interventions: items });
  });

  // Administrator Control Centre Routes (RBAC Enforced on Backend)
  const adminActor = (req: AuthenticatedRequest) => ({
    id: req.auth!.sub,
    displayName: req.auth!.displayName,
    role: req.auth!.role,
    organisationId: req.auth!.organisationId,
  });

  app.get(
    '/api/admin/overview',
    requireAuth,
    requirePermission('overview.read'),
    (req: AuthenticatedRequest, res) => {
      const overview = getAdminOverview(adminActor(req), {
        range: typeof req.query.range === 'string' ? req.query.range : undefined,
        start: typeof req.query.start === 'string' ? req.query.start : undefined,
        end: typeof req.query.end === 'string' ? req.query.end : undefined,
      });
      res.json(overview);
    },
  );

  app.get(
    '/api/admin/users',
    requireAuth,
    requirePermission('users.read'),
    (req: AuthenticatedRequest, res) => {
      const result = listAdminUsers(adminActor(req), {
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        role: typeof req.query.role === 'string' ? req.query.role : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        careerGoalId: typeof req.query.careerGoalId === 'string' ? req.query.careerGoalId : undefined,
        department: typeof req.query.department === 'string' ? req.query.department : undefined,
        organisationId: typeof req.query.organisationId === 'string' ? req.query.organisationId : undefined,
        supportOnly: req.query.supportOnly === 'true',
        page: req.query.page ? Number(req.query.page) : 1,
        pageSize: req.query.pageSize ? Number(req.query.pageSize) : 25,
      });
      res.json(result);
    },
  );

  app.get(
    '/api/admin/users/:userId',
    requireAuth,
    requirePermission('users.read'),
    (req: AuthenticatedRequest, res) => {
      const result = getAdminUser360(adminActor(req), String(req.params.userId), {
        eventType: typeof req.query.eventType === 'string' ? req.query.eventType : undefined,
        start: typeof req.query.start === 'string' ? req.query.start : undefined,
        end: typeof req.query.end === 'string' ? req.query.end : undefined,
      });
      if ('error' in result) {
        return res.status(result.status ?? 400).json({ error: result.error });
      }
      res.json(result);
    },
  );

  app.patch(
    '/api/admin/users/:userId',
    requireAuth,
    requirePermission('users.manage'),
    (req: AuthenticatedRequest, res) => {
      const result = updateAdminUserProfile(adminActor(req), String(req.params.userId), req.body || {});
      if ('error' in result) {
        return res.status(result.status ?? 400).json({ error: result.error });
      }
      res.json(result);
    },
  );

  app.post(
    '/api/admin/users/:userId/status',
    requireAuth,
    requirePermission('users.manage'),
    (req: AuthenticatedRequest, res) => {
      const status = req.body?.status === 'suspended' ? 'suspended' : 'active';
      const result = setAccountStatus(
        adminActor(req),
        String(req.params.userId),
        status,
        typeof req.body?.reason === 'string' ? req.body.reason : undefined,
      );
      if ('error' in result) {
        return res.status(result.status ?? 400).json({ error: result.error });
      }
      res.json(result);
    },
  );

  app.post(
    '/api/admin/users/bulk',
    requireAuth,
    requirePermission('users.manage'),
    (req: AuthenticatedRequest, res) => {
      const { action, userIds, reason, assessmentId, title, message, dueDate, priority } = req.body || {};
      if (!Array.isArray(userIds) || userIds.length === 0) {
        return res.status(400).json({ error: 'Select at least one user.' });
      }
      const actor = adminActor(req);
      if (action === 'suspend' || action === 'reactivate') {
        const nextStatus = action === 'suspend' ? 'suspended' : 'active';
        const results = userIds.map((id: string) => setAccountStatus(actor, String(id), nextStatus, reason));
        const succeeded = results.filter((r) => !('error' in r)).length;
        return res.json({ succeeded, total: userIds.length });
      }
      if (action === 'assign_assessment' && typeof assessmentId === 'string') {
        const assignRes = assignAssessmentToTargets(actor, {
          assessmentId,
          targetMode: 'users',
          userIds: userIds.map(String),
          dueDate: typeof dueDate === 'string' ? dueDate : undefined,
          priority: priority || 'Normal',
          notifyImmediately: true,
        });
        if ('error' in assignRes) return res.status(assignRes.status ?? 400).json({ error: assignRes.error });
        return res.json({ succeeded: assignRes.assignments.length, total: userIds.length });
      }
      if (action === 'notify' && typeof title === 'string' && typeof message === 'string') {
        const allUsers = getUsers();
        let sent = 0;
        for (const id of userIds.map(String)) {
          const u = allUsers.find((usr) => usr.id === id);
          if (!u) continue;
          createPlatformNotification({
            recipientUserId: u.id,
            recipientName: u.displayName,
            type: 'announcement',
            title: title.trim(),
            message: message.trim(),
            sentByUserId: actor.id,
            sentByName: actor.displayName,
          });
          sent += 1;
        }
        recordAuditLog({
          actorUserId: actor.id,
          actorName: actor.displayName,
          actorRole: actor.role,
          action: 'Bulk Notification Sent',
          resourceType: 'notification',
          resourceId: `bulk_${sent}`,
          updatedValue: { title, sent },
        });
        return res.json({ succeeded: sent, total: userIds.length });
      }
      return res.status(400).json({ error: 'Unsupported bulk action.' });
    },
  );

  app.patch(
    '/api/admin/users/:userId/role',
    requireAuth,
    requirePermission('users.roles'),
    (req: AuthenticatedRequest, res) => {
      const userId = String(req.params.userId);
      const role = req.body?.role as UserRole | undefined;
      const validRoles: UserRole[] = [
        'student',
        'professor',
        'admin',
        'super_admin',
        'platform_admin',
        'assessment_manager',
        'instructor',
        'org_admin',
      ];
      if (!role || !validRoles.includes(role)) {
        return res.status(400).json({ error: 'Invalid role specified.' });
      }
      const prev = getUserById(userId);
      const updated = updateUserRole(userId, role);
      if (!updated) {
        return res.status(404).json({ error: `User '${userId}' not found.` });
      }
      recordAuditLog({
        actorUserId: req.auth!.sub,
        actorName: req.auth!.displayName,
        actorRole: req.auth!.role,
        action: 'Updated User Role',
        resourceType: 'user',
        resourceId: userId,
        targetUserId: userId,
        previousValue: { role: prev?.role },
        updatedValue: { role },
      });
      logActivity({
        userId: req.auth!.sub,
        actorName: req.auth!.displayName,
        role: req.auth!.role,
        eventType: 'role_updated',
        targetUserId: userId,
        action: 'User Role Updated',
        details: `Updated ${updated.email} role to '${role}'.`,
      });
      res.json({ user: updated });
    },
  );

  app.get(
    '/api/admin/activity',
    requireAuth,
    requirePermission('activity.read'),
    (req: AuthenticatedRequest, res) => {
      const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      const eventType = typeof req.query.eventType === 'string' ? req.query.eventType.trim().toLowerCase() : '';
      let logs = getActivityLogs();
      if (req.auth!.role === 'org_admin') {
        const orgUsers = new Set(
          getUsers().filter((u) => u.organisationId === req.auth!.organisationId).map((u) => u.id),
        );
        logs = logs.filter((l) => orgUsers.has(l.userId) || (l.targetUserId && orgUsers.has(l.targetUserId)));
      }
      if (search) {
        logs = logs.filter(
          (l) =>
            l.actorName.toLowerCase().includes(search) ||
            l.action.toLowerCase().includes(search) ||
            l.details.toLowerCase().includes(search),
        );
      }
      if (eventType && eventType !== 'all') {
        logs = logs.filter((l) => (l.eventType || l.action).toLowerCase().includes(eventType));
      }
      res.json({
        logs: logs.slice(0, 300),
        total: logs.length,
        privacyDisclosure:
          'Only learning progress, authentication timestamps, and assessment interactions are tracked to support learner growth and platform governance. Passwords, message contents, and tokens are never logged or exposed.',
      });
    },
  );

  app.get(
    '/api/admin/skill-analytics',
    requireAuth,
    requirePermission('overview.read'),
    (req: AuthenticatedRequest, res) => {
      res.json(getSkillAnalytics(adminActor(req)));
    },
  );

  // Admin Assessments & Lifecycle
  app.get(
    '/api/admin/assessments',
    requireAuth,
    requirePermission('assessments.manage'),
    (req: AuthenticatedRequest, res) => {
      res.json({ assessments: listAdminAssessments(adminActor(req)) });
    },
  );

  app.post(
    '/api/admin/assessments',
    requireAuth,
    requirePermission('assessments.manage'),
    (req: AuthenticatedRequest, res) => {
      const result = createOrUpdateAdminAssessment(adminActor(req), req.body || {});
      if ('error' in result) {
        return res.status(result.status ?? 400).json({ error: result.error });
      }
      res.status(result.created ? 201 : 200).json(result);
    },
  );

  app.put(
    '/api/admin/assessments/:assessmentId',
    requireAuth,
    requirePermission('assessments.manage'),
    (req: AuthenticatedRequest, res) => {
      const result = createOrUpdateAdminAssessment(adminActor(req), {
        ...(req.body || {}),
        id: String(req.params.assessmentId),
      });
      if ('error' in result) {
        return res.status(result.status ?? 400).json({ error: result.error });
      }
      res.json(result);
    },
  );

  app.post(
    '/api/admin/assessments/:assessmentId/assign',
    requireAuth,
    requirePermission('assessments.manage'),
    (req: AuthenticatedRequest, res) => {
      const body = req.body || {};
      const result = assignAssessmentToTargets(adminActor(req), {
        assessmentId: String(req.params.assessmentId),
        targetMode: body.targetMode || 'individual',
        userIds: Array.isArray(body.userIds) ? body.userIds : undefined,
        department: typeof body.department === 'string' ? body.department : undefined,
        careerGoalId: typeof body.careerGoalId === 'string' ? body.careerGoalId : undefined,
        startDate: typeof body.startDate === 'string' ? body.startDate : undefined,
        dueDate: typeof body.dueDate === 'string' ? body.dueDate : undefined,
        priority: body.priority,
        instructions: typeof body.instructions === 'string' ? body.instructions : undefined,
        maxAttempts: body.maxAttempts ? Number(body.maxAttempts) : undefined,
        notifyImmediately: body.notifyImmediately !== false,
      });
      if ('error' in result) {
        return res.status(result.status ?? 400).json({ error: result.error });
      }
      res.status(201).json(result);
    },
  );

  app.get(
    '/api/admin/assignments',
    requireAuth,
    requirePermission('assessments.manage'),
    (req: AuthenticatedRequest, res) => {
      const assessmentId = typeof req.query.assessmentId === 'string' ? req.query.assessmentId : undefined;
      res.json({ assignments: listAdminAssignments(adminActor(req), assessmentId) });
    },
  );

  app.post(
    '/api/admin/assignments/:assignmentId/action',
    requireAuth,
    requirePermission('assessments.manage'),
    (req: AuthenticatedRequest, res) => {
      const { action, newDueDate, reason, extraAttempts } = req.body || {};
      if (!['extend_deadline', 'reopen_attempt', 'cancel', 'send_reminder'].includes(action)) {
        return res.status(400).json({ error: 'Invalid assignment lifecycle action.' });
      }
      const result = manageAssignmentLifecycle(adminActor(req), String(req.params.assignmentId), action, {
        newDueDate: typeof newDueDate === 'string' ? newDueDate : undefined,
        reason: typeof reason === 'string' ? reason : undefined,
        extraAttempts: extraAttempts ? Number(extraAttempts) : undefined,
      });
      if ('error' in result) {
        return res.status(result.status ?? 400).json({ error: result.error });
      }
      res.json(result);
    },
  );

  app.get(
    '/api/admin/submissions',
    requireAuth,
    requirePermission('assessments.evaluate'),
    (req: AuthenticatedRequest, res) => {
      res.json({
        submissions: listAdminSubmissions(adminActor(req), {
          status: typeof req.query.status === 'string' ? req.query.status : undefined,
          assessmentId: typeof req.query.assessmentId === 'string' ? req.query.assessmentId : undefined,
        }),
      });
    },
  );

  app.post(
    '/api/admin/submissions/:submissionId/evaluate',
    requireAuth,
    requirePermission('assessments.evaluate'),
    (req: AuthenticatedRequest, res) => {
      const questionScores = Array.isArray(req.body?.questionScores) ? req.body.questionScores : [];
      const result = evaluateSubmission(adminActor(req), String(req.params.submissionId), {
        questionScores,
        feedback: typeof req.body?.feedback === 'string' ? req.body.feedback : undefined,
      });
      if ('error' in result) {
        return res.status(result.status ?? 400).json({ error: result.error });
      }
      res.json(result);
    },
  );

  // Interventions
  app.get(
    '/api/admin/interventions',
    requireAuth,
    requirePermission('interventions.manage'),
    (req: AuthenticatedRequest, res) => {
      res.json({ interventions: listInterventions(adminActor(req)) });
    },
  );

  app.post(
    '/api/admin/interventions',
    requireAuth,
    requirePermission('interventions.manage'),
    (req: AuthenticatedRequest, res) => {
      const result = createIntervention(adminActor(req), req.body || {});
      if ('error' in result) {
        return res.status(result.status ?? 400).json({ error: result.error });
      }
      res.status(201).json(result);
    },
  );

  app.patch(
    '/api/admin/interventions/:interventionId',
    requireAuth,
    requirePermission('interventions.manage'),
    (req: AuthenticatedRequest, res) => {
      const status = req.body?.status;
      if (!['Active', 'In Progress', 'Resolved', 'Dismissed'].includes(status)) {
        return res.status(400).json({ error: 'Invalid intervention status.' });
      }
      const result = updateInterventionStatus(adminActor(req), String(req.params.interventionId), status);
      if ('error' in result) {
        return res.status(result.status ?? 400).json({ error: result.error });
      }
      res.json(result);
    },
  );

  // Admin Notifications Centre
  app.get(
    '/api/admin/notifications',
    requireAuth,
    requirePermission('notifications.send'),
    (_req, res) => {
      res.json({ notifications: getPlatformNotifications().slice(0, 200) });
    },
  );

  app.post(
    '/api/admin/notifications',
    requireAuth,
    requirePermission('notifications.send'),
    (req: AuthenticatedRequest, res) => {
      const { recipientUserIds, targetAllStudents, type, title, message, channel, link } = req.body || {};
      if (!title?.trim() || !message?.trim()) {
        return res.status(400).json({ error: 'Title and message are required.' });
      }
      const actor = adminActor(req);
      const users = getUsers();
      const recipients = targetAllStudents
        ? users.filter((u) => u.role === 'student' && (u.status || 'active') === 'active')
        : users.filter((u) => Array.isArray(recipientUserIds) && recipientUserIds.includes(u.id));

      if (recipients.length === 0) {
        return res.status(400).json({ error: 'Select at least one recipient.' });
      }
      const safeChannel = channel === 'email' ? 'email' : 'in_app';
      const created = recipients.map((r) =>
        createPlatformNotification({
          recipientUserId: r.id,
          recipientName: r.displayName,
          type: type || 'announcement',
          title: title.trim(),
          message: message.trim(),
          link: typeof link === 'string' && (link.startsWith('/') || link.startsWith('https://')) ? link : undefined,
          channel: safeChannel,
          sentByUserId: actor.id,
          sentByName: actor.displayName,
        }),
      );
      recordAuditLog({
        actorUserId: actor.id,
        actorName: actor.displayName,
        actorRole: actor.role,
        action: 'Sent Notification',
        resourceType: 'notification',
        resourceId: created[0].id,
        updatedValue: { title, channel: safeChannel, recipientsCount: created.length },
      });
      res.status(201).json({
        sentCount: created.length,
        notifications: created,
        emailProviderNotice:
          safeChannel === 'email'
            ? 'Email delivery is not configured in this environment. Status recorded honestly as not_configured.'
            : undefined,
      });
    },
  );

  // Organisations
  app.get(
    '/api/admin/organisations',
    requireAuth,
    requirePermission('overview.read'),
    (_req, res) => {
      res.json({ organisations: listOrganisations() });
    },
  );

  app.post(
    '/api/admin/organisations',
    requireAuth,
    requirePermission('organisations.manage'),
    (req: AuthenticatedRequest, res) => {
      const result = upsertOrganisation(adminActor(req), req.body || {});
      if ('error' in result) {
        return res.status(result.status ?? 400).json({ error: result.error });
      }
      res.status(201).json(result);
    },
  );

  app.put(
    '/api/admin/organisations/:orgId',
    requireAuth,
    requirePermission('organisations.manage'),
    (req: AuthenticatedRequest, res) => {
      const result = upsertOrganisation(adminActor(req), {
        ...(req.body || {}),
        id: String(req.params.orgId),
      });
      if ('error' in result) {
        return res.status(result.status ?? 400).json({ error: result.error });
      }
      res.json(result);
    },
  );

  // Reports (JSON preview + safe CSV download)
  app.get(
    '/api/admin/reports/:type',
    requireAuth,
    requirePermission('reports.export'),
    (req: AuthenticatedRequest, res) => {
      const type = String(req.params.type);
      if (!['users', 'assessments', 'skills', 'interventions', 'activity'].includes(type)) {
        return res.status(400).json({ error: 'Invalid report type.' });
      }
      const data = generateReportData(
        adminActor(req),
        type as 'users' | 'assessments' | 'skills' | 'interventions' | 'activity',
      );
      if (req.query.format === 'csv') {
        const csv = buildCsv(data.headers, data.rows);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="skillpath-${type}-report.csv"`);
        return res.send(csv);
      }
      res.json({ ...data, generatedAt: new Date().toISOString() });
    },
  );

  app.get(
    '/api/admin/permissions',
    requireAuth,
    requirePermission('overview.read'),
    (_req, res) => {
      res.json({ matrix: ROLE_PERMISSIONS });
    },
  );

  app.post('/api/admin/courses', requireAuth, requirePermission('courses.manage'), (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const result = addVerifiedCourse({
      title: String(body.title || ''),
      provider: String(body.provider || ''),
      domain: String(body.domain || 'Rotating Equipment Maintenance'),
      careerIds: Array.isArray(body.careerIds) ? body.careerIds : [],
      description: String(body.description || ''),
      skillsCovered: Array.isArray(body.skillsCovered) ? body.skillsCovered : [],
      tags: Array.isArray(body.tags) ? body.tags : [],
      difficulty:
        body.difficulty === 'Beginner' || body.difficulty === 'Advanced' ? body.difficulty : 'Intermediate',
      durationHours: Number(body.durationHours) || 6,
      language: typeof body.language === 'string' ? body.language : 'English',
      cost: typeof body.cost === 'string' ? body.cost : 'Not specified',
      url: typeof body.url === 'string' ? body.url : null,
    });
    if (result.error || !result.course) {
      return res.status(400).json({ error: result.error || 'Could not add course.' });
    }
    recordAuditLog({
      actorUserId: req.auth!.sub,
      actorName: req.auth!.displayName,
      actorRole: req.auth!.role,
      action: 'Added Course Resource',
      resourceType: 'course',
      resourceId: result.course.id,
      updatedValue: { title: result.course.title, provider: result.course.provider },
    });
    logActivity({
      userId: req.auth!.sub,
      actorName: req.auth!.displayName,
      role: req.auth!.role,
      eventType: 'course_added',
      action: 'Added Verified Course Resource',
      details: `Added '${result.course.title}' (${result.course.provider}).`,
    });
    res.status(201).json({ course: result.course });
  });

  app.post('/api/admin/skills', requireAuth, requirePermission('skills.manage'), (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const result = createOrUpdateSkill({
      id: typeof body.id === 'string' ? body.id : undefined,
      name: String(body.name || ''),
      domain: String(body.domain || ''),
      category: String(body.category || ''),
      description: String(body.description || ''),
      sourceDataset: typeof body.sourceDataset === 'string' ? body.sourceDataset : undefined,
      aliases: Array.isArray(body.aliases) ? body.aliases : [],
      relatedOccupations: Array.isArray(body.relatedOccupations) ? body.relatedOccupations : [],
    });
    if (result.error || !result.skill) {
      return res.status(400).json({ error: result.error || 'Could not save skill.' });
    }
    recordAuditLog({
      actorUserId: req.auth!.sub,
      actorName: req.auth!.displayName,
      actorRole: req.auth!.role,
      action: result.created ? 'Added Skill' : 'Updated Skill',
      resourceType: 'skill',
      resourceId: result.skill.id,
      updatedValue: { name: result.skill.name, domain: result.skill.domain },
    });
    logActivity({
      userId: req.auth!.sub,
      actorName: req.auth!.displayName,
      role: req.auth!.role,
      eventType: 'skill_catalog_updated',
      action: result.created ? 'Added Skill to Knowledge Base' : 'Updated Knowledge Base Skill',
      details: `${result.skill.name} (${result.skill.domain}).`,
    });
    res.status(result.created ? 201 : 200).json({ skill: result.skill });
  });

  app.post('/api/admin/careers', requireAuth, requirePermission('skills.manage'), (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const result = upsertCareerTemplate({
      id: typeof body.id === 'string' ? body.id : undefined,
      title: String(body.title || ''),
      domain: String(body.domain || ''),
      level: typeof body.level === 'string' ? body.level : undefined,
      industry: typeof body.industry === 'string' ? body.industry : undefined,
      description: String(body.description || ''),
      requiredSkills: Array.isArray(body.requiredSkills) ? body.requiredSkills : [],
    });
    if (result.error || !result.career) {
      return res.status(400).json({ error: result.error || 'Could not save career template.' });
    }
    recordAuditLog({
      actorUserId: req.auth!.sub,
      actorName: req.auth!.displayName,
      actorRole: req.auth!.role,
      action: result.created ? 'Created Career Template' : 'Updated Career Template',
      resourceType: 'career',
      resourceId: result.career.id,
      updatedValue: { title: result.career.title, skillsCount: result.career.requiredSkills.length },
    });
    logActivity({
      userId: req.auth!.sub,
      actorName: req.auth!.displayName,
      role: req.auth!.role,
      eventType: 'career_template_updated',
      action: result.created ? 'Created Career Template' : 'Updated Career Template',
      details: `${result.career.title} (${result.career.requiredSkills.length} mapped skills).`,
    });
    res.status(result.created ? 201 : 200).json({ career: result.career });
  });

  app.put('/api/admin/careers/:careerId', requireAuth, requirePermission('skills.manage'), (req: AuthenticatedRequest, res) => {
    const careerId = String(req.params.careerId);
    const body = req.body || {};
    const result = upsertCareerTemplate({
      id: careerId,
      title: String(body.title || ''),
      domain: String(body.domain || ''),
      level: typeof body.level === 'string' ? body.level : undefined,
      industry: typeof body.industry === 'string' ? body.industry : undefined,
      description: String(body.description || ''),
      requiredSkills: Array.isArray(body.requiredSkills) ? body.requiredSkills : [],
    });
    if (result.error || !result.career) {
      return res.status(400).json({ error: result.error || 'Could not update career template.' });
    }
    res.json({ career: result.career });
  });

  app.get('/api/demo/scenarios', requireAuth, (_req, res) => {
    const scenarioIds = ['learner_demo_ml_a', 'learner_demo_ml_b', 'learner_demo_rot_c', 'learner_demo_1'];
    const scenarios = scenarioIds
      .map((id) => {
        const learner = getLearnerById(id);
        if (!learner) return null;
        const gaps = analyzeSkillGaps(id);
        const roadmap = generateLearningPath(id);
        const lms = getLmsWorkspace(id);
        return {
          learner,
          gaps,
          roadmap,
          lmsSummary: {
            activeCourseTitle: lms.activeCourse?.title || '',
            activeCourseCode: lms.activeCourse?.code || '',
            dailyChallengeTitle: lms.dailyChallenge?.title || '',
          },
        };
      })
      .filter(Boolean);
    res.json({ scenarios });
  });

  app.get('/api/admin/audit-logs', requireAuth, requirePermission('audit.read'), (req: AuthenticatedRequest, res) => {
    const action = typeof req.query.action === 'string' ? req.query.action.toLowerCase() : '';
    const resourceType = typeof req.query.resourceType === 'string' ? req.query.resourceType : '';
    let auditLogs = getAuditLogs();
    if (action) auditLogs = auditLogs.filter((l) => l.action.toLowerCase().includes(action));
    if (resourceType && resourceType !== 'all') {
      auditLogs = auditLogs.filter((l) => l.resourceType === resourceType);
    }
    res.json({
      auditLogs,
      logs: getActivitiesForUser(req.auth!.sub, 'admin'),
    });
  });

  // ==============================================================
  // STRONG ADMINISTRATOR AUTH, MFA, BOOTSTRAP & SECURITY CENTRE
  // ==============================================================
  app.get('/api/admin/auth/status', (_req, res) => {
    res.json(getAdminBootstrapStatus());
  });

  app.post('/api/admin/auth/setup', (req, res) => {
    const meta = getClientMeta(req);
    const { bootstrapSecret, email, displayName, password } = req.body || {};
    const result = setupInitialSuperAdmin({
      bootstrapSecret: String(bootstrapSecret || ''),
      email: String(email || ''),
      displayName: String(displayName || ''),
      password: String(password || ''),
      ...meta,
    });
    if (result.error) return res.status(result.status ?? 400).json({ error: result.error });
    res.status(201).json({ user: result.user });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const meta = getClientMeta(req);
    const { email, password } = req.body || {};
    const result = authenticateAdminPassword({
      email: String(email || ''),
      password: String(password || ''),
      ...meta,
    });
    if (result.error) return res.status(result.status ?? 401).json({ error: result.error });
    if (result.mfaRequired) {
      return res.json({
        mfaRequired: true,
        mfaChallengeToken: result.mfaChallengeToken,
        user: result.user,
      });
    }
    const { session, rawToken, maxAgeSeconds } = createSession(result.authUser!, {
      isAdminSession: true,
      mfaVerified: false,
      ...meta,
    });
    setAuthCookies(res, rawToken, session.csrfToken, true, maxAgeSeconds);
    res.json({
      user: result.user,
      mfaSetupRequired: result.mfaSetupRequired,
      mustChangePassword: result.mustChangePassword,
      csrfToken: session.csrfToken,
    });
  });

  app.post('/api/admin/auth/mfa/verify', (req, res) => {
    const meta = getClientMeta(req);
    const { challengeToken, code } = req.body || {};
    const result = verifyAdminMfaChallenge({
      challengeToken: String(challengeToken || ''),
      code: String(code || ''),
      ...meta,
    });
    if (result.error || !result.authUser) {
      return res.status(result.status ?? 401).json({ error: result.error || 'MFA verification failed.' });
    }
    const { session, rawToken, maxAgeSeconds } = createSession(result.authUser, {
      isAdminSession: true,
      mfaVerified: true,
      ...meta,
    });
    setAuthCookies(res, rawToken, session.csrfToken, true, maxAgeSeconds);
    res.json({
      user: result.user,
      usedRecoveryCode: result.usedRecoveryCode,
      mustChangePassword: Boolean(result.authUser.mustChangePassword),
      csrfToken: session.csrfToken,
    });
  });

  app.post('/api/admin/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
    const { currentPassword, newPassword } = req.body || {};
    const result = changeAdminPasswordForcedOrNormal(
      req.auth!.sub,
      String(currentPassword || ''),
      String(newPassword || ''),
    );
    if (result.error) return res.status(result.status ?? 400).json({ error: result.error });
    res.json(result);
  });

  app.post('/api/admin/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.auth!.sessionId) revokeSessionById(req.auth!.sessionId, req.auth!.sub);
    revokeToken(req.auth!.token);
    removeUserPresence(req.auth!.sub);
    clearAuthCookies(res, true, false);
    res.json({ success: true });
  });

  app.post('/api/admin/auth/logout-all', requireAuth, (req: AuthenticatedRequest, res) => {
    const revoked = revokeAllSessionsForUser(req.auth!.sub, req.auth!.sub);
    recordSecurityEvent({
      eventType: 'logout_all',
      severity: 'info',
      actorUserId: req.auth!.sub,
      actorName: req.auth!.displayName,
      details: `Signed out from all sessions (${revoked} revoked).`,
    });
    clearAuthCookies(res, true, true);
    res.json({ success: true, revokedCount: revoked });
  });

  app.post('/api/admin/security/mfa/start', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!isAdminRole(req.auth!.role)) return res.status(403).json({ error: 'Administrator access required.' });
    const result = startMfaEnrollment(req.auth!.sub);
    if (result.error) return res.status(400).json({ error: result.error });
    res.json(result);
  });

  app.post('/api/admin/security/mfa/confirm', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!isAdminRole(req.auth!.role)) return res.status(403).json({ error: 'Administrator access required.' });
    const meta = getClientMeta(req);
    const result = confirmMfaEnrollment(req.auth!.sub, String(req.body?.code || ''), meta.ipAddress);
    if (result.error) return res.status(400).json({ error: result.error });
    res.json(result);
  });

  app.post('/api/admin/security/step-up', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!isAdminRole(req.auth!.role)) return res.status(403).json({ error: 'Administrator access required.' });
    const result = verifyStepUpVerification(req.auth!.sub, {
      password: typeof req.body?.password === 'string' ? req.body.password : undefined,
      mfaCode: typeof req.body?.mfaCode === 'string' ? req.body.mfaCode : undefined,
    });
    if (!result.valid) return res.status(401).json({ error: result.error });
    res.json({ stepUpToken: result.token });
  });

  app.get('/api/admin/security/overview', requireAuth, requirePermission('users.roles'), (_req, res) => {
    res.json(getSecurityCentreData());
  });

  app.post('/api/admin/security/admins', requireAuth, requirePermission('users.roles'), (req: AuthenticatedRequest, res) => {
    const stepUp = verifyStepUpVerification(req.auth!.sub, req.body?.verification || {});
    if (!stepUp.valid) return res.status(401).json({ error: stepUp.error });
    const result = createAdminAccount(
      { id: req.auth!.sub, displayName: req.auth!.displayName, role: req.auth!.role },
      req.body || {},
    );
    if (result.error) return res.status(result.status ?? 400).json({ error: result.error });
    res.status(201).json(result);
  });

  app.post('/api/admin/security/admins/:userId/suspend', requireAuth, requirePermission('users.roles'), (req: AuthenticatedRequest, res) => {
    const stepUp = verifyStepUpVerification(req.auth!.sub, req.body?.verification || {});
    if (!stepUp.valid) return res.status(401).json({ error: stepUp.error });
    const targetId = String(req.params.userId);
    const users = getUsers();
    const idx = users.findIndex((u) => u.id === targetId);
    if (idx === -1) return res.status(404).json({ error: 'Account not found.' });
    if (targetId === req.auth!.sub) {
      return res.status(400).json({ error: 'You cannot suspend your own administrator account.' });
    }
    const target = users[idx];
    if ((target.role === 'super_admin' || target.role === 'admin') && !target.isDemo && countActiveSuperAdmins() <= 1) {
      return res.status(409).json({ error: 'Cannot suspend the last active Super Administrator account.' });
    }
    const nextStatus = req.body?.status === 'active' ? 'active' : 'suspended';
    users[idx] = { ...target, status: nextStatus, suspendedAt: nextStatus === 'suspended' ? new Date().toISOString() : undefined };
    saveUsers(users);
    if (nextStatus === 'suspended') revokeAllSessionsForUser(targetId, req.auth!.sub);
    recordSecurityEvent({
      eventType: 'admin_suspended',
      severity: 'critical',
      actorUserId: req.auth!.sub,
      actorName: req.auth!.displayName,
      targetUserId: targetId,
      details: `Administrator ${target.email} status changed to ${nextStatus}.`,
    });
    recordAuditLog({
      actorUserId: req.auth!.sub,
      actorName: req.auth!.displayName,
      actorRole: req.auth!.role,
      action: nextStatus === 'suspended' ? 'Suspended Administrator' : 'Reactivated Administrator',
      resourceType: 'user',
      resourceId: targetId,
      targetUserId: targetId,
    });
    res.json({ success: true, status: nextStatus });
  });

  app.post('/api/admin/security/admins/:userId/revoke-recovery', requireAuth, requirePermission('users.roles'), (req: AuthenticatedRequest, res) => {
    const stepUp = verifyStepUpVerification(req.auth!.sub, req.body?.verification || {});
    if (!stepUp.valid) return res.status(401).json({ error: stepUp.error });
    const targetId = String(req.params.userId);
    const users = getUsers();
    const idx = users.findIndex((u) => u.id === targetId);
    if (idx === -1) return res.status(404).json({ error: 'Account not found.' });
    users[idx] = { ...users[idx], mfaRecoveryCodeHashes: [] };
    saveUsers(users);
    recordSecurityEvent({
      eventType: 'recovery_codes_revoked',
      severity: 'warning',
      actorUserId: req.auth!.sub,
      actorName: req.auth!.displayName,
      targetUserId: targetId,
      details: `Revoked backup recovery codes for ${users[idx].email}.`,
    });
    res.json({ success: true });
  });

  app.post('/api/admin/security/admins/:userId/require-reset', requireAuth, requirePermission('users.roles'), (req: AuthenticatedRequest, res) => {
    const stepUp = verifyStepUpVerification(req.auth!.sub, req.body?.verification || {});
    if (!stepUp.valid) return res.status(401).json({ error: stepUp.error });
    const targetId = String(req.params.userId);
    const users = getUsers();
    const idx = users.findIndex((u) => u.id === targetId);
    if (idx === -1) return res.status(404).json({ error: 'Account not found.' });
    users[idx] = { ...users[idx], mustChangePassword: true };
    saveUsers(users);
    revokeAllSessionsForUser(targetId, req.auth!.sub);
    recordSecurityEvent({
      eventType: 'password_reset_required',
      severity: 'warning',
      actorUserId: req.auth!.sub,
      actorName: req.auth!.displayName,
      targetUserId: targetId,
      details: `Required password reset and revoked sessions for ${users[idx].email}.`,
    });
    res.json({ success: true });
  });

  app.post('/api/admin/security/sessions/:sessionId/revoke', requireAuth, requirePermission('users.roles'), (req: AuthenticatedRequest, res) => {
    const revoked = revokeSessionById(String(req.params.sessionId), req.auth!.sub);
    if (!revoked) return res.status(404).json({ error: 'Session not found.' });
    recordSecurityEvent({
      eventType: 'session_revoked',
      severity: 'warning',
      actorUserId: req.auth!.sub,
      actorName: req.auth!.displayName,
      targetUserId: revoked.userId,
      details: `Revoked session ${revoked.id}.`,
    });
    res.json({ success: true, session: revoked });
  });

  app.put('/api/admin/security/policy', requireAuth, requirePermission('users.roles'), (req: AuthenticatedRequest, res) => {
    const stepUp = verifyStepUpVerification(req.auth!.sub, req.body?.verification || {});
    if (!stepUp.valid) return res.status(401).json({ error: stepUp.error });
    const updated = updateSecurityPolicy(
      { id: req.auth!.sub, displayName: req.auth!.displayName, role: req.auth!.role },
      req.body?.policy || {},
    );
    res.json({ config: updated });
  });

  app.get('/api/admin/content-reports', requireAuth, requirePermission('overview.read'), (_req, res) => {
    res.json({ reports: getContentReports() });
  });

  app.patch('/api/admin/content-reports/:id', requireAuth, requirePermission('courses.manage'), (req, res) => {
    const id = String(req.params.id);
    const reports = getContentReports();
    const idx = reports.findIndex((r) => r.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Report not found.' });
    reports[idx] = { ...reports[idx], status: req.body?.status === 'resolved' ? 'resolved' : 'open' };
    saveContentReports(reports);
    res.json({ report: reports[idx] });
  });

  // ==============================================================
  // ADVANCED LEARNER HUB ENDPOINTS
  // ==============================================================
  app.get('/api/me/home', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json(getLearnerHomeStats(req.auth!.sub, req.auth!.learnerId));
  });

  app.post('/api/me/lessons/access', requireAuth, (req: AuthenticatedRequest, res) => {
    const { courseId, lessonId } = req.body || {};
    if (!courseId || !lessonId) return res.status(400).json({ error: 'courseId and lessonId are required.' });
    res.json(trackLessonAccess(req.auth!.learnerId, String(courseId), String(lessonId)));
  });

  app.post('/api/me/lessons/bookmark', requireAuth, (req: AuthenticatedRequest, res) => {
    const { lessonId } = req.body || {};
    if (!lessonId) return res.status(400).json({ error: 'lessonId is required.' });
    res.json({ bookmarkedLessonIds: toggleLessonBookmark(req.auth!.learnerId, String(lessonId)) });
  });

  app.post('/api/me/skills/bookmark', requireAuth, (req: AuthenticatedRequest, res) => {
    const { skillId } = req.body || {};
    if (!skillId) return res.status(400).json({ error: 'skillId is required.' });
    res.json({ bookmarkedSkillIds: toggleSkillBookmark(req.auth!.learnerId, String(skillId)) });
  });

  app.post('/api/me/resources/view', requireAuth, (req: AuthenticatedRequest, res) => {
    const { resourceId } = req.body || {};
    if (!resourceId) return res.status(400).json({ error: 'resourceId is required.' });
    res.json({ recentlyViewedResourceIds: trackResourceView(req.auth!.learnerId, String(resourceId)) });
  });

  app.post('/api/me/content-reports', requireAuth, (req: AuthenticatedRequest, res) => {
    const { courseId, lessonId, issue } = req.body || {};
    if (!courseId || !lessonId || !String(issue || '').trim()) {
      return res.status(400).json({ error: 'courseId, lessonId, and issue description are required.' });
    }
    const report = createContentReport({
      userId: req.auth!.sub,
      learnerId: req.auth!.learnerId,
      courseId: String(courseId),
      lessonId: String(lessonId),
      issue: String(issue),
    });
    res.status(201).json({ report });
  });

  app.get('/api/me/certificates', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ certificates: getLearnerCertificates(req.auth!.learnerId) });
  });

  app.post('/api/me/certificates/issue', requireAuth, (req: AuthenticatedRequest, res) => {
    const { courseId } = req.body || {};
    if (!courseId) return res.status(400).json({ error: 'courseId is required.' });
    const result = issueCertificateIfEligible(req.auth!.sub, req.auth!.learnerId, String(courseId));
    if (result.error) return res.status(result.status ?? 400).json({ error: result.error });
    res.status(result.alreadyIssued ? 200 : 201).json(result);
  });

  app.get('/api/certificates/verify/:code', (req, res) => {
    const cert = verifyCertificateByCode(String(req.params.code));
    if (!cert) return res.status(404).json({ valid: false, error: 'Certificate code not found.' });
    res.json({ valid: true, certificate: cert });
  });

  // Assignment file uploads (validated MIME, extension, 5MB cap, auth-guarded download)
  app.get('/api/me/uploads', requireAuth, (req: AuthenticatedRequest, res) => {
    const assignmentId = typeof req.query.assignmentId === 'string' ? req.query.assignmentId : '';
    const uploads = getAssignmentUploads().filter(
      (u) => u.userId === req.auth!.sub && (!assignmentId || u.assignmentId === assignmentId),
    );
    res.json({ uploads });
  });

  app.post('/api/me/uploads', requireAuth, (req: AuthenticatedRequest, res) => {
    const { assignmentId, originalName, mimeType, base64Data } = req.body || {};
    if (!assignmentId || !originalName || !base64Data) {
      return res.status(400).json({ error: 'assignmentId, originalName, and base64Data are required.' });
    }
    const result = saveAssignmentUpload({
      userId: req.auth!.sub,
      learnerId: req.auth!.learnerId,
      assignmentId: String(assignmentId),
      originalName: String(originalName),
      mimeType: String(mimeType || ''),
      base64Data: String(base64Data),
    });
    if (result.error) return res.status(result.status ?? 400).json({ error: result.error });
    res.status(201).json(result);
  });

  app.get('/api/uploads/:uploadId', requireAuth, (req: AuthenticatedRequest, res) => {
    const record = getAssignmentUploads().find((u) => u.id === String(req.params.uploadId));
    if (!record) return res.status(404).json({ error: 'File not found.' });
    if (record.userId !== req.auth!.sub && !isAdminRole(req.auth!.role)) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    const filePath = getUploadFilePath(record);
    if (!filePath) return res.status(404).json({ error: 'File is missing on storage.' });
    res.setHeader('Content-Disposition', `attachment; filename="${record.originalName.replace(/"/g, '')}"`);
    res.setHeader('Content-Type', record.mimeType || 'application/octet-stream');
    res.sendFile(filePath);
  });

  app.delete('/api/me/uploads/:uploadId', requireAuth, (req: AuthenticatedRequest, res) => {
    const result = deleteAssignmentUpload(
      req.auth!.sub,
      String(req.params.uploadId),
      isAdminRole(req.auth!.role),
    );
    if (result.error) return res.status(result.status ?? 400).json({ error: result.error });
    res.json({ success: true });
  });

  // Personal Learning Calendar
  app.get('/api/me/calendar', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ events: getMergedCalendarEvents(req.auth!.sub, req.auth!.learnerId) });
  });

  app.post('/api/me/calendar', requireAuth, (req: AuthenticatedRequest, res) => {
    const { title, type, startDate, durationMinutes, skillId, courseId, notes, reminderEnabled } = req.body || {};
    if (!String(title || '').trim() || !startDate) {
      return res.status(400).json({ error: 'Title and startDate are required.' });
    }
    const event = createPersonalCalendarEvent(req.auth!.sub, req.auth!.learnerId, {
      title: String(title),
      type,
      startDate: String(startDate),
      durationMinutes,
      skillId,
      courseId,
      notes,
      reminderEnabled,
    });
    res.status(201).json({ event });
  });

  app.patch('/api/me/calendar/:eventId', requireAuth, (req: AuthenticatedRequest, res) => {
    const result = updatePersonalCalendarEvent(req.auth!.sub, String(req.params.eventId), req.body || {});
    if (result.error) return res.status(result.status ?? 400).json({ error: result.error });
    res.json(result);
  });

  app.delete('/api/me/calendar/:eventId', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = String(req.params.eventId);
    if (id.startsWith('off_')) {
      return res.status(403).json({ error: 'Official deadlines cannot be deleted by learners.' });
    }
    const ok = deletePersonalCalendarEvent(req.auth!.sub, id);
    if (!ok) return res.status(404).json({ error: 'Event not found.' });
    res.json({ success: true });
  });

  // Adaptive Personal Learning Planner
  app.get('/api/me/planner', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ plan: getOrGenerateStudyPlan(req.auth!.sub, req.auth!.learnerId) });
  });

  app.put('/api/me/planner', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ plan: getOrGenerateStudyPlan(req.auth!.sub, req.auth!.learnerId, req.body || {}) });
  });

  app.post('/api/me/planner/slots/:slotId/toggle', requireAuth, (req: AuthenticatedRequest, res) => {
    const plan = toggleStudyPlanSlot(req.auth!.learnerId, String(req.params.slotId));
    if (!plan) return res.status(404).json({ error: 'Study plan not found.' });
    res.json({ plan });
  });

  // Private Learner Notes
  app.get('/api/me/notes', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ notes: listLearnerNotes(req.auth!.sub) });
  });

  app.post('/api/me/notes', requireAuth, (req: AuthenticatedRequest, res) => {
    const result = upsertLearnerNote(req.auth!.sub, req.auth!.learnerId, req.body || {});
    if (result.error) return res.status(result.status ?? 400).json({ error: result.error });
    res.status(201).json(result);
  });

  app.put('/api/me/notes/:noteId', requireAuth, (req: AuthenticatedRequest, res) => {
    const result = upsertLearnerNote(req.auth!.sub, req.auth!.learnerId, {
      ...(req.body || {}),
      id: String(req.params.noteId),
    });
    if (result.error) return res.status(result.status ?? 400).json({ error: result.error });
    res.json(result);
  });

  app.delete('/api/me/notes/:noteId', requireAuth, (req: AuthenticatedRequest, res) => {
    const ok = deleteLearnerNote(req.auth!.sub, String(req.params.noteId));
    if (!ok) return res.status(404).json({ error: 'Note not found.' });
    res.json({ success: true });
  });

  // AI Learning Tutor (Server-side Gemini Interactions API)
  app.get('/api/me/tutor/history', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({
      history: listTutorHistory(req.auth!.sub),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.post('/api/me/tutor/ask', requireAuth, async (req: AuthenticatedRequest, res) => {
    const result = await askAiLearningTutor({
      userId: req.auth!.sub,
      learnerId: req.auth!.learnerId,
      question: String(req.body?.question || ''),
      courseId: typeof req.body?.courseId === 'string' ? req.body.courseId : undefined,
      lessonId: typeof req.body?.lessonId === 'string' ? req.body.lessonId : undefined,
    });
    if (result.error) return res.status(result.status ?? 400).json({ error: result.error });
    res.json(result);
  });

  app.delete('/api/me/tutor/history', requireAuth, (req: AuthenticatedRequest, res) => {
    clearTutorHistory(req.auth!.sub);
    res.json({ success: true });
  });

  // Privacy, Notification Preferences, Active Sessions & Account Deletion
  app.put('/api/me/notification-preferences', requireAuth, (req: AuthenticatedRequest, res) => {
    const updated = updateNotificationPreferences(req.auth!.sub, req.body || {});
    if (!updated) return res.status(404).json({ error: 'Account not found.' });
    res.json({ notificationPreferences: updated });
  });

  app.get('/api/me/export-data', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json(exportLearnerPersonalData(req.auth!.sub, req.auth!.learnerId));
  });

  app.post('/api/me/delete-account', requireAuth, (req: AuthenticatedRequest, res) => {
    const result = deleteUserAccount(req.auth!.sub, String(req.body?.password || ''));
    if (result.error) return res.status(result.status ?? 400).json({ error: result.error });
    clearAuthCookies(res, true, true);
    res.json(result);
  });

  app.get('/api/me/sessions', requireAuth, (req: AuthenticatedRequest, res) => {
    const sessions = getAuthSessions()
      .filter((s) => s.userId === req.auth!.sub && !s.revokedAt && new Date(s.expiresAt).getTime() > Date.now())
      .map((s) => ({
        id: s.id,
        ipAddress: s.ipAddress,
        userAgent: s.userAgent,
        isAdminSession: s.isAdminSession,
        mfaVerified: s.mfaVerified,
        createdAt: s.createdAt,
        lastActivityAt: s.lastActivityAt,
        expiresAt: s.expiresAt,
        isCurrent: s.id === req.auth!.sessionId,
      }));
    res.json({ sessions });
  });

  app.post('/api/me/sessions/:sessionId/revoke', requireAuth, (req: AuthenticatedRequest, res) => {
    const target = getAuthSessions().find((s) => s.id === String(req.params.sessionId));
    if (!target || target.userId !== req.auth!.sub) {
      return res.status(404).json({ error: 'Session not found.' });
    }
    revokeSessionById(target.id, req.auth!.sub);
    res.json({ success: true });
  });

  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({ error: message });
  });

  return app;
}

async function startServer() {
  const app = createApp();

  if (isProduction) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
