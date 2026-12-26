export type ProficiencyLevel = 1 | 2 | 3 | 4 | 5;
export type UserRole =
  | 'student'
  | 'professor'
  | 'admin'
  | 'super_admin'
  | 'platform_admin'
  | 'assessment_manager'
  | 'instructor'
  | 'org_admin';
export type AccountStatus = 'active' | 'suspended';
export type SkillEvidenceStatus =
  | 'not_assessed'
  | 'self_reported'
  | 'quiz_assessed'
  | 'project_verified'
  | 'certificate_verified';
export type RequirementImportance = 'required' | 'recommended' | 'optional';

export interface NotificationPreferences {
  inApp: boolean;
  email: boolean;
  assessmentReminders: boolean;
  deadlineAlerts: boolean;
  courseAnnouncements: boolean;
  roadmapUpdates: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  status?: AccountStatus;
  suspendedReason?: string;
  suspendedAt?: string;
  organisationId?: string;
  educationLevel?: string;
  department?: string;
  institution?: string;
  passwordHash: string;
  learnerId: string;
  isDemo: boolean;
  emailVerified?: boolean;
  mustChangePassword?: boolean;
  mfaEnabled?: boolean;
  mfaSecret?: string;
  mfaPendingSecret?: string;
  mfaRecoveryCodeHashes?: string[];
  failedLoginAttempts?: number;
  lockedUntil?: string | null;
  passwordChangedAt?: string;
  lastLoginIp?: string;
  notificationPreferences?: NotificationPreferences;
  createdAt: string;
  lastLoginAt?: string;
  lastActiveAt?: string;
}

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  status?: AccountStatus;
  suspendedReason?: string;
  suspendedAt?: string;
  organisationId?: string;
  educationLevel?: string;
  department?: string;
  institution?: string;
  learnerId: string;
  isDemo: boolean;
  emailVerified?: boolean;
  mustChangePassword?: boolean;
  mfaEnabled?: boolean;
  notificationPreferences?: NotificationPreferences;
  profileCompleted: boolean;
  createdAt?: string;
  lastLoginAt?: string;
  lastActiveAt?: string;
}

export interface Skill {
  id: string;
  name: string;
  domain: string;
  category: string;
  sourceDataset: string;
  description: string;
  aliases: string[];
  relatedOccupations: string[];
}

export type RelationshipStatus = 'approved' | 'pending' | 'rejected';

export interface SkillRelationship {
  id: string;
  sourceId: string;
  targetId: string;
  status: RelationshipStatus;
  evidence: string;
  sourceDataset: string;
  confidence: number;
}

export interface CareerRequiredSkill {
  skillId: string;
  requiredLevel: ProficiencyLevel;
  weight: number;
  requirementType?: RequirementImportance;
}

export interface CareerGoal {
  id: string;
  title: string;
  domain: string;
  level?: string;
  industry?: string;
  description: string;
  requiredSkills: CareerRequiredSkill[];
}

export interface LearnerSkillRecord {
  skillId: string;
  selfAssessedLevel: number;
  assessedLevel: number | null;
  effectiveLevel: number;
  evidenceSource?: SkillEvidenceStatus;
  evidenceNote?: string;
  projectUrlOrSummary?: string;
  certificateTitle?: string;
  verifiedBy?: string;
  lastAssessedAt: string | null;
}

export interface SkillScoreSnapshot {
  skillId: string;
  skillName: string;
  correct: number;
  total: number;
  scorePercent: number;
  assessedLevel: number;
  effectiveLevel: number;
}

export interface AssessmentAttempt {
  id: string;
  attemptedAt: string;
  careerGoalId?: string;
  careerGoalTitle?: string;
  totalQuestions: number;
  totalCorrect: number;
  scorePercent: number;
  readinessBefore?: number;
  readinessAfter?: number;
  skillsEvaluated: string[];
  skillScores?: SkillScoreSnapshot[];
  source?: 'self_diagnostic' | 'assigned_assessment';
  assignmentId?: string;
  assessmentTitle?: string;
  evaluatorName?: string;
  feedback?: string;
}

export interface WeeklyLearningGoal {
  skillsPerWeek: number;
  hoursPerWeek: number;
}

export interface StudyLogEntry {
  id: string;
  loggedAt: string;
  hours: number;
  skillId?: string;
  note?: string;
}

export type StageProgressStatus = 'Not started' | 'In progress' | 'Completed';

export interface LearnerProfile {
  id: string;
  userId?: string;
  name: string;
  email?: string;
  avatarColor?: string;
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
  profileCompleted?: boolean;
  skills: LearnerSkillRecord[];
  assessmentHistory?: AssessmentAttempt[];
  roadmapProgress: Record<string, StageProgressStatus>;
  completedSkillDates?: Record<string, string>;
  bookmarkedCourseIds?: string[];
  weeklyGoal?: WeeklyLearningGoal;
  weeklyStudyLogs?: StudyLogEntry[];
  updatedAt: string;
}

export type AssessmentQuestionType = 'mcq' | 'multi_select' | 'true_false' | 'short_answer';

export interface AssessmentQuestion {
  id: string;
  skillId: string;
  difficultyLevel: ProficiencyLevel;
  questionType?: AssessmentQuestionType;
  prompt: string;
  options: string[];
  correctIndex: number;
  correctIndices?: number[];
  acceptedKeywords?: string[];
  explanation: string;
}

export interface CourseResource {
  id: string;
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
  sourceDataset: string;
  datasetReference: string;
  url: string | null;
  verified?: boolean;
}

export interface ExtractionMatch {
  skillId: string;
  skillName: string;
  category: string;
  sourceDataset: string;
  matchedPhrase: string;
  matchType: 'exact' | 'alias' | 'phrase_overlap';
  confidence: number;
  startIndex: number;
  endIndex: number;
}

export interface GraphAnalysisResult {
  totalNodes: number;
  totalApprovedEdges: number;
  totalPendingEdges: number;
  foundationalSkills: Array<{ id: string; name: string; domain: string }>;
  advancedSkills: Array<{ id: string; name: string; domain: string }>;
  isolatedNodes: Array<{ id: string; name: string; domain: string }>;
  isValidDag: boolean;
  cycleDetected: boolean;
  cyclePath: string[];
  topologicalOrder: Array<{ id: string; name: string; domain: string }>;
  methodologyNote: string;
}

export type SkillGapStatus = 'Acquired' | 'Needs Improvement' | 'Missing' | 'Not Assessed';

export type EvidenceLabel =
  | 'Quiz-assessed'
  | 'Project-verified'
  | 'Certificate-verified'
  | 'Self-reported'
  | 'Not assessed';

export interface NextRecommendedAction {
  actionType: 'assess_first' | 'learn_prerequisite' | 'close_gap' | 'career_ready';
  title: string;
  reason: string;
  targetSkillIds: string[];
  targetSkillNames: string[];
  ctaLabel: string;
  ctaPage: 'assessment' | 'roadmap' | 'my-courses' | 'gaps';
}

export interface SkillGapItem {
  skillId: string;
  skillName: string;
  category: string;
  requirementType: RequirementImportance;
  requiredLevel: number;
  currentLevel: number;
  selfAssessedLevel: number;
  assessedLevel: number | null;
  evidenceLabel: EvidenceLabel;
  proficiencyGap: number;
  weight: number;
  weightedGap: number;
  explanation: string;
  nextStepAdvice: string;
  status: SkillGapStatus;
}

export interface SkillGapReport {
  learnerId: string;
  learnerName: string;
  careerGoalId: string;
  careerGoalTitle: string;
  careerDomain: string;
  totalRequiredSkills: number;
  acquiredCount: number;
  needsImprovementCount: number;
  missingCount: number;
  notAssessedCount: number;
  unverifiedCount: number;
  overallGapScore: number;
  maxPossibleGapScore: number;
  readinessScore: number;
  scoringFormula: string;
  nextRecommendedStep: NextRecommendedAction;
  items: SkillGapItem[];
}

export interface CourseRecommendation {
  course: CourseResource;
  relevanceScore: number;
  matchedTerms: string[];
  reason: string;
  datasetNotice: string;
}

export interface RoadmapStage {
  stageNumber: number;
  skillId: string;
  skillName: string;
  category: string;
  actionType: 'assess_first' | 'course_learning';
  requirementType: RequirementImportance;
  evidenceLabel: EvidenceLabel;
  currentLevel: number;
  requiredLevel: number;
  proficiencyGap: number;
  prerequisites: Array<{ id: string; name: string; met: boolean }>;
  unlocks?: Array<{ id: string; name: string }>;
  whySelected?: string;
  isPrerequisiteForTarget?: boolean;
  estimatedHours: number;
  estimatedWeeks: number;
  priority: 'High' | 'Medium' | 'Low';
  status: StageProgressStatus;
  reason: string;
  learningObjective: string;
  resourceNotice: string | null;
  recommendedCourses: CourseRecommendation[];
}

export interface AlgorithmSummary {
  totalTargetSkills: number;
  acquiredCount: number;
  gapOrUnassessedCount: number;
  addedPrerequisitesCount: number;
  dagEdgeCount: number;
  isValidDag: boolean;
  topologicalSequence: string[];
}

export interface LearningPathResult {
  learnerId: string;
  careerGoalId: string;
  careerGoalTitle: string;
  careerDomain: string;
  isValidTopologicalOrder: boolean;
  cycleWarning: string | null;
  totalEstimatedHours: number;
  totalEstimatedWeeks: number;
  completionPercentage: number;
  nextRecommendedStep: NextRecommendedAction;
  acquiredSkipped: Array<{
    skillId: string;
    skillName: string;
    currentLevel: number;
    requiredLevel: number;
    evidenceLabel: EvidenceLabel;
  }>;
  recalculationDiff?: {
    preservedCompletedCount: number;
    newlyAddedSkills: string[];
    newlyAcquiredSkills: string[];
    summary: string;
  };
  algorithmSummary?: AlgorithmSummary;
  stages: RoadmapStage[];
}

export interface AssistantCitation {
  section: string;
  sourceFile: string;
  excerpt: string;
}

export interface AssistantResponse {
  answer: string;
  grounded: boolean;
  citations: AssistantCitation[];
  suggestedQuestions: string[];
}

export interface ActivityLogEntry {
  id: string;
  userId: string;
  actorName: string;
  role: UserRole;
  action: string;
  details: string;
  eventType?: string;
  targetUserId?: string;
  metadata?: Record<string, unknown>;
  timestamp: string;
  readByUserIds?: string[];
}

// LMS, Gamification & Placement Preparation Types
export interface LmsLesson {
  id: string;
  title: string;
  durationMinutes: number;
  skillId: string;
  xpReward: number;
  summary: string;
  keyPoints: string[];
  checkQuestion: string;
  checkOptions: string[];
  checkCorrectIndex: number;
}

export interface LmsModule {
  id: string;
  title: string;
  lessons: LmsLesson[];
}

export interface LmsCourse {
  id: string;
  linkedCourseResourceId: string;
  title: string;
  code: string;
  instructor: string;
  category: string;
  domain?: string;
  targetCareerIds?: string[];
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  description: string;
  skillsCovered: string[];
  modules: LmsModule[];
}

export interface LmsAssignment {
  id: string;
  courseId: string;
  title: string;
  skillId: string;
  targetCareerIds?: string[];
  dueDate: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  xpReward: number;
  maxScore: number;
  instructions: string;
  expectedConcepts: string[];
}

export interface LmsSession {
  id: string;
  title: string;
  instructor: string;
  topic: string;
  skillId: string;
  targetCareerIds?: string[];
  scheduledAt: string;
  durationMinutes: number;
  mode: string;
  meetingUrl: string | null;
  sessionNotes: string;
}

export interface DailyChallengeQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface DailyChallenge {
  id: string;
  title: string;
  difficulty: string;
  xpReward: number;
  skillId: string;
  targetCareerIds?: string[];
  domain?: string;
  description: string;
  questions: DailyChallengeQuestion[];
}

export interface LmsCatalog {
  dailyChallenge: DailyChallenge;
  dailyChallenges?: DailyChallenge[];
  courses: LmsCourse[];
  assignments: LmsAssignment[];
  sessions: LmsSession[];
  sampleCohortLeaderboard: Array<{
    id: string;
    name: string;
    xp: number;
    level: number;
    streakDays: number;
    isSampleCohort: boolean;
  }>;
}

export interface AssignmentSubmissionRecord {
  assignmentId: string;
  submissionText: string;
  submittedAt: string;
  score: number;
  matchedConcepts: string[];
  missingConcepts: string[];
  feedback: string;
}

export interface AptitudeQuestion {
  id: string;
  topic: string;
  skillIds: string[];
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface TechnicalRoundQuestion {
  id: string;
  skillId: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface TechnicalRound {
  id: string;
  title: string;
  targetCareerIds: string[];
  skillIds: string[];
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  durationMinutes: number;
  xpReward: number;
  questions: TechnicalRoundQuestion[];
}

export interface MockInterviewPrompt {
  id: string;
  title: string;
  skillId: string;
  targetCareerIds: string[];
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  xpReward: number;
  prompt: string;
  expectedKeywords: string[];
  rubricPoints: string[];
  modelAnswer: string;
}

export interface PlacementCatalog {
  aptitudeQuestions: AptitudeQuestion[];
  technicalRounds: TechnicalRound[];
  mockInterviews: MockInterviewPrompt[];
}

export interface PlacementAttemptSummary {
  id: string;
  type: 'aptitude' | 'technical' | 'mock_interview';
  title: string;
  scorePercent: number;
  xpAwarded: number;
  completedAt: string;
  details: string;
}

export interface LearnerLmsProgress {
  learnerId: string;
  xp: number;
  awardedXpKeys: string[];
  enrolledCourseIds: string[];
  completedLessonIds: string[];
  activeCourseId: string | null;
  lastAccessedCourseId?: string | null;
  lastAccessedLessonId?: string | null;
  lastAccessedAt?: string | null;
  bookmarkedLessonIds?: string[];
  bookmarkedSkillIds?: string[];
  bookmarkedResourceIds?: string[];
  recentlyViewedResourceIds?: string[];
  lessonCompletedDates?: Record<string, string>;
  weeklyGoalLessons: number;
  streakDays: number;
  longestStreak: number;
  streakStartedAt: string | null;
  activeDates: string[];
  assignmentSubmissions: AssignmentSubmissionRecord[];
  attendedSessionIds: string[];
  completedDailyChallengeIds: string[];
  aptitudeAttempts: PlacementAttemptSummary[];
  technicalRoundAttempts: PlacementAttemptSummary[];
  mockInterviewAttempts: PlacementAttemptSummary[];
}

// Advanced Admin Control Centre Types
export type AdminQuestionFormat =
  | 'mcq'
  | 'multi_select'
  | 'true_false'
  | 'short_answer'
  | 'scenario'
  | 'practical'
  | 'project';

export interface AdminAssessmentQuestion {
  id: string;
  format: AdminQuestionFormat;
  prompt: string;
  skillId: string;
  difficulty: ProficiencyLevel;
  marks: number;
  options?: string[];
  correctIndex?: number;
  correctIndices?: number[];
  acceptedKeywords?: string[];
  rubricGuide?: string;
  explanation?: string;
}

export interface AdminAssessment {
  id: string;
  title: string;
  description: string;
  skillIds: string[];
  careerGoalId?: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  passingScore: number;
  totalMarks: number;
  timeLimitMinutes: number;
  maxAttempts: number;
  instructions: string;
  showFeedbackImmediately: boolean;
  startDate?: string;
  dueDate?: string;
  status: 'Draft' | 'Scheduled' | 'Active' | 'Archived';
  isReassessment?: boolean;
  questions: AdminAssessmentQuestion[];
  organisationId?: string;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type AssignmentLifecycleStatus =
  | 'Draft'
  | 'Scheduled'
  | 'Assigned'
  | 'In Progress'
  | 'Submitted'
  | 'Under Review'
  | 'Evaluated'
  | 'Passed'
  | 'Failed'
  | 'Expired'
  | 'Cancelled';

export type AssignmentPriority = 'Low' | 'Normal' | 'High' | 'Urgent';

export interface DeadlineHistoryEntry {
  previousDueDate?: string;
  newDueDate: string;
  reason: string;
  changedBy: string;
  changedAt: string;
}

export interface AssessmentAssignment {
  id: string;
  assessmentId: string;
  assessmentTitle: string;
  userId: string;
  learnerId: string;
  learnerName: string;
  learnerEmail: string;
  organisationId?: string;
  assignedByUserId: string;
  assignedByName: string;
  assignedAt: string;
  startDate?: string;
  dueDate?: string;
  priority: AssignmentPriority;
  instructions?: string;
  maxAttempts: number;
  attemptsUsed: number;
  passingScore: number;
  status: AssignmentLifecycleStatus;
  lastSubmissionId?: string;
  latestScorePercent?: number;
  cancelReason?: string;
  deadlineHistory?: DeadlineHistoryEntry[];
  updatedAt: string;
}

export interface SubmissionAnswerItem {
  questionId: string;
  selectedIndex?: number;
  selectedIndices?: number[];
  answerText?: string;
  autoGraded: boolean;
  awardedMarks: number;
  maxMarks: number;
  isCorrect?: boolean;
  reviewerComment?: string;
}

export interface SubmissionSkillImpact {
  skillId: string;
  skillName: string;
  previousLevel: number;
  assessedLevel: number;
  newEffectiveLevel: number;
  scorePercent: number;
  rubricNote: string;
}

export interface AssessmentSubmission {
  id: string;
  assignmentId: string;
  assessmentId: string;
  assessmentTitle: string;
  userId: string;
  learnerId: string;
  learnerName: string;
  organisationId?: string;
  attemptNumber: number;
  submittedAt: string;
  answers: SubmissionAnswerItem[];
  autoScoreMarks: number;
  manualScoreMarks: number;
  totalMarksEarned: number;
  totalMarksPossible: number;
  scorePercent: number;
  requiresManualReview: boolean;
  status: 'Submitted' | 'Under Review' | 'Evaluated' | 'Passed' | 'Failed';
  passed?: boolean;
  evaluatorUserId?: string;
  evaluatorName?: string;
  evaluatedAt?: string;
  feedback?: string;
  skillImpact?: SubmissionSkillImpact[];
  readinessBefore?: number;
  readinessAfter?: number;
  roadmapAdapted?: boolean;
  roadmapAdaptationSummary?: string;
}

export interface LearningIntervention {
  id: string;
  userId: string;
  learnerId: string;
  learnerName: string;
  organisationId?: string;
  reason: string;
  targetNote: string;
  recommendedCourseIds: string[];
  prerequisiteSkillIds: string[];
  reassessmentId?: string;
  followUpDate?: string;
  status: 'Active' | 'In Progress' | 'Resolved' | 'Dismissed';
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformNotification {
  id: string;
  recipientUserId: string;
  recipientName?: string;
  type:
    | 'assessment_assigned'
    | 'assessment_reminder'
    | 'assessment_evaluated'
    | 'course_assigned'
    | 'intervention_created'
    | 'announcement';
  title: string;
  message: string;
  link?: string;
  channel: 'in_app' | 'email';
  deliveryStatus: 'delivered' | 'not_configured' | 'failed';
  sentByUserId: string;
  sentByName: string;
  readAt?: string | null;
  createdAt: string;
}

export interface Organisation {
  id: string;
  name: string;
  domain: string;
  description: string;
  adminUserId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorUserId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  resourceType:
    | 'user'
    | 'assessment'
    | 'assignment'
    | 'submission'
    | 'course'
    | 'skill'
    | 'career'
    | 'intervention'
    | 'notification'
    | 'organisation'
    | 'settings';
  resourceId: string;
  targetUserId?: string;
  previousValue?: unknown;
  updatedValue?: unknown;
  reason?: string;
  timestamp: string;
}

// Security, Sessions & MFA Types
export interface AuthSession {
  id: string;
  userId: string;
  role: UserRole;
  isAdminSession: boolean;
  tokenHash: string;
  csrfToken: string;
  userAgent: string;
  ipAddress: string;
  mfaVerified: boolean;
  createdAt: string;
  lastActivityAt: string;
  expiresAt: string;
  idleTimeoutMinutes: number;
  revokedAt?: string | null;
  revokedBy?: string | null;
}

export interface SecurityEvent {
  id: string;
  eventType:
    | 'admin_login_success'
    | 'admin_login_failed'
    | 'account_locked'
    | 'mfa_enrolled'
    | 'mfa_verified'
    | 'mfa_failed'
    | 'mfa_reset'
    | 'recovery_codes_revoked'
    | 'password_changed'
    | 'password_reset_required'
    | 'session_revoked'
    | 'logout_all'
    | 'admin_created'
    | 'admin_suspended'
    | 'permission_changed'
    | 'security_policy_updated'
    | 'bootstrap_completed'
    | 'step_up_failed'
    | 'suspicious_activity';
  severity: 'info' | 'warning' | 'critical';
  actorUserId?: string;
  actorEmail?: string;
  actorName?: string;
  targetUserId?: string;
  ipAddress?: string;
  userAgent?: string;
  details: string;
  timestamp: string;
}

export interface SystemSecurityConfig {
  bootstrapCompleted: boolean;
  bootstrapCompletedAt?: string | null;
  requireMfaForAllAdmins: boolean;
  adminIdleTimeoutMinutes: number;
  adminSessionTtlHours: number;
  maxFailedAttempts: number;
  lockoutMinutes: number;
  updatedAt?: string;
}

// Advanced Learner Hub Types
export interface CalendarEvent {
  id: string;
  userId: string;
  learnerId: string;
  title: string;
  type: 'study_session' | 'assessment_deadline' | 'assignment_deadline' | 'lesson' | 'goal' | 'event';
  startDate: string; // ISO
  endDate?: string;
  durationMinutes: number;
  skillId?: string;
  courseId?: string;
  notes?: string;
  reminderEnabled: boolean;
  completed: boolean;
  isOfficial?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StudyPlanSlot {
  id: string;
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';
  title: string;
  skillId?: string;
  courseId?: string;
  durationMinutes: number;
  activityType: 'lesson' | 'practice' | 'assessment' | 'project' | 'review';
  completed: boolean;
}

export interface StudyPlan {
  learnerId: string;
  userId: string;
  weeklyHours: number;
  preferredDays: string[];
  preferredTime: string;
  careerGoalId: string;
  deadline?: string;
  priorities: string[];
  schedule: StudyPlanSlot[];
  adaptedReason: string;
  updatedAt: string;
}

export interface LearnerNote {
  id: string;
  userId: string;
  learnerId: string;
  title: string;
  content: string;
  folder: string;
  courseId?: string;
  lessonId?: string;
  skillId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CertificateRecord {
  id: string;
  certificateCode: string;
  userId: string;
  learnerId: string;
  learnerName: string;
  courseId: string;
  courseTitle: string;
  issuer: string;
  skillsCovered: string[];
  completedAt: string;
  verificationPath: string;
}

export interface TutorMessage {
  id: string;
  userId: string;
  learnerId: string;
  role: 'user' | 'assistant';
  text: string;
  courseId?: string;
  lessonId?: string;
  source: 'gemini' | 'knowledge_base';
  references?: string[];
  createdAt: string;
}

export interface ContentIssueReport {
  id: string;
  userId: string;
  learnerId: string;
  courseId: string;
  lessonId: string;
  issue: string;
  status: 'open' | 'resolved';
  createdAt: string;
}

export interface AssignmentUploadRecord {
  id: string;
  userId: string;
  learnerId: string;
  assignmentId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storageName: string;
  uploadedAt: string;
}



