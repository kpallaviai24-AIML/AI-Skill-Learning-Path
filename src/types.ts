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

export type PageId =
  | 'auth'
  | 'landing'
  | 'dashboard'
  | 'my-learning'
  | 'my-courses'
  | 'learning-modules'
  | 'assignments'
  | 'quizzes'
  | 'assessment'
  | 'learning-resources'
  | 'join-session'
  | 'profile'
  | 'skills'
  | 'skill-analytics'
  | 'nlp'
  | 'graph'
  | 'competency-graph'
  | 'gaps'
  | 'career-studio'
  | 'roadmap'
  | 'courses'
  | 'learning-progress'
  | 'achievements'
  | 'placement-prep'
  | 'compare'
  | 'datasets'
  | 'algorithms'
  | 'member1'
  | 'member2'
  | 'member3'
  | 'notifications'
  | 'settings'
  | 'help'
  | 'reports'
  | 'demo'
  | 'admin'
  | 'assistant'
  | 'about';

export interface NotificationPreferences {
  inApp: boolean;
  email: boolean;
  assessmentReminders: boolean;
  deadlineAlerts: boolean;
  courseAnnouncements: boolean;
  roadmapUpdates: boolean;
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
  profileCompleted: boolean;
  mustChangePassword?: boolean;
  mfaEnabled?: boolean;
  notificationPreferences?: NotificationPreferences;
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

export interface GraphNode extends Skill {
  inDegree: number;
  outDegree: number;
  role: 'Foundational' | 'Intermediate' | 'Advanced' | 'Isolated';
}

export interface SkillRelationship {
  id: string;
  sourceId: string;
  targetId: string;
  status: 'approved' | 'pending' | 'rejected';
  evidence: string;
  sourceDataset: string;
  confidence: number;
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

export interface GraphPayload {
  nodes: GraphNode[];
  approvedEdges: SkillRelationship[];
  pendingEdges: SkillRelationship[];
  rejectedEdges: SkillRelationship[];
  analysis: GraphAnalysisResult;
}

export type SkillEvidenceStatus =
  | 'not_assessed'
  | 'self_reported'
  | 'quiz_assessed'
  | 'project_verified'
  | 'certificate_verified';

export type RequirementImportance = 'required' | 'recommended' | 'optional';

export type EvidenceLabel =
  | 'Quiz-assessed'
  | 'Project-verified'
  | 'Certificate-verified'
  | 'Self-reported'
  | 'Not assessed';

export interface CareerGoal {
  id: string;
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
}

export interface ProficiencyScaleEntry {
  level: number;
  label: string;
  description: string;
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
  status: 'Acquired' | 'Needs Improvement' | 'Missing' | 'Not Assessed';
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

export interface AssessmentQuestionPublic {
  id: string;
  skillId: string;
  difficultyLevel: number;
  questionType?: 'mcq' | 'multi_select' | 'true_false' | 'short_answer';
  prompt: string;
  options: string[];
}

export interface ModuleStatusEntry {
  module: string;
  responsibility: string;
  implementationState:
    | 'Implemented and tested'
    | 'Implemented but not fully tested'
    | 'Pending human review'
    | 'Planned but not implemented';
  details: string;
  sourceFiles: string[];
}

export interface ProjectOverview {
  provenanceNote: string;
  datasets: {
    skillsCount: number;
    approvedRelationshipsCount: number;
    pendingRelationshipsCount: number;
    careersCount: number;
    assessmentQuestionsCount: number;
    coursesCount: number;
  };
  algorithms: Array<{ module: string; name: string; summary: string }>;
  modules: ModuleStatusEntry[];
  limitations: string[];
  futureImprovements: string[];
}

export interface LiveTestResult {
  passed: boolean;
  exitCode: number;
  executedAt: string;
  command: string;
  rawOutput: string;
  summary: { total: number; passedCount: number; failedCount: number };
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

export interface DatasetDescriptor {
  id: string;
  name: string;
  filename: string;
  source: string;
  format: 'JSON';
  recordCount: number;
  columns: string[];
  processingStatus: string;
  qualityNote: string;
  usedIn: string;
  records: Array<Record<string, unknown>>;
}

export interface CareerComparisonResult {
  careerA: { id: string; title: string; domain: string };
  careerB: { id: string; title: string; domain: string };
  commonCount: number;
  uniqueToACount: number;
  uniqueToBCount: number;
  readinessA: number | null;
  readinessB: number | null;
  rows: Array<{
    skillId: string;
    skillName: string;
    category: string;
    requiredA: number | null;
    weightA: number | null;
    requiredB: number | null;
    weightB: number | null;
    currentLevel: number;
    overlap: boolean;
  }>;
}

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

export interface LmsCourseWithProgress {
  id: string;
  linkedCourseResourceId: string;
  title: string;
  code: string;
  instructor: string;
  category: string;
  domain?: string;
  targetCareerIds?: string[];
  recommendedForCareer?: boolean;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  description: string;
  skillsCovered: string[];
  skillNames: string[];
  modules: LmsModule[];
  enrolled: boolean;
  completedLessons: number;
  totalLessons: number;
  progressPercent: number;
  status: 'Available' | 'In Progress' | 'Completed';
  nextLesson: { id: string; title: string } | null;
}

export interface LmsAssignmentWithStatus {
  id: string;
  courseId: string;
  courseTitle: string;
  title: string;
  skillId: string;
  skillName: string;
  targetCareerIds?: string[];
  recommendedForCareer?: boolean;
  dueDate: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  xpReward: number;
  maxScore: number;
  instructions: string;
  expectedConcepts: string[];
  status: 'Pending' | 'Submitted';
  submission: {
    assignmentId: string;
    submissionText: string;
    submittedAt: string;
    score: number;
    matchedConcepts: string[];
    missingConcepts: string[];
    feedback: string;
  } | null;
}

export interface LmsSessionWithStatus {
  id: string;
  title: string;
  instructor: string;
  topic: string;
  skillId: string;
  skillName: string;
  targetCareerIds?: string[];
  recommendedForCareer?: boolean;
  scheduledAt: string;
  durationMinutes: number;
  mode: string;
  meetingUrl: string | null;
  sessionNotes: string;
  attended: boolean;
}

export interface LevelInfo {
  level: number;
  title: string;
  currentXp: number;
  levelMinXp: number;
  nextLevelXp: number;
  xpToNextLevel: number;
  progressPercent: number;
}

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  xpBadge: number;
  unlocked: boolean;
  progressText: string;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  xp: number;
  level: number;
  streakDays: number;
  isCurrentLearner: boolean;
  isSampleCohort: boolean;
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

export interface LmsWorkspace {
  learnerId: string;
  progress: {
    learnerId: string;
    xp: number;
    awardedXpKeys: string[];
    enrolledCourseIds: string[];
    completedLessonIds: string[];
    activeCourseId: string | null;
    weeklyGoalLessons: number;
    streakDays: number;
    longestStreak: number;
    streakStartedAt: string | null;
    activeDates: string[];
    attendedSessionIds: string[];
    completedDailyChallengeIds: string[];
    aptitudeAttempts: PlacementAttemptSummary[];
    technicalRoundAttempts: PlacementAttemptSummary[];
    mockInterviewAttempts: PlacementAttemptSummary[];
  };
  levelInfo: LevelInfo;
  activeCourse: LmsCourseWithProgress;
  courses: LmsCourseWithProgress[];
  assignments: LmsAssignmentWithStatus[];
  assignmentStats: { total: number; completed: number; pending: number };
  sessions: LmsSessionWithStatus[];
  dailyChallenge: {
    id: string;
    title: string;
    difficulty: string;
    xpReward: number;
    skillId: string;
    skillName: string;
    description: string;
    completed: boolean;
    questions: Array<{ id: string; prompt: string; options: string[] }>;
  };
  achievements: AchievementBadge[];
  leaderboard: LeaderboardEntry[];
}

export interface PlacementWorkspace {
  learnerId: string;
  careerGoalTitle: string;
  readinessScore: number;
  focusSkills: Array<{ skillId: string; skillName: string; status: string }>;
  aptitudeQuestions: Array<{
    id: string;
    topic: string;
    skillIds: string[];
    skillNames: string[];
    difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
    prompt: string;
    options: string[];
    recommendedForUser: boolean;
  }>;
  technicalRounds: Array<{
    id: string;
    title: string;
    difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
    durationMinutes: number;
    xpReward: number;
    recommendedForCareer: boolean;
    overlapCount: number;
    skillNames: string[];
    questions: Array<{
      id: string;
      skillId: string;
      skillName: string;
      prompt: string;
      options: string[];
    }>;
  }>;
  mockInterviews: Array<{
    id: string;
    title: string;
    skillId: string;
    skillName: string;
    difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
    xpReward: number;
    prompt: string;
    rubricPoints: string[];
    recommendedForCareer: boolean;
  }>;
  history: {
    aptitudeAttempts: PlacementAttemptSummary[];
    technicalRoundAttempts: PlacementAttemptSummary[];
    mockInterviewAttempts: PlacementAttemptSummary[];
  };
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
  difficulty: number;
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
  deadlineHistory?: Array<{
    previousDueDate?: string;
    newDueDate: string;
    reason: string;
    changedBy: string;
    changedAt: string;
  }>;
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
  memberCount?: number;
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

export interface AdminUserRow {
  id: string;
  displayName: string;
  email: string;
  role: UserRole;
  status: AccountStatus;
  organisationId?: string;
  organisationName?: string;
  department: string;
  educationLevel: string;
  careerGoalId: string;
  careerGoalTitle: string;
  readinessScore: number;
  enrolledCoursesCount: number;
  completedCoursesCount: number;
  pendingAssessmentsCount: number;
  completedAssessmentsCount: number;
  averageScorePercent: number | null;
  skillsCount: number;
  needsSupport: boolean;
  supportReasons: string[];
  isOnline: boolean;
  isDemo: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  lastActiveAt: string | null;
  learnerId: string;
}

export interface AdminOverviewData {
  dateRange: { label: string; start: string; end: string };
  kpis: {
    totalRegisteredUsers: number;
    activeUsers: number;
    onlineUsers: number;
    newRegistrations: number;
    inactiveUsers: number;
    totalEnrolledCourses: number;
    coursesInProgress: number;
    completedCourses: number;
    pendingAssessments: number;
    completedAssessments: number;
    averageAssessmentScore: number | null;
    usersRequiringSupport: number;
  };
  charts: {
    dailyActiveUsers: Array<{ date: string; active: number; registrations: number }>;
    assessmentCompletion: Array<{ name: string; count: number }>;
    scoreDistribution: Array<{ range: string; count: number }>;
    courseParticipation: Array<{ name: string; enrolled: number; completed: number }>;
    topSkillGaps: Array<{ skill: string; gapCount: number; avgLevel: number }>;
    popularSkillsAssessed: Array<{ skill: string; assessments: number }>;
  };
  learnersNeedingSupport: Array<{
    userId: string;
    learnerId: string;
    name: string;
    email: string;
    careerGoalTitle: string;
    readinessScore: number;
    reasons: string[];
    pendingAssessments: number;
  }>;
  incompleteAssessments: Array<{
    assignmentId: string;
    assessmentTitle: string;
    learnerName: string;
    status: AssignmentLifecycleStatus;
    dueDate?: string;
    priority: AssignmentPriority;
  }>;
  presenceNote: string;
}

export interface AssignedAssessmentForLearner {
  assignment: AssessmentAssignment;
  assessment: {
    id: string;
    title: string;
    description: string;
    skillIds: string[];
    skillNames: string[];
    difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
    passingScore: number;
    totalMarks: number;
    timeLimitMinutes: number;
    maxAttempts: number;
    instructions: string;
    showFeedbackImmediately: boolean;
    questions: Array<{
      id: string;
      format: AdminQuestionFormat;
      prompt: string;
      skillId: string;
      skillName: string;
      difficulty: number;
      marks: number;
      options?: string[];
      rubricGuide?: string;
    }>;
  };
  latestSubmission: AssessmentSubmission | null;
}

// Admin Security Centre Types
export interface SecurityEvent {
  id: string;
  eventType: string;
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

export interface AdminSecurityAccountRow {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: AccountStatus;
  isDemo: boolean;
  mfaEnabled: boolean;
  recoveryCodesRemaining: number;
  mustChangePassword: boolean;
  failedLoginAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  lastLoginIp: string | null;
  passwordChangedAt: string | null;
}

export interface ActiveSessionRow {
  id: string;
  userId?: string;
  userEmail?: string;
  userName?: string;
  role?: UserRole;
  isAdminSession: boolean;
  mfaVerified: boolean;
  ipAddress: string;
  userAgent: string;
  createdAt: string;
  lastActivityAt: string;
  expiresAt: string;
  isCurrent?: boolean;
}

export interface AdminSecurityOverview {
  config: SystemSecurityConfig;
  admins: AdminSecurityAccountRow[];
  activeSessions: ActiveSessionRow[];
  recentLogins: SecurityEvent[];
  failedAttempts: SecurityEvent[];
  alerts: SecurityEvent[];
  events: SecurityEvent[];
  auditLogs: AuditLogEntry[];
}

export interface StepUpVerificationPayload {
  password?: string;
  mfaCode?: string;
  stepUpToken?: string;
}

export interface AdminAuthStatus {
  needsSetup: boolean;
  bootstrapCompleted: boolean;
  bootstrapSecretConfigured: boolean;
  hasSuperAdmin: boolean;
  requireMfaForAllAdmins: boolean;
}

// Advanced Learner Hub Types
export interface LearnerHomeStatsResponse {
  stats: {
    enrolledCourses: number;
    activeCourses: number;
    completedCourses: number;
    pendingAssessments: number;
    completedAssessments: number;
    totalLearningHours: number;
    xp: number;
    streakDays: number;
    lastActivityAt: string | null;
  };
  courseSummaries: Array<{
    courseId: string;
    code: string;
    title: string;
    instructor: string;
    difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
    category: string;
    totalLessons: number;
    completedLessons: number;
    completionPercent: number;
    enrolled: boolean;
    lastAccessedAt: string | null;
    nextLessonId: string | null;
  }>;
  monthlyHours: Array<{ month: string; hours: number }>;
  bookmarkedLessonIds: string[];
  bookmarkedSkillIds: string[];
  bookmarkedResourceIds: string[];
  recentlyViewedResourceIds: string[];
  lastAccessedCourseId: string | null;
  lastAccessedLessonId: string | null;
}

export interface CalendarEvent {
  id: string;
  userId: string;
  learnerId: string;
  title: string;
  type: 'study_session' | 'assessment_deadline' | 'assignment_deadline' | 'lesson' | 'goal' | 'event';
  startDate: string;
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
