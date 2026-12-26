import fs from 'node:fs';
import path from 'node:path';
import type {
  ActivityLogEntry,
  AdminAssessment,
  AssessmentAssignment,
  AssessmentQuestion,
  AssessmentSubmission,
  AssignmentUploadRecord,
  AuditLogEntry,
  AuthSession,
  AuthUser,
  CalendarEvent,
  CareerGoal,
  CertificateRecord,
  ContentIssueReport,
  CourseResource,
  LearnerLmsProgress,
  LearnerNote,
  LearnerProfile,
  LearningIntervention,
  LmsCatalog,
  Organisation,
  PlacementCatalog,
  PlatformNotification,
  SecurityEvent,
  Skill,
  SkillRelationship,
  StudyPlan,
  SystemSecurityConfig,
  TutorMessage,
} from './types.ts';

const DEFAULT_DATA_DIR = path.resolve(process.cwd(), 'server/data');
const ENV_DATA_DIR = process.env.SKILLPATH_DATA_DIR
  ? path.resolve(process.cwd(), process.env.SKILLPATH_DATA_DIR)
  : process.env.DATA_DIR
    ? path.resolve(process.cwd(), process.env.DATA_DIR)
    : null;
const DATA_DIR =
  ENV_DATA_DIR && fs.existsSync(path.join(ENV_DATA_DIR, 'skills.json'))
    ? ENV_DATA_DIR
    : DEFAULT_DATA_DIR;

function readJson<T>(filename: string): T {
  const filePath = path.join(DATA_DIR, filename);
  const raw = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(raw) as T;
}

function readJsonOrDefault<T>(filename: string, fallback: T): T {
  const filePath = path.join(DATA_DIR, filename);
  if (!fs.existsSync(filePath)) return fallback;
  const raw = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(raw) as T;
}

function writeJson<T>(filename: string, data: T): void {
  const filePath = path.join(DATA_DIR, filename);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

export function getDataDir(): string {
  return DATA_DIR;
}

export function getSkills(): Skill[] {
  return readJson<Skill[]>('skills.json');
}

export function saveSkills(skills: Skill[]): void {
  writeJson('skills.json', skills);
}

export function getRelationships(): SkillRelationship[] {
  return readJson<SkillRelationship[]>('relationships.json');
}

export function saveRelationships(relationships: SkillRelationship[]): void {
  writeJson('relationships.json', relationships);
}

export function getCareers(): CareerGoal[] {
  return readJson<CareerGoal[]>('careers.json');
}

export function saveCareers(careers: CareerGoal[]): void {
  writeJson('careers.json', careers);
}

export function getAssessments(): AssessmentQuestion[] {
  return readJson<AssessmentQuestion[]>('assessments.json');
}

export function getCourses(): CourseResource[] {
  return readJson<CourseResource[]>('courses.json');
}

export function saveCourses(courses: CourseResource[]): void {
  writeJson('courses.json', courses);
}

export function getLearners(): LearnerProfile[] {
  return readJson<LearnerProfile[]>('learners.json');
}

export function saveLearners(learners: LearnerProfile[]): void {
  writeJson('learners.json', learners);
}

export function getUsers(): AuthUser[] {
  return readJson<AuthUser[]>('users.json');
}

export function saveUsers(users: AuthUser[]): void {
  writeJson('users.json', users);
}

export function getActivityLogs(): ActivityLogEntry[] {
  return readJsonOrDefault<ActivityLogEntry[]>('activity.json', []);
}

export function saveActivityLogs(logs: ActivityLogEntry[]): void {
  writeJson('activity.json', logs);
}

export function getLmsCatalog(): LmsCatalog {
  return readJson<LmsCatalog>('lms.json');
}

export function getLmsProgressList(): LearnerLmsProgress[] {
  return readJsonOrDefault<LearnerLmsProgress[]>('lms_progress.json', []);
}

export function saveLmsProgressList(list: LearnerLmsProgress[]): void {
  writeJson('lms_progress.json', list);
}

export function getPlacementCatalog(): PlacementCatalog {
  return readJson<PlacementCatalog>('placement.json');
}

export function getAdminAssessments(): AdminAssessment[] {
  return readJsonOrDefault<AdminAssessment[]>('admin_assessments.json', []);
}

export function saveAdminAssessments(items: AdminAssessment[]): void {
  writeJson('admin_assessments.json', items);
}

export function getAssessmentAssignments(): AssessmentAssignment[] {
  return readJsonOrDefault<AssessmentAssignment[]>('assessment_assignments.json', []);
}

export function saveAssessmentAssignments(items: AssessmentAssignment[]): void {
  writeJson('assessment_assignments.json', items);
}

export function getAssessmentSubmissions(): AssessmentSubmission[] {
  return readJsonOrDefault<AssessmentSubmission[]>('assessment_submissions.json', []);
}

export function saveAssessmentSubmissions(items: AssessmentSubmission[]): void {
  writeJson('assessment_submissions.json', items);
}

export function getInterventions(): LearningIntervention[] {
  return readJsonOrDefault<LearningIntervention[]>('interventions.json', []);
}

export function saveInterventions(items: LearningIntervention[]): void {
  writeJson('interventions.json', items);
}

export function getPlatformNotifications(): PlatformNotification[] {
  return readJsonOrDefault<PlatformNotification[]>('notifications.json', []);
}

export function savePlatformNotifications(items: PlatformNotification[]): void {
  writeJson('notifications.json', items);
}

export function getOrganisations(): Organisation[] {
  return readJsonOrDefault<Organisation[]>('organisations.json', []);
}

export function saveOrganisations(items: Organisation[]): void {
  writeJson('organisations.json', items);
}

export function getAuditLogs(): AuditLogEntry[] {
  return readJsonOrDefault<AuditLogEntry[]>('audit_logs.json', []);
}

export function saveAuditLogs(items: AuditLogEntry[]): void {
  writeJson('audit_logs.json', items);
}

export function getAuthSessions(): AuthSession[] {
  return readJsonOrDefault<AuthSession[]>('sessions.json', []);
}

export function saveAuthSessions(items: AuthSession[]): void {
  writeJson('sessions.json', items);
}

export function getSecurityEvents(): SecurityEvent[] {
  return readJsonOrDefault<SecurityEvent[]>('security_events.json', []);
}

export function saveSecurityEvents(items: SecurityEvent[]): void {
  writeJson('security_events.json', items);
}

export const DEFAULT_SECURITY_CONFIG: SystemSecurityConfig = {
  bootstrapCompleted: false,
  bootstrapCompletedAt: null,
  requireMfaForAllAdmins: false,
  adminIdleTimeoutMinutes: 30,
  adminSessionTtlHours: 8,
  maxFailedAttempts: 5,
  lockoutMinutes: 15,
};

export function getSystemSecurityConfig(): SystemSecurityConfig {
  return {
    ...DEFAULT_SECURITY_CONFIG,
    ...readJsonOrDefault<Partial<SystemSecurityConfig>>('system_security.json', {}),
  };
}

export function saveSystemSecurityConfig(config: SystemSecurityConfig): void {
  writeJson('system_security.json', config);
}

export function getCalendarEvents(): CalendarEvent[] {
  return readJsonOrDefault<CalendarEvent[]>('calendar_events.json', []);
}

export function saveCalendarEvents(items: CalendarEvent[]): void {
  writeJson('calendar_events.json', items);
}

export function getStudyPlans(): StudyPlan[] {
  return readJsonOrDefault<StudyPlan[]>('study_plans.json', []);
}

export function saveStudyPlans(items: StudyPlan[]): void {
  writeJson('study_plans.json', items);
}

export function getLearnerNotes(): LearnerNote[] {
  return readJsonOrDefault<LearnerNote[]>('learner_notes.json', []);
}

export function saveLearnerNotes(items: LearnerNote[]): void {
  writeJson('learner_notes.json', items);
}

export function getCertificates(): CertificateRecord[] {
  return readJsonOrDefault<CertificateRecord[]>('certificates.json', []);
}

export function saveCertificates(items: CertificateRecord[]): void {
  writeJson('certificates.json', items);
}

export function getTutorHistory(): TutorMessage[] {
  return readJsonOrDefault<TutorMessage[]>('tutor_history.json', []);
}

export function saveTutorHistory(items: TutorMessage[]): void {
  writeJson('tutor_history.json', items);
}

export function getContentReports(): ContentIssueReport[] {
  return readJsonOrDefault<ContentIssueReport[]>('content_reports.json', []);
}

export function saveContentReports(items: ContentIssueReport[]): void {
  writeJson('content_reports.json', items);
}

export function getAssignmentUploads(): AssignmentUploadRecord[] {
  return readJsonOrDefault<AssignmentUploadRecord[]>('assignment_uploads.json', []);
}

export function saveAssignmentUploads(items: AssignmentUploadRecord[]): void {
  writeJson('assignment_uploads.json', items);
}

