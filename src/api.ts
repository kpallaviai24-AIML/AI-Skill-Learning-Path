import type {
  ActivityLogEntry,
  AdminAssessment,
  AdminOverviewData,
  AdminUserRow,
  AssessmentAssignment,
  AssessmentAttempt,
  AssessmentQuestionPublic,
  AssessmentSubmission,
  AssignedAssessmentForLearner,
  AssistantResponse,
  AuditLogEntry,
  CareerComparisonResult,
  CareerGoal,
  CourseRecommendation,
  CourseResource,
  DatasetDescriptor,
  ExtractionMatch,
  GraphPayload,
  LearnerProfile,
  LearningIntervention,
  LearningPathResult,
  LiveTestResult,
  LmsWorkspace,
  Organisation,
  PlacementAttemptSummary,
  PlacementWorkspace,
  PlatformNotification,
  ProficiencyScaleEntry,
  ProjectOverview,
  PublicUser,
  RequirementImportance,
  Skill,
  SkillEvidenceStatus,
  SkillGapReport,
  SkillRelationship,
  StageProgressStatus,
  StudyLogEntry,
  ActiveSessionRow,
  AdminAuthStatus,
  AdminSecurityOverview,
  AssignmentUploadRecord,
  CalendarEvent,
  CertificateRecord,
  ContentIssueReport,
  LearnerHomeStatsResponse,
  LearnerNote,
  NotificationPreferences,
  StepUpVerificationPayload,
  StudyPlan,
  SystemSecurityConfig,
  TutorMessage,
  UserRole,
} from './types';

const TOKEN_STORAGE_KEY = 'skillpath_auth_token';

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null, rememberMe = true): void {
  try {
    if (token) {
      if (rememberMe) {
        localStorage.setItem(TOKEN_STORAGE_KEY, token);
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      } else {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
        localStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function getCsrfToken(): string | null {
  try {
    const parts = document.cookie.split(';');
    for (const part of parts) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const k = part.slice(0, idx).trim();
      if (k === 'sp_csrf') {
        return decodeURIComponent(part.slice(idx + 1).trim());
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const method = (options?.method || 'GET').toUpperCase();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string>) || {}),
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const csrf = getCsrfToken();
    if (csrf && !headers['X-CSRF-Token']) {
      headers['X-CSRF-Token'] = csrf;
    }
  }

  const res = await fetch(url, { ...options, headers, credentials: 'include' });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body.error || `Request failed with status ${res.status}`);
  }
  return body as T;
}

export const api = {
  // Authentication & RBAC
  register: (payload: {
    displayName: string;
    email: string;
    password: string;
    educationLevel?: string;
    department?: string;
    institution?: string;
    interests?: string[];
    careerGoalId?: string;
    customTargetRole?: string;
    role?: UserRole;
  }) =>
    request<{ user: PublicUser; token: string; learner: LearnerProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    request<{ user: PublicUser; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  demoLogin: (role: UserRole = 'student') =>
    request<{ user: PublicUser; token: string }>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role }),
    }),
  forgotPassword: (email: string) =>
    request<{ resetToken: string; expiresAt: string; notice: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPassword: (payload: { token: string; newPassword: string }) =>
    request<{ success: boolean }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<{ success: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () =>
    request<{ loggedOut: boolean }>('/api/auth/logout', { method: 'POST' }),
  getMe: () => request<{ user: PublicUser; learner: LearnerProfile | null }>('/api/auth/me'),

  // Notifications & Activity History
  getNotifications: () =>
    request<{ items: ActivityLogEntry[]; unreadCount: number }>('/api/notifications'),
  markNotificationRead: (activityId: string) =>
    request<{ items: ActivityLogEntry[]; unreadCount: number }>('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ activityId }),
    }),
  markAllNotificationsRead: () =>
    request<{ items: ActivityLogEntry[]; unreadCount: number }>('/api/notifications/read-all', {
      method: 'POST',
    }),

  // Professor Demo, Datasets & Knowledge Assistant
  getProjectInfo: () => request<ProjectOverview>('/api/project-info'),
  getDatasets: () => request<{ datasets: DatasetDescriptor[] }>('/api/datasets'),
  runLiveTests: () => request<LiveTestResult>('/api/demo/run-tests', { method: 'POST' }),
  getDemoScenarios: () =>
    request<{
      scenarios: Array<{
        learner: LearnerProfile;
        gaps: SkillGapReport;
        roadmap: LearningPathResult;
        lmsSummary: {
          activeCourseTitle: string;
          activeCourseCode: string;
          dailyChallengeTitle: string;
        };
      }>;
    }>('/api/demo/scenarios'),
  askAssistant: (
    question: string,
    history?: Array<{ role: 'user' | 'assistant'; text: string }>,
  ) =>
    request<AssistantResponse>('/api/assistant/ask', {
      method: 'POST',
      body: JSON.stringify({ question, history }),
    }),

  // Admin Control Centre API
  adminGetOverview: (params?: { range?: string; start?: string; end?: string }) => {
    const qs = new URLSearchParams();
    if (params?.range) qs.set('range', params.range);
    if (params?.start) qs.set('start', params.start);
    if (params?.end) qs.set('end', params.end);
    return request<AdminOverviewData>(`/api/admin/overview?${qs.toString()}`);
  },
  adminListUsers: (params?: {
    search?: string;
    role?: string;
    status?: string;
    careerGoalId?: string;
    department?: string;
    organisationId?: string;
    supportOnly?: boolean;
    page?: number;
    pageSize?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.role) qs.set('role', params.role);
    if (params?.status) qs.set('status', params.status);
    if (params?.careerGoalId) qs.set('careerGoalId', params.careerGoalId);
    if (params?.department) qs.set('department', params.department);
    if (params?.organisationId) qs.set('organisationId', params.organisationId);
    if (params?.supportOnly) qs.set('supportOnly', 'true');
    if (params?.page) qs.set('page', String(params.page));
    if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
    return request<{
      users: AdminUserRow[];
      total: number;
      page: number;
      pageSize: number;
      totalPages: number;
    }>(`/api/admin/users?${qs.toString()}`);
  },
  adminGetUser360: (userId: string, filters?: { eventType?: string; start?: string; end?: string }) => {
    const qs = new URLSearchParams();
    if (filters?.eventType) qs.set('eventType', filters.eventType);
    if (filters?.start) qs.set('start', filters.start);
    if (filters?.end) qs.set('end', filters.end);
    return request<{
      user: PublicUser;
      metrics: AdminUserRow;
      learner: LearnerProfile | null;
      gapReport: SkillGapReport | null;
      roadmap: LearningPathResult | null;
      skillInventory: Array<{
        skillId: string;
        skillName: string;
        category: string;
        selfAssessedLevel: number;
        assessedLevel: number | null;
        effectiveLevel: number;
        evidenceSource?: SkillEvidenceStatus;
        evidenceNote?: string;
        verifiedBy?: string;
        lastAssessedAt: string | null;
      }>;
      assignments: AssessmentAssignment[];
      submissions: AssessmentSubmission[];
      interventions: LearningIntervention[];
      notifications: PlatformNotification[];
      timeline: ActivityLogEntry[];
    }>(`/api/admin/users/${encodeURIComponent(userId)}?${qs.toString()}`);
  },
  adminUpdateUser: (
    userId: string,
    payload: {
      displayName?: string;
      department?: string;
      educationLevel?: string;
      institution?: string;
      organisationId?: string | null;
      careerGoalId?: string;
      role?: UserRole;
    },
  ) =>
    request<{ user: PublicUser }>(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  adminSetUserStatus: (userId: string, status: 'active' | 'suspended', reason?: string) =>
    request<{ user: PublicUser }>(`/api/admin/users/${encodeURIComponent(userId)}/status`, {
      method: 'POST',
      body: JSON.stringify({ status, reason }),
    }),
  adminBulkUsersAction: (payload: {
    action: 'suspend' | 'reactivate' | 'assign_assessment' | 'notify';
    userIds: string[];
    reason?: string;
    assessmentId?: string;
    title?: string;
    message?: string;
    dueDate?: string;
    priority?: 'Low' | 'Normal' | 'High' | 'Urgent';
  }) =>
    request<{ succeeded: number; total: number }>('/api/admin/users/bulk', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdateUserRole: (userId: string, role: UserRole) =>
    request<{ user: PublicUser }>(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
  adminGetActivity: (params?: { search?: string; eventType?: string }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.eventType) qs.set('eventType', params.eventType);
    return request<{ logs: ActivityLogEntry[]; total: number; privacyDisclosure: string }>(
      `/api/admin/activity?${qs.toString()}`,
    );
  },
  adminGetSkillAnalytics: () =>
    request<{
      skills: Array<{
        skillId: string;
        name: string;
        domain: string;
        category: string;
        learnersCount: number;
        acquiredCount: number;
        gapCount: number;
        avgLevel: number;
      }>;
      careerReadiness: Array<{ careerId: string; title: string; learners: number; avgReadiness: number }>;
      catalogTotals: { skills: number; careers: number; courses: number };
    }>('/api/admin/skill-analytics'),
  adminListAssessments: () =>
    request<{
      assessments: Array<
        AdminAssessment & {
          assignedCount: number;
          pendingCount: number;
          underReviewCount: number;
          evaluatedCount: number;
        }
      >;
    }>('/api/admin/assessments'),
  adminSaveAssessment: (payload: Partial<AdminAssessment> & { title: string; skillIds: string[]; questions: AdminAssessment['questions'] }) =>
    request<{ assessment: AdminAssessment; created: boolean }>(
      payload.id ? `/api/admin/assessments/${encodeURIComponent(payload.id)}` : '/api/admin/assessments',
      {
        method: payload.id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      },
    ),
  adminAssignAssessment: (
    assessmentId: string,
    payload: {
      targetMode: 'individual' | 'users' | 'department' | 'career' | 'all_students';
      userIds?: string[];
      department?: string;
      careerGoalId?: string;
      startDate?: string;
      dueDate?: string;
      priority?: 'Low' | 'Normal' | 'High' | 'Urgent';
      instructions?: string;
      maxAttempts?: number;
      notifyImmediately?: boolean;
    },
  ) =>
    request<{ assignments: AssessmentAssignment[] }>(
      `/api/admin/assessments/${encodeURIComponent(assessmentId)}/assign`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  adminListAssignments: (assessmentId?: string) => {
    const qs = assessmentId ? `?assessmentId=${encodeURIComponent(assessmentId)}` : '';
    return request<{ assignments: AssessmentAssignment[] }>(`/api/admin/assignments${qs}`);
  },
  adminAssignmentAction: (
    assignmentId: string,
    payload: {
      action: 'extend_deadline' | 'reopen_attempt' | 'cancel' | 'send_reminder';
      newDueDate?: string;
      reason?: string;
      extraAttempts?: number;
    },
  ) =>
    request<{ assignment: AssessmentAssignment }>(
      `/api/admin/assignments/${encodeURIComponent(assignmentId)}/action`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  adminListSubmissions: (params?: { status?: string; assessmentId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.assessmentId) qs.set('assessmentId', params.assessmentId);
    return request<{ submissions: AssessmentSubmission[] }>(`/api/admin/submissions?${qs.toString()}`);
  },
  adminEvaluateSubmission: (
    submissionId: string,
    payload: {
      questionScores: Array<{ questionId: string; awardedMarks: number; reviewerComment?: string }>;
      feedback?: string;
    },
  ) =>
    request<{ submission: AssessmentSubmission }>(
      `/api/admin/submissions/${encodeURIComponent(submissionId)}/evaluate`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  adminListInterventions: () =>
    request<{ interventions: LearningIntervention[] }>('/api/admin/interventions'),
  adminCreateIntervention: (payload: {
    userId: string;
    reason: string;
    targetNote?: string;
    recommendedCourseIds?: string[];
    prerequisiteSkillIds?: string[];
    reassessmentId?: string;
    followUpDate?: string;
  }) =>
    request<{ intervention: LearningIntervention }>('/api/admin/interventions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdateInterventionStatus: (
    interventionId: string,
    status: LearningIntervention['status'],
  ) =>
    request<{ intervention: LearningIntervention }>(
      `/api/admin/interventions/${encodeURIComponent(interventionId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
    ),
  adminListNotifications: () =>
    request<{ notifications: PlatformNotification[] }>('/api/admin/notifications'),
  adminSendNotification: (payload: {
    recipientUserIds?: string[];
    targetAllStudents?: boolean;
    type?: PlatformNotification['type'];
    title: string;
    message: string;
    channel?: 'in_app' | 'email';
    link?: string;
  }) =>
    request<{ sentCount: number; notifications: PlatformNotification[]; emailProviderNotice?: string }>(
      '/api/admin/notifications',
      { method: 'POST', body: JSON.stringify(payload) },
    ),
  adminListOrganisations: () =>
    request<{ organisations: Organisation[] }>('/api/admin/organisations'),
  adminSaveOrganisation: (payload: {
    id?: string;
    name: string;
    domain: string;
    description?: string;
    adminUserId?: string;
  }) =>
    request<{ organisation: Organisation }>(
      payload.id ? `/api/admin/organisations/${encodeURIComponent(payload.id)}` : '/api/admin/organisations',
      {
        method: payload.id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      },
    ),
  adminGetReport: (type: 'users' | 'assessments' | 'skills' | 'interventions' | 'activity') =>
    request<{ title: string; headers: string[]; rows: Array<Array<string | number>>; generatedAt: string }>(
      `/api/admin/reports/${type}`,
    ),
  adminDownloadReportCsv: async (
    type: 'users' | 'assessments' | 'skills' | 'interventions' | 'activity',
  ) => {
    const token = getAuthToken();
    const res = await fetch(`/api/admin/reports/${type}?format=csv`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Failed to export CSV report.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `skillpath-${type}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },
  adminGetPermissions: () =>
    request<{ matrix: Record<UserRole, string[]> }>('/api/admin/permissions'),
  adminAddCourse: (payload: {
    title: string;
    provider: string;
    domain: string;
    careerIds?: string[];
    description: string;
    skillsCovered: string[];
    tags: string[];
    difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
    durationHours: number;
    language?: string;
    cost?: string;
    url?: string | null;
  }) =>
    request<{ course: CourseResource }>('/api/admin/courses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminSaveSkill: (payload: {
    id?: string;
    name: string;
    domain: string;
    category: string;
    description: string;
    sourceDataset?: string;
    aliases?: string[];
    relatedOccupations?: string[];
  }) =>
    request<{ skill: Skill }>('/api/admin/skills', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminSaveCareer: (payload: {
    id?: string;
    title: string;
    domain: string;
    level?: string;
    industry?: string;
    description: string;
    requiredSkills: Array<{
      skillId: string;
      requiredLevel: number;
      weight: number;
      requirementType?: RequirementImportance;
    }>;
  }) =>
    request<{ career: CareerGoal }>('/api/admin/careers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminGetAuditLogs: (params?: { action?: string; resourceType?: string }) => {
    const qs = new URLSearchParams();
    if (params?.action) qs.set('action', params.action);
    if (params?.resourceType) qs.set('resourceType', params.resourceType);
    return request<{ auditLogs: AuditLogEntry[]; logs: ActivityLogEntry[] }>(
      `/api/admin/audit-logs?${qs.toString()}`,
    );
  },

  // Learner Assigned Assessments & Platform Notifications
  getMyAssignedAssessments: () =>
    request<{ assignedAssessments: AssignedAssessmentForLearner[] }>('/api/me/assigned-assessments'),
  startAssignedAssessment: (assignmentId: string) =>
    request<{ assignment: AssessmentAssignment }>(
      `/api/me/assigned-assessments/${encodeURIComponent(assignmentId)}/start`,
      { method: 'POST' },
    ),
  submitAssignedAssessment: (
    assignmentId: string,
    answers: Array<{
      questionId: string;
      selectedIndex?: number;
      selectedIndices?: number[];
      answerText?: string;
    }>,
  ) =>
    request<{ submission: AssessmentSubmission; assignment: AssessmentAssignment }>(
      `/api/me/assigned-assessments/${encodeURIComponent(assignmentId)}/submit`,
      { method: 'POST', body: JSON.stringify({ answers }) },
    ),
  getMyNotifications: () =>
    request<{ notifications: PlatformNotification[]; unreadCount: number }>('/api/me/notifications'),
  markMyNotificationRead: (id: string) =>
    request<{ notification: PlatformNotification }>(
      `/api/me/notifications/${encodeURIComponent(id)}/read`,
      { method: 'POST' },
    ),
  markAllMyNotificationsRead: () =>
    request<{ success: boolean }>('/api/me/notifications/read-all', { method: 'POST' }),
  getMyInterventions: () =>
    request<{ interventions: LearningIntervention[] }>('/api/me/interventions'),

  // Member 1
  getSkills: (params?: { domain?: string; category?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.domain) qs.set('domain', params.domain);
    if (params?.category) qs.set('category', params.category);
    if (params?.search) qs.set('search', params.search);
    return request<{ skills: Skill[] }>(`/api/skills?${qs.toString()}`);
  },
  getSkillDetail: (skillId: string) =>
    request<{
      skill: Skill;
      approvedPrerequisites: Skill[];
      approvedDependents: Skill[];
      pendingRelationships: SkillRelationship[];
    }>(`/api/skills/${encodeURIComponent(skillId)}`),
  extractSkills: (text: string) =>
    request<{ inputLength: number; matches: ExtractionMatch[]; uniqueSkillsCount: number }>(
      '/api/skills/extract',
      { method: 'POST', body: JSON.stringify({ text }) },
    ),
  getGraph: (domain?: string) => {
    const qs = domain ? `?domain=${encodeURIComponent(domain)}` : '';
    return request<GraphPayload>(`/api/graph${qs}`);
  },
  updateRelationshipStatus: (id: string, status: 'approved' | 'pending' | 'rejected') =>
    request(`/api/graph/relationships/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  proposeRelationship: (payload: { sourceId: string; targetId: string; evidence: string }) =>
    request('/api/graph/relationships', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Member 2
  getCareers: () =>
    request<{ careers: CareerGoal[]; proficiencyScale: ProficiencyScaleEntry[] }>('/api/careers'),
  compareCareers: (careerA: string, careerB: string, learnerId?: string) => {
    const qs = new URLSearchParams({ careerA, careerB });
    if (learnerId) qs.set('learnerId', learnerId);
    return request<CareerComparisonResult>(`/api/careers/compare?${qs.toString()}`);
  },
  getLearners: () => request<{ learners: LearnerProfile[] }>('/api/learners'),
  createLearner: (payload: {
    name: string;
    email?: string;
    educationLevel: string;
    institution?: string;
    department?: string;
    academicYear?: string;
    careerLevel?: string;
    shortTermGoal?: string;
    longTermGoal?: string;
    preferredIndustry?: string;
    interests: string[];
    careerGoalId: string;
    customTargetRole?: string;
    preferredLearningStyle: string;
    preferredLanguage?: string;
    learningPreferences?: string;
    learningPace?: 'Relaxed' | 'Balanced' | 'Intensive';
    weeklyScheduleDays?: string[];
    targetCompletionDate?: string;
    certificationsSummary?: string;
    projectsSummary?: string;
    hoursPerWeek: number;
    targetWeeks: number;
    skills: Array<{
      skillId: string;
      selfAssessedLevel: number;
      evidenceSource?: SkillEvidenceStatus;
      evidenceNote?: string;
      projectUrlOrSummary?: string;
      certificateTitle?: string;
    }>;
  }) =>
    request<{ learner: LearnerProfile }>('/api/learners', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateLearner: (
    learnerId: string,
    payload: Partial<{
      name: string;
      email: string;
      avatarColor: string;
      educationLevel: string;
      institution: string;
      department: string;
      academicYear: string;
      careerLevel: string;
      shortTermGoal: string;
      longTermGoal: string;
      preferredIndustry: string;
      interests: string[];
      careerGoalId: string;
      customTargetRole: string;
      preferredLearningStyle: string;
      preferredLanguage: string;
      learningPreferences: string;
      learningPace: 'Relaxed' | 'Balanced' | 'Intensive';
      weeklyScheduleDays: string[];
      targetCompletionDate: string;
      certificationsSummary: string;
      projectsSummary: string;
      hoursPerWeek: number;
      targetWeeks: number;
      skills: Array<{
        skillId: string;
        selfAssessedLevel: number;
        evidenceSource?: SkillEvidenceStatus;
        evidenceNote?: string;
        projectUrlOrSummary?: string;
        certificateTitle?: string;
      }>;
    }>,
  ) =>
    request<{ learner: LearnerProfile }>(`/api/learners/${encodeURIComponent(learnerId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getAssessmentQuestions: (params?: {
    careerGoalId?: string;
    skillId?: string;
    skillIds?: string[];
    learnerId?: string;
    unassessedOnly?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.careerGoalId) qs.set('careerGoalId', params.careerGoalId);
    if (params?.skillId) qs.set('skillId', params.skillId);
    if (params?.skillIds && params.skillIds.length > 0) qs.set('skillIds', params.skillIds.join(','));
    if (params?.learnerId) qs.set('learnerId', params.learnerId);
    if (params?.unassessedOnly) qs.set('unassessedOnly', 'true');
    return request<{ questions: AssessmentQuestionPublic[] }>(
      `/api/assessment/questions?${qs.toString()}`,
    );
  },
  submitAssessment: (payload: {
    learnerId: string;
    answers: Array<{
      questionId: string;
      selectedIndex?: number;
      selectedIndices?: number[];
      answerText?: string;
    }>;
  }) =>
    request<{
      learner: LearnerProfile;
      results: Array<{
        questionId: string;
        skillId: string;
        questionType: string;
        isCorrect: boolean;
        selectedIndex: number;
        correctIndex: number;
        explanation: string;
      }>;
      skillUpdates: Array<{
        skillId: string;
        skillName: string;
        previousLevel: number;
        assessedLevel: number;
        newEffectiveLevel: number;
        rubricNote: string;
      }>;
      totalCorrect: number;
      totalQuestions: number;
      readinessBefore: number;
      readinessAfter: number;
      attempt: AssessmentAttempt;
    }>('/api/assessment', { method: 'POST', body: JSON.stringify(payload) }),
  getSkillGaps: (learnerId: string) =>
    request<SkillGapReport>(`/api/learners/${encodeURIComponent(learnerId)}/skill-gaps`),

  toggleBookmark: (learnerId: string, courseId: string) =>
    request<{ learner: LearnerProfile; bookmarked: boolean; bookmarkedCourseIds: string[] }>(
      `/api/learners/${encodeURIComponent(learnerId)}/bookmarks/toggle`,
      { method: 'POST', body: JSON.stringify({ courseId }) },
    ),
  updateLearningGoals: (
    learnerId: string,
    payload: { skillsPerWeek: number; hoursPerWeek: number },
  ) =>
    request<{ learner: LearnerProfile }>(
      `/api/learners/${encodeURIComponent(learnerId)}/goals`,
      { method: 'PUT', body: JSON.stringify(payload) },
    ),
  addStudyLog: (
    learnerId: string,
    payload: { hours: number; skillId?: string; note?: string },
  ) =>
    request<{ learner: LearnerProfile; entry: StudyLogEntry }>(
      `/api/learners/${encodeURIComponent(learnerId)}/study-logs`,
      { method: 'POST', body: JSON.stringify(payload) },
    ),

  // Member 3
  getLearningPath: (learnerId: string) =>
    request<LearningPathResult>(`/api/learners/${encodeURIComponent(learnerId)}/learning-path`),
  generateLearningPath: (
    learnerId: string,
    options?: {
      overrideCareerId?: string;
      previousStageIds?: string[];
      requireCompleteProfile?: boolean;
    },
  ) =>
    request<LearningPathResult>('/api/learning-path/generate', {
      method: 'POST',
      body: JSON.stringify({ learnerId, ...(options || {}) }),
    }),
  getRecommendations: (params?: {
    query?: string;
    skillId?: string;
    careerGoalId?: string;
    preferredLanguage?: string;
    difficulty?: string;
    learnerLevel?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.query) qs.set('query', params.query);
    if (params?.skillId) qs.set('skillId', params.skillId);
    if (params?.careerGoalId) qs.set('careerGoalId', params.careerGoalId);
    if (params?.preferredLanguage) qs.set('preferredLanguage', params.preferredLanguage);
    if (params?.difficulty) qs.set('difficulty', params.difficulty);
    if (params?.learnerLevel !== undefined) qs.set('learnerLevel', String(params.learnerLevel));
    if (params?.limit !== undefined) qs.set('limit', String(params.limit));
    return request<{ recommendations: CourseRecommendation[] }>(
      `/api/recommendations?${qs.toString()}`,
    );
  },
  updateProgress: (payload: {
    learnerId: string;
    skillId: string;
    status: StageProgressStatus;
  }) =>
    request<{ learner: LearnerProfile; roadmap: LearningPathResult }>('/api/progress', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // LMS & Gamification
  getLmsWorkspace: (learnerId: string) =>
    request<LmsWorkspace>(`/api/lms/workspace/${encodeURIComponent(learnerId)}`),
  enrollLmsCourse: (payload: { learnerId: string; courseId: string }) =>
    request<{ course: { id: string; title: string }; workspace: LmsWorkspace }>('/api/lms/enroll', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  completeLmsLesson: (payload: {
    learnerId: string;
    courseId: string;
    lessonId: string;
    checkAnswerIndex?: number;
  }) =>
    request<{
      lessonTitle: string;
      awardedXp: number;
      workspace: LmsWorkspace;
    }>('/api/lms/lessons/complete', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitLmsAssignment: (
    assignmentId: string,
    payload: { learnerId: string; submissionText: string },
  ) =>
    request<{
      submission: {
        assignmentId: string;
        submissionText: string;
        submittedAt: string;
        score: number;
        matchedConcepts: string[];
        missingConcepts: string[];
        feedback: string;
      };
      awardedXp: number;
      workspace: LmsWorkspace;
    }>(`/api/lms/assignments/${encodeURIComponent(assignmentId)}/submit`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitDailyChallenge: (payload: {
    learnerId: string;
    challengeId?: string;
    answers: Array<{ questionId: string; selectedIndex: number }>;
  }) =>
    request<{
      passed: boolean;
      correctCount: number;
      totalQuestions: number;
      awardedXp: number;
      graded: Array<{
        questionId: string;
        isCorrect: boolean;
        selectedIndex: number;
        correctIndex: number;
        explanation: string;
      }>;
      workspace: LmsWorkspace;
    }>('/api/lms/daily-challenge/submit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateWeeklyGoal: (payload: { learnerId: string; weeklyGoalLessons: number }) =>
    request<LmsWorkspace>('/api/lms/weekly-goal', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  markSessionAttended: (sessionId: string, learnerId: string) =>
    request<{ awardedXp: number; workspace: LmsWorkspace }>(
      `/api/lms/sessions/${encodeURIComponent(sessionId)}/attend`,
      {
        method: 'POST',
        body: JSON.stringify({ learnerId }),
      },
    ),

  // Placement Preparation
  getPlacementWorkspace: (learnerId: string) =>
    request<PlacementWorkspace>(`/api/placement/workspace/${encodeURIComponent(learnerId)}`),
  submitAptitudeTest: (payload: {
    learnerId: string;
    answers: Array<{ questionId: string; selectedIndex: number }>;
  }) =>
    request<{
      correct: number;
      total: number;
      scorePercent: number;
      awardedXp: number;
      results: Array<{
        questionId: string;
        topic: string;
        isCorrect: boolean;
        selectedIndex: number;
        correctIndex: number;
        explanation: string;
      }>;
      attempt: PlacementAttemptSummary;
      lmsWorkspace: LmsWorkspace;
    }>('/api/placement/aptitude/submit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitTechnicalRound: (payload: {
    learnerId: string;
    roundId: string;
    answers: Array<{ questionId: string; selectedIndex: number }>;
  }) =>
    request<{
      roundTitle: string;
      correct: number;
      total: number;
      scorePercent: number;
      awardedXp: number;
      results: Array<{
        questionId: string;
        skillId: string;
        isCorrect: boolean;
        selectedIndex: number;
        correctIndex: number;
        explanation: string;
      }>;
      attempt: PlacementAttemptSummary;
      lmsWorkspace: LmsWorkspace;
    }>('/api/placement/technical/submit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitMockInterview: (payload: {
    learnerId: string;
    interviewId: string;
    responseText: string;
  }) =>
    request<{
      interviewId: string;
      title: string;
      scorePercent: number;
      awardedXp: number;
      matchedKeywords: string[];
      missingKeywords: string[];
      rubricPoints: string[];
      modelAnswer: string;
      attempt: PlacementAttemptSummary;
      lmsWorkspace: LmsWorkspace;
    }>('/api/placement/mock-interview/submit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Dedicated Admin Authentication, MFA & Security Centre
  adminAuthStatus: () => request<AdminAuthStatus>('/api/admin/auth/status'),
  adminSetup: (payload: {
    bootstrapSecret: string;
    email: string;
    displayName: string;
    password: string;
  }) =>
    request<{ user: PublicUser }>('/api/admin/auth/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminLogin: (payload: { email: string; password: string }) =>
    request<{
      user: PublicUser;
      mfaRequired?: boolean;
      mfaChallengeToken?: string;
      mfaSetupRequired?: boolean;
      mustChangePassword?: boolean;
      csrfToken?: string;
    }>('/api/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminVerifyMfa: (payload: { challengeToken: string; code: string }) =>
    request<{
      user: PublicUser;
      usedRecoveryCode?: boolean;
      mustChangePassword?: boolean;
      csrfToken?: string;
    }>('/api/admin/auth/mfa/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminChangePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<{ success: boolean; user: PublicUser }>('/api/admin/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminLogout: () =>
    request<{ success: boolean }>('/api/admin/auth/logout', { method: 'POST' }),
  adminLogoutAll: () =>
    request<{ success: boolean; revokedCount: number }>('/api/admin/auth/logout-all', {
      method: 'POST',
    }),
  adminStartMfa: () =>
    request<{ secret: string; otpAuthUri: string }>('/api/admin/security/mfa/start', {
      method: 'POST',
    }),
  adminConfirmMfa: (code: string) =>
    request<{ recoveryCodes: string[]; user: PublicUser }>('/api/admin/security/mfa/confirm', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
  adminStepUp: (payload: { password?: string; mfaCode?: string }) =>
    request<{ stepUpToken: string }>('/api/admin/security/step-up', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminGetSecurityOverview: () =>
    request<AdminSecurityOverview>('/api/admin/security/overview'),
  adminCreateAdmin: (payload: {
    email: string;
    displayName: string;
    role: UserRole;
    password: string;
    department?: string;
    verification: StepUpVerificationPayload;
  }) =>
    request<{ user: PublicUser }>('/api/admin/security/admins', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminSuspendAdmin: (
    userId: string,
    payload: { status: 'active' | 'suspended'; verification: StepUpVerificationPayload },
  ) =>
    request<{ success: boolean; status: string }>(
      `/api/admin/security/admins/${encodeURIComponent(userId)}/suspend`,
      { method: 'POST', body: JSON.stringify(payload) },
    ),
  adminRevokeRecovery: (userId: string, verification: StepUpVerificationPayload) =>
    request<{ success: boolean }>(
      `/api/admin/security/admins/${encodeURIComponent(userId)}/revoke-recovery`,
      { method: 'POST', body: JSON.stringify({ verification }) },
    ),
  adminRequireReset: (userId: string, verification: StepUpVerificationPayload) =>
    request<{ success: boolean }>(
      `/api/admin/security/admins/${encodeURIComponent(userId)}/require-reset`,
      { method: 'POST', body: JSON.stringify({ verification }) },
    ),
  adminRevokeSession: (sessionId: string) =>
    request<{ success: boolean }>(
      `/api/admin/security/sessions/${encodeURIComponent(sessionId)}/revoke`,
      { method: 'POST' },
    ),
  adminUpdateSecurityPolicy: (
    policy: Partial<SystemSecurityConfig>,
    verification: StepUpVerificationPayload,
  ) =>
    request<{ config: SystemSecurityConfig }>('/api/admin/security/policy', {
      method: 'PUT',
      body: JSON.stringify({ policy, verification }),
    }),
  adminGetContentReports: () =>
    request<{ reports: ContentIssueReport[] }>('/api/admin/content-reports'),
  adminResolveContentReport: (id: string, status: 'open' | 'resolved') =>
    request<{ report: ContentIssueReport }>(
      `/api/admin/content-reports/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
    ),

  // Advanced Learner Hub APIs
  getMeHome: () => request<LearnerHomeStatsResponse>('/api/me/home'),
  trackLessonAccess: (courseId: string, lessonId: string) =>
    request<{ lastAccessedCourseId: string; lastAccessedLessonId: string; lastAccessedAt: string }>(
      '/api/me/lessons/access',
      { method: 'POST', body: JSON.stringify({ courseId, lessonId }) },
    ),
  toggleLessonBookmark: (lessonId: string) =>
    request<{ bookmarkedLessonIds: string[] }>('/api/me/lessons/bookmark', {
      method: 'POST',
      body: JSON.stringify({ lessonId }),
    }),
  toggleSkillBookmark: (skillId: string) =>
    request<{ bookmarkedSkillIds: string[] }>('/api/me/skills/bookmark', {
      method: 'POST',
      body: JSON.stringify({ skillId }),
    }),
  trackResourceView: (resourceId: string) =>
    request<{ recentlyViewedResourceIds: string[] }>('/api/me/resources/view', {
      method: 'POST',
      body: JSON.stringify({ resourceId }),
    }),
  reportLessonIssue: (payload: { courseId: string; lessonId: string; issue: string }) =>
    request<{ report: ContentIssueReport }>('/api/me/content-reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMyCertificates: () => request<{ certificates: CertificateRecord[] }>('/api/me/certificates'),
  issueCertificate: (courseId: string) =>
    request<{ certificate: CertificateRecord; alreadyIssued?: boolean }>(
      '/api/me/certificates/issue',
      { method: 'POST', body: JSON.stringify({ courseId }) },
    ),
  verifyCertificate: (code: string) =>
    request<{ valid: boolean; certificate: CertificateRecord }>(
      `/api/certificates/verify/${encodeURIComponent(code)}`,
    ),
  getMyUploads: (assignmentId?: string) => {
    const qs = assignmentId ? `?assignmentId=${encodeURIComponent(assignmentId)}` : '';
    return request<{ uploads: AssignmentUploadRecord[] }>(`/api/me/uploads${qs}`);
  },
  uploadAssignmentFile: (payload: {
    assignmentId: string;
    originalName: string;
    mimeType: string;
    base64Data: string;
  }) =>
    request<{ upload: AssignmentUploadRecord }>('/api/me/uploads', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteAssignmentUpload: (uploadId: string) =>
    request<{ success: boolean }>(`/api/me/uploads/${encodeURIComponent(uploadId)}`, {
      method: 'DELETE',
    }),
  downloadAssignmentUpload: async (uploadId: string, originalName: string): Promise<void> => {
    const token = getAuthToken();
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`/api/uploads/${encodeURIComponent(uploadId)}`, {
      method: 'GET',
      headers,
      credentials: 'include',
    });
    if (!res.ok) {
      let msg = 'Could not download attachment.';
      try {
        const err = (await res.json()) as { error?: string };
        if (err.error) msg = err.error;
      } catch {
        // Keep generic message
      }
      throw new Error(msg);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = originalName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  getMyCalendar: () => request<{ events: CalendarEvent[] }>('/api/me/calendar'),
  createCalendarEvent: (payload: {
    title: string;
    type?: CalendarEvent['type'];
    startDate: string;
    durationMinutes?: number;
    skillId?: string;
    courseId?: string;
    notes?: string;
    reminderEnabled?: boolean;
  }) =>
    request<{ event: CalendarEvent }>('/api/me/calendar', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateCalendarEvent: (
    eventId: string,
    patch: Partial<{
      title: string;
      startDate: string;
      durationMinutes: number;
      notes: string;
      completed: boolean;
      reminderEnabled: boolean;
    }>,
  ) =>
    request<{ event: CalendarEvent }>(`/api/me/calendar/${encodeURIComponent(eventId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteCalendarEvent: (eventId: string) =>
    request<{ success: boolean }>(`/api/me/calendar/${encodeURIComponent(eventId)}`, {
      method: 'DELETE',
    }),
  getMyPlanner: () => request<{ plan: StudyPlan }>('/api/me/planner'),
  saveMyPlanner: (payload: {
    weeklyHours?: number;
    preferredDays?: string[];
    preferredTime?: string;
    careerGoalId?: string;
    deadline?: string;
    priorities?: string[];
    regenerate?: boolean;
  }) =>
    request<{ plan: StudyPlan }>('/api/me/planner', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  togglePlannerSlot: (slotId: string) =>
    request<{ plan: StudyPlan }>(`/api/me/planner/slots/${encodeURIComponent(slotId)}/toggle`, {
      method: 'POST',
    }),
  getMyNotes: () => request<{ notes: LearnerNote[] }>('/api/me/notes'),
  saveMyNote: (payload: {
    id?: string;
    title: string;
    content: string;
    folder?: string;
    courseId?: string;
    lessonId?: string;
    skillId?: string;
  }) =>
    request<{ note: LearnerNote }>(
      payload.id ? `/api/me/notes/${encodeURIComponent(payload.id)}` : '/api/me/notes',
      {
        method: payload.id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      },
    ),
  deleteMyNote: (noteId: string) =>
    request<{ success: boolean }>(`/api/me/notes/${encodeURIComponent(noteId)}`, {
      method: 'DELETE',
    }),
  getTutorHistory: () =>
    request<{ history: TutorMessage[]; geminiConfigured: boolean }>('/api/me/tutor/history'),
  askTutor: (payload: { question: string; courseId?: string; lessonId?: string }) =>
    request<{ message: TutorMessage; history: TutorMessage[] }>('/api/me/tutor/ask', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  clearTutorHistory: () =>
    request<{ success: boolean }>('/api/me/tutor/history', { method: 'DELETE' }),
  updateNotificationPrefs: (prefs: Partial<NotificationPreferences>) =>
    request<{ notificationPreferences: NotificationPreferences }>(
      '/api/me/notification-preferences',
      { method: 'PUT', body: JSON.stringify(prefs) },
    ),
  exportMyData: () => request<Record<string, unknown>>('/api/me/export-data'),
  deleteMyAccount: (password: string) =>
    request<{ success: boolean }>('/api/me/delete-account', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
  getMySessions: () => request<{ sessions: ActiveSessionRow[] }>('/api/me/sessions'),
  revokeMySession: (sessionId: string) =>
    request<{ success: boolean }>(`/api/me/sessions/${encodeURIComponent(sessionId)}/revoke`, {
      method: 'POST',
    }),
};
