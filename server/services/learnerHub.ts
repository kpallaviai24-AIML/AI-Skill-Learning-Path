import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  getAssessmentAssignments,
  getAssignmentUploads,
  getCalendarEvents,
  getCareers,
  getCertificates,
  getContentReports,
  getCourses,
  getLearnerNotes,
  getLearners,
  getLmsCatalog,
  getLmsProgressList,
  getSkills,
  getStudyPlans,
  getUsers,
  saveAssignmentUploads,
  saveCalendarEvents,
  saveCertificates,
  saveContentReports,
  saveLearnerNotes,
  saveLearners,
  saveLmsProgressList,
  saveStudyPlans,
  saveUsers,
} from '../store.ts';
import type {
  AssignmentUploadRecord,
  CalendarEvent,
  CertificateRecord,
  ContentIssueReport,
  LearnerNote,
  NotificationPreferences,
  StudyPlan,
  StudyPlanSlot,
} from '../types.ts';
import { createPlatformNotification } from './admin.ts';
import { getOrCreateLearnerProgress, saveSingleLearnerProgress } from './lms.ts';
import { generateLearningPath } from './member3.ts';
import { analyzeSkillGaps } from './member2.ts';
import { verifyPassword } from './auth.ts';
import { countActiveSuperAdmins, revokeAllSessionsForUser } from './security.ts';

const UPLOADS_DIR = path.resolve(process.cwd(), 'server/uploads');
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.docx',
  '.zip',
]);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
  'text/markdown',
  'text/x-markdown',
  'application/x-markdown',
  'text/csv',
  'text/x-csv',
  'application/vnd.ms-excel',
  'application/json',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/zip',
  'application/x-zip-compressed',
  'application/x-compressed',
]);

function ensureUploadsDir(): void {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

export function getLearnerHomeStats(userId: string, learnerId: string) {
  const catalog = getLmsCatalog();
  const progress = getOrCreateLearnerProgress(learnerId);
  const learner = getLearners().find((l) => l.id === learnerId) || null;
  const assignments = getAssessmentAssignments().filter(
    (a) => a.userId === userId || a.learnerId === learnerId,
  );
  const pendingAssessments = assignments.filter((a) =>
    ['Assigned', 'Scheduled', 'In Progress'].includes(a.status),
  ).length;
  const completedAssessments =
    (learner?.assessmentHistory?.length || 0) +
    assignments.filter((a) => ['Submitted', 'Under Review', 'Evaluated', 'Passed', 'Failed'].includes(a.status)).length;

  let enrolledCount = 0;
  let activeCount = 0;
  let completedCount = 0;
  const courseSummaries = catalog.courses.map((course) => {
    const lessons = course.modules.flatMap((m) => m.lessons);
    const done = lessons.filter((l) => progress.completedLessonIds.includes(l.id)).length;
    const pct = lessons.length > 0 ? Math.round((done / lessons.length) * 100) : 0;
    const enrolled = progress.enrolledCourseIds.includes(course.id);
    if (enrolled) {
      enrolledCount += 1;
      if (pct >= 100) completedCount += 1;
      else if (done > 0) activeCount += 1;
    }
    return {
      courseId: course.id,
      code: course.code,
      title: course.title,
      instructor: course.instructor,
      difficulty: course.difficulty,
      category: course.category,
      totalLessons: lessons.length,
      completedLessons: done,
      completionPercent: pct,
      enrolled,
      lastAccessedAt: progress.lastAccessedCourseId === course.id ? progress.lastAccessedAt || null : null,
      nextLessonId: lessons.find((l) => !progress.completedLessonIds.includes(l.id))?.id || lessons[0]?.id || null,
    };
  });

  const studyLogs = learner?.weeklyStudyLogs || [];
  const lessonMinutes = catalog.courses
    .flatMap((c) => c.modules.flatMap((m) => m.lessons))
    .filter((l) => progress.completedLessonIds.includes(l.id))
    .reduce((sum, l) => sum + (l.durationMinutes || 0), 0);
  const loggedHours = studyLogs.reduce((sum, entry) => sum + (Number(entry.hours) || 0), 0);
  const totalLearningHours = Number((loggedHours + lessonMinutes / 60).toFixed(1));

  // Real monthly learning hours across last 6 months from study logs + completed lessons dates
  const now = new Date();
  const monthlyHours: Array<{ month: string; hours: number }> = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', { month: 'short' });
    const logHrs = studyLogs
      .filter((s) => s.loggedAt.startsWith(key))
      .reduce((acc, s) => acc + (Number(s.hours) || 0), 0);
    monthlyHours.push({ month: label, hours: Number(logHrs.toFixed(1)) });
  }

  return {
    stats: {
      enrolledCourses: enrolledCount,
      activeCourses: activeCount,
      completedCourses: completedCount,
      pendingAssessments,
      completedAssessments,
      totalLearningHours,
      xp: progress.xp,
      streakDays: progress.streakDays,
      lastActivityAt: progress.lastAccessedAt || learner?.updatedAt || null,
    },
    courseSummaries,
    monthlyHours,
    bookmarkedLessonIds: progress.bookmarkedLessonIds || [],
    bookmarkedSkillIds: progress.bookmarkedSkillIds || [],
    bookmarkedResourceIds: progress.bookmarkedResourceIds || [],
    recentlyViewedResourceIds: progress.recentlyViewedResourceIds || [],
    lastAccessedCourseId: progress.lastAccessedCourseId || null,
    lastAccessedLessonId: progress.lastAccessedLessonId || null,
  };
}

export function trackLessonAccess(learnerId: string, courseId: string, lessonId: string) {
  const progress = getOrCreateLearnerProgress(learnerId);
  const next = {
    ...progress,
    activeCourseId: courseId,
    lastAccessedCourseId: courseId,
    lastAccessedLessonId: lessonId,
    lastAccessedAt: new Date().toISOString(),
  };
  saveSingleLearnerProgress(next);
  return {
    lastAccessedCourseId: next.lastAccessedCourseId,
    lastAccessedLessonId: next.lastAccessedLessonId,
    lastAccessedAt: next.lastAccessedAt,
  };
}

export function toggleLessonBookmark(learnerId: string, lessonId: string): string[] {
  const progress = getOrCreateLearnerProgress(learnerId);
  const current = progress.bookmarkedLessonIds || [];
  const nextList = current.includes(lessonId)
    ? current.filter((id) => id !== lessonId)
    : [...current, lessonId];
  saveSingleLearnerProgress({ ...progress, bookmarkedLessonIds: nextList });
  return nextList;
}

export function toggleSkillBookmark(learnerId: string, skillId: string): string[] {
  const progress = getOrCreateLearnerProgress(learnerId);
  const current = progress.bookmarkedSkillIds || [];
  const nextList = current.includes(skillId)
    ? current.filter((id) => id !== skillId)
    : [...current, skillId];
  saveSingleLearnerProgress({ ...progress, bookmarkedSkillIds: nextList });
  return nextList;
}

export function trackResourceView(learnerId: string, resourceId: string): string[] {
  const progress = getOrCreateLearnerProgress(learnerId);
  const prev = (progress.recentlyViewedResourceIds || []).filter((id) => id !== resourceId);
  const next = [resourceId, ...prev].slice(0, 12);
  saveSingleLearnerProgress({ ...progress, recentlyViewedResourceIds: next });
  return next;
}

export function createContentReport(input: {
  userId: string;
  learnerId: string;
  courseId: string;
  lessonId: string;
  issue: string;
}): ContentIssueReport {
  const report: ContentIssueReport = {
    id: `rpt_${crypto.randomUUID().slice(0, 8)}`,
    userId: input.userId,
    learnerId: input.learnerId,
    courseId: input.courseId,
    lessonId: input.lessonId,
    issue: input.issue.trim().slice(0, 1000),
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  const all = getContentReports();
  all.unshift(report);
  saveContentReports(all);
  return report;
}

export function issueCertificateIfEligible(
  userId: string,
  learnerId: string,
  courseId: string,
): { certificate?: CertificateRecord; alreadyIssued?: boolean; error?: string; status?: number } {
  const catalog = getLmsCatalog();
  const course = catalog.courses.find((c) => c.id === courseId);
  if (!course) return { error: 'Course not found.', status: 404 };

  const allLessons = course.modules.flatMap((m) => m.lessons);
  const progress = getOrCreateLearnerProgress(learnerId);
  const completedCount = allLessons.filter((l) => progress.completedLessonIds.includes(l.id)).length;
  if (allLessons.length === 0 || completedCount < allLessons.length) {
    return {
      error: `Complete all ${allLessons.length} lessons before claiming a certificate (${completedCount}/${allLessons.length} completed).`,
      status: 400,
    };
  }

  const certs = getCertificates();
  const existing = certs.find((c) => c.learnerId === learnerId && c.courseId === courseId);
  if (existing) {
    return { certificate: existing, alreadyIssued: true };
  }

  const learner = getLearners().find((l) => l.id === learnerId);
  const skillMap = new Map(getSkills().map((s) => [s.id, s.name]));
  const code = `SP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const cert: CertificateRecord = {
    id: `cert_${crypto.randomUUID().slice(0, 8)}`,
    certificateCode: code,
    userId,
    learnerId,
    learnerName: learner?.name || 'Learner',
    courseId: course.id,
    courseTitle: course.title,
    issuer: 'SkillPath AI Learning Platform',
    skillsCovered: course.skillsCovered.map((id) => skillMap.get(id) || id),
    completedAt: new Date().toISOString(),
    verificationPath: `/certificates/verify/${code}`,
  };
  certs.unshift(cert);
  saveCertificates(certs);
  createPlatformNotification({
    recipientUserId: userId,
    recipientName: cert.learnerName,
    type: 'announcement',
    title: 'Certificate Earned',
    message: `Congratulations! You earned a certificate for ${course.title} (ID: ${code}).`,
    link: '/progress',
    sentByUserId: 'system',
    sentByName: 'SkillPath AI',
  });
  return { certificate: cert, alreadyIssued: false };
}

export function getLearnerCertificates(learnerId: string): CertificateRecord[] {
  return getCertificates().filter((c) => c.learnerId === learnerId);
}

export function verifyCertificateByCode(code: string): CertificateRecord | null {
  const clean = code.trim().toUpperCase();
  return getCertificates().find((c) => c.certificateCode.toUpperCase() === clean) || null;
}

// Secure assignment file upload validation & storage
export function saveAssignmentUpload(input: {
  userId: string;
  learnerId: string;
  assignmentId: string;
  originalName: string;
  mimeType: string;
  base64Data: string;
}): { upload?: AssignmentUploadRecord; error?: string; status?: number } {
  const safeOriginal = path.basename(input.originalName || '').replace(/[^\w.\- ]/g, '_').slice(0, 120);
  const ext = path.extname(safeOriginal).toLowerCase();
  if (!safeOriginal || !ALLOWED_EXTENSIONS.has(ext)) {
    return {
      error: `File type "${ext || 'unknown'}" is not permitted. Allowed types: ${Array.from(ALLOWED_EXTENSIONS).join(', ')}.`,
      status: 400,
    };
  }
  const normalizedMime = (input.mimeType || '').toLowerCase().split(';')[0].trim();
  if (normalizedMime && !ALLOWED_MIME_TYPES.has(normalizedMime)) {
    return { error: `MIME type "${normalizedMime}" is not allowed.`, status: 400 };
  }
  const rawBase64 = input.base64Data.includes(',')
    ? input.base64Data.split(',')[1]
    : input.base64Data;
  const buf = Buffer.from(rawBase64 || '', 'base64');
  if (buf.length === 0) return { error: 'Uploaded file is empty.', status: 400 };
  if (buf.length > MAX_UPLOAD_BYTES) {
    return { error: 'File exceeds the 5 MB upload limit.', status: 400 };
  }

  ensureUploadsDir();
  const storageName = `${crypto.randomUUID()}${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, storageName), buf);

  const record: AssignmentUploadRecord = {
    id: `upl_${crypto.randomUUID().slice(0, 8)}`,
    userId: input.userId,
    learnerId: input.learnerId,
    assignmentId: input.assignmentId,
    originalName: safeOriginal,
    mimeType: normalizedMime || 'application/octet-stream',
    sizeBytes: buf.length,
    storageName,
    uploadedAt: new Date().toISOString(),
  };
  const all = getAssignmentUploads();
  all.unshift(record);
  saveAssignmentUploads(all);
  return { upload: record };
}

export function getUploadFilePath(record: AssignmentUploadRecord): string | null {
  const safeName = path.basename(record.storageName);
  const fullPath = path.resolve(UPLOADS_DIR, safeName);
  if (!fullPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(fullPath)) return null;
  return fullPath;
}

export function deleteAssignmentUpload(
  userId: string,
  uploadId: string,
  isAdmin = false,
): { deleted?: boolean; error?: string; status?: number } {
  const all = getAssignmentUploads();
  const idx = all.findIndex((u) => u.id === uploadId);
  if (idx === -1) return { error: 'Attachment not found.', status: 404 };
  const record = all[idx];
  if (record.userId !== userId && !isAdmin) {
    return { error: 'Access denied.', status: 403 };
  }
  const filePath = getUploadFilePath(record);
  if (filePath) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // Ignore missing file on disk so metadata stays consistent
    }
  }
  all.splice(idx, 1);
  saveAssignmentUploads(all);
  return { deleted: true };
}

// Personal Learning Calendar merged with official read-only deadlines
export function getMergedCalendarEvents(userId: string, learnerId: string): CalendarEvent[] {
  const personal = getCalendarEvents().filter((e) => e.userId === userId || e.learnerId === learnerId);
  const official: CalendarEvent[] = [];

  for (const a of getAssessmentAssignments()) {
    if ((a.userId === userId || a.learnerId === learnerId) && a.dueDate && a.status !== 'Cancelled') {
      official.push({
        id: `off_assess_${a.id}`,
        userId,
        learnerId,
        title: `Assessment Due: ${a.assessmentTitle}`,
        type: 'assessment_deadline',
        startDate: a.dueDate,
        durationMinutes: 45,
        reminderEnabled: true,
        completed: ['Submitted', 'Under Review', 'Evaluated', 'Passed', 'Failed'].includes(a.status),
        isOfficial: true,
        createdAt: a.assignedAt,
        updatedAt: a.updatedAt,
      });
    }
  }

  const catalog = getLmsCatalog();
  const progress = getOrCreateLearnerProgress(learnerId);
  const submittedIds = new Set(progress.assignmentSubmissions.map((s) => s.assignmentId));
  for (const asg of catalog.assignments) {
    if (progress.enrolledCourseIds.includes(asg.courseId) && asg.dueDate) {
      official.push({
        id: `off_asg_${asg.id}`,
        userId,
        learnerId,
        title: `Assignment Due: ${asg.title}`,
        type: 'assignment_deadline',
        startDate: asg.dueDate,
        durationMinutes: 60,
        skillId: asg.skillId,
        courseId: asg.courseId,
        reminderEnabled: true,
        completed: submittedIds.has(asg.id),
        isOfficial: true,
        createdAt: asg.dueDate,
        updatedAt: asg.dueDate,
      });
    }
  }

  return [...official, ...personal].sort(
    (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime(),
  );
}

export function createPersonalCalendarEvent(
  userId: string,
  learnerId: string,
  input: {
    title: string;
    type?: CalendarEvent['type'];
    startDate: string;
    durationMinutes?: number;
    skillId?: string;
    courseId?: string;
    notes?: string;
    reminderEnabled?: boolean;
  },
): CalendarEvent {
  const now = new Date().toISOString();
  const event: CalendarEvent = {
    id: `cal_${crypto.randomUUID().slice(0, 8)}`,
    userId,
    learnerId,
    title: input.title.trim().slice(0, 140),
    type: input.type && ['study_session', 'lesson', 'goal', 'event'].includes(input.type)
      ? input.type
      : 'study_session',
    startDate: input.startDate,
    durationMinutes: Math.min(480, Math.max(15, Number(input.durationMinutes) || 45)),
    skillId: input.skillId,
    courseId: input.courseId,
    notes: input.notes?.trim().slice(0, 500),
    reminderEnabled: Boolean(input.reminderEnabled ?? true),
    completed: false,
    isOfficial: false,
    createdAt: now,
    updatedAt: now,
  };
  const all = getCalendarEvents();
  all.push(event);
  saveCalendarEvents(all);
  return event;
}

export function updatePersonalCalendarEvent(
  userId: string,
  eventId: string,
  patch: Partial<{ title: string; startDate: string; durationMinutes: number; notes: string; completed: boolean; reminderEnabled: boolean }>,
): { event?: CalendarEvent; error?: string; status?: number } {
  if (eventId.startsWith('off_')) {
    return { error: 'Official deadlines cannot be modified by learners.', status: 403 };
  }
  const all = getCalendarEvents();
  const idx = all.findIndex((e) => e.id === eventId && e.userId === userId);
  if (idx === -1) return { error: 'Calendar event not found.', status: 404 };
  all[idx] = {
    ...all[idx],
    ...patch,
    title: patch.title ? patch.title.trim().slice(0, 140) : all[idx].title,
    updatedAt: new Date().toISOString(),
  };
  saveCalendarEvents(all);
  return { event: all[idx] };
}

export function deletePersonalCalendarEvent(userId: string, eventId: string): boolean {
  if (eventId.startsWith('off_')) return false;
  const all = getCalendarEvents();
  const filtered = all.filter((e) => !(e.id === eventId && e.userId === userId));
  if (filtered.length === all.length) return false;
  saveCalendarEvents(filtered);
  return true;
}

// Adaptive Weekly Learning Planner
const ALL_DAYS: StudyPlanSlot['day'][] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export function getOrGenerateStudyPlan(
  userId: string,
  learnerId: string,
  input?: {
    weeklyHours?: number;
    preferredDays?: string[];
    preferredTime?: string;
    careerGoalId?: string;
    deadline?: string;
    priorities?: string[];
    regenerate?: boolean;
  },
): StudyPlan {
  const plans = getStudyPlans();
  const existing = plans.find((p) => p.learnerId === learnerId);
  if (existing && !input) return existing;

  const learner = getLearners().find((l) => l.id === learnerId);
  const roadmap = generateLearningPath(learnerId);
  const gapReport = analyzeSkillGaps(learnerId);

  const weeklyHours = Math.min(40, Math.max(2, Number(input?.weeklyHours ?? existing?.weeklyHours ?? learner?.hoursPerWeek ?? 6)));
  const validDays = (input?.preferredDays || existing?.preferredDays || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'])
    .filter((d): d is StudyPlanSlot['day'] => ALL_DAYS.includes(d as StudyPlanSlot['day']));
  const activeDays: StudyPlanSlot['day'][] = validDays.length > 0 ? validDays : ['Monday', 'Wednesday', 'Friday'];
  const preferredTime = input?.preferredTime || existing?.preferredTime || 'Evening (19:00)';
  const careerGoalId = input?.careerGoalId || existing?.careerGoalId || learner?.careerGoalId || '';
  const deadline = input?.deadline ?? existing?.deadline ?? learner?.targetCompletionDate;
  const priorities = input?.priorities || existing?.priorities || [];

  const totalMinutes = weeklyHours * 60;
  const slotMinutes = Math.max(30, Math.min(90, Math.round(totalMinutes / activeDays.length / 15) * 15));

  const remainingStages = (roadmap?.stages || []).filter((s) => s.status !== 'Completed');
  const pool: Array<{ title: string; skillId?: string; type: StudyPlanSlot['activityType'] }> = [];
  for (const s of remainingStages.slice(0, 6)) {
    pool.push({
      title: s.actionType === 'assess_first' ? `Diagnostic quiz: ${s.skillName}` : `${s.skillName} fundamentals`,
      skillId: s.skillId,
      type: s.actionType === 'assess_first' ? 'assessment' : 'lesson',
    });
    if (s.actionType !== 'assess_first') {
      pool.push({
        title: `Practice exercises: ${s.skillName}`,
        skillId: s.skillId,
        type: 'practice',
      });
    }
  }
  if (pool.length === 0) {
    pool.push({
      title: 'Portfolio project & revision',
      type: 'project',
    });
  }

  const completedSlotTitles = new Set(
    (existing?.schedule || []).filter((s) => s.completed).map((s) => s.title),
  );

  const schedule: StudyPlanSlot[] = activeDays.map((day, idx) => {
    const pick = pool[idx % pool.length];
    return {
      id: `slot_${day.toLowerCase()}_${idx}`,
      day,
      title: pick.title,
      skillId: pick.skillId,
      durationMinutes: slotMinutes,
      activityType: idx === activeDays.length - 1 && pool.length > 2 ? 'project' : pick.type,
      completed: completedSlotTitles.has(pick.title),
    };
  });

  const plan: StudyPlan = {
    learnerId,
    userId,
    weeklyHours,
    preferredDays: activeDays,
    preferredTime,
    careerGoalId,
    deadline,
    priorities,
    schedule,
    adaptedReason: gapReport
      ? `Tailored to ${gapReport.careerGoalTitle} with ${remainingStages.length} remaining roadmap skill(s) across ${activeDays.length} day(s)/week.`
      : 'Generated from your weekly availability.',
    updatedAt: new Date().toISOString(),
  };

  const idx = plans.findIndex((p) => p.learnerId === learnerId);
  if (idx === -1) plans.push(plan);
  else plans[idx] = plan;
  saveStudyPlans(plans);
  return plan;
}

export function toggleStudyPlanSlot(learnerId: string, slotId: string): StudyPlan | null {
  const plans = getStudyPlans();
  const idx = plans.findIndex((p) => p.learnerId === learnerId);
  if (idx === -1) return null;
  plans[idx] = {
    ...plans[idx],
    schedule: plans[idx].schedule.map((s) => (s.id === slotId ? { ...s, completed: !s.completed } : s)),
    updatedAt: new Date().toISOString(),
  };
  saveStudyPlans(plans);
  return plans[idx];
}

// Private Learner Notes (strict owner isolation)
export function listLearnerNotes(userId: string): LearnerNote[] {
  return getLearnerNotes()
    .filter((n) => n.userId === userId)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

export function upsertLearnerNote(
  userId: string,
  learnerId: string,
  input: {
    id?: string;
    title: string;
    content: string;
    folder?: string;
    courseId?: string;
    lessonId?: string;
    skillId?: string;
  },
): { note?: LearnerNote; error?: string; status?: number } {
  const all = getLearnerNotes();
  const now = new Date().toISOString();
  if (input.id) {
    const idx = all.findIndex((n) => n.id === input.id && n.userId === userId);
    if (idx === -1) return { error: 'Note not found.', status: 404 };
    all[idx] = {
      ...all[idx],
      title: input.title.trim() || all[idx].title,
      content: input.content,
      folder: input.folder?.trim() || all[idx].folder || 'General',
      courseId: input.courseId,
      lessonId: input.lessonId,
      skillId: input.skillId,
      updatedAt: now,
    };
    saveLearnerNotes(all);
    return { note: all[idx] };
  }
  const note: LearnerNote = {
    id: `note_${crypto.randomUUID().slice(0, 8)}`,
    userId,
    learnerId,
    title: input.title.trim() || 'Untitled note',
    content: input.content || '',
    folder: input.folder?.trim() || 'General',
    courseId: input.courseId,
    lessonId: input.lessonId,
    skillId: input.skillId,
    createdAt: now,
    updatedAt: now,
  };
  all.unshift(note);
  saveLearnerNotes(all);
  return { note };
}

export function deleteLearnerNote(userId: string, noteId: string): boolean {
  const all = getLearnerNotes();
  const next = all.filter((n) => !(n.id === noteId && n.userId === userId));
  if (next.length === all.length) return false;
  saveLearnerNotes(next);
  return true;
}

// Notification preferences
export function updateNotificationPreferences(
  userId: string,
  prefs: Partial<NotificationPreferences>,
): NotificationPreferences | null {
  const users = getUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) return null;
  const current: NotificationPreferences = users[idx].notificationPreferences || {
    inApp: true,
    email: false,
    assessmentReminders: true,
    deadlineAlerts: true,
    courseAnnouncements: true,
    roadmapUpdates: true,
  };
  const updated: NotificationPreferences = { ...current, ...prefs };
  users[idx] = { ...users[idx], notificationPreferences: updated };
  saveUsers(users);
  return updated;
}

// Privacy data export (never includes passwordHash or MFA secrets)
export function exportLearnerPersonalData(userId: string, learnerId: string) {
  const user = getUsers().find((u) => u.id === userId);
  const learner = getLearners().find((l) => l.id === learnerId);
  const lmsProgress = getLmsProgressList().find((p) => p.learnerId === learnerId);
  const notes = listLearnerNotes(userId);
  const calendar = getCalendarEvents().filter((e) => e.userId === userId);
  const certs = getCertificates().filter((c) => c.learnerId === learnerId);
  const studyPlan = getStudyPlans().find((p) => p.learnerId === learnerId) || null;
  return {
    exportedAt: new Date().toISOString(),
    account: user
      ? {
          id: user.id,
          email: user.email,
          displayName: user.displayName,
          role: user.role,
          department: user.department,
          educationLevel: user.educationLevel,
          createdAt: user.createdAt,
        }
      : null,
    learnerProfile: learner || null,
    courseProgress: lmsProgress || null,
    notes,
    calendarEvents: calendar,
    certificates: certs,
    studyPlan,
    coursesCount: getCourses().length,
    careersCount: getCareers().length,
  };
}

export function deleteUserAccount(
  userId: string,
  password: string,
): { success?: boolean; error?: string; status?: number } {
  const users = getUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) return { error: 'Account not found.', status: 404 };
  const user = users[idx];
  if (user.isDemo) return { error: 'Demo accounts cannot be deleted.', status: 400 };
  if ((user.role === 'super_admin' || user.role === 'admin') && countActiveSuperAdmins() <= 1) {
    return {
      error: 'Cannot delete the last active Super Administrator account.',
      status: 409,
    };
  }
  if (!verifyPassword(password, user.passwordHash)) {
    return { error: 'Password confirmation is incorrect.', status: 401 };
  }

  revokeAllSessionsForUser(userId, userId);
  saveUsers(users.filter((u) => u.id !== userId));
  if (user.learnerId) {
    saveLearners(getLearners().filter((l) => l.id !== user.learnerId));
    saveLmsProgressList(getLmsProgressList().filter((p) => p.learnerId !== user.learnerId));
  }
  saveLearnerNotes(getLearnerNotes().filter((n) => n.userId !== userId));
  saveCalendarEvents(getCalendarEvents().filter((e) => e.userId !== userId));
  saveStudyPlans(getStudyPlans().filter((p) => p.userId !== userId));
  return { success: true };
}
