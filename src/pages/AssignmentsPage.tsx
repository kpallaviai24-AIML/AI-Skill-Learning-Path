import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Download,
  FileText,
  FileUp,
  Paperclip,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../api';
import type { AssignmentUploadRecord, LearnerProfile, LmsAssignmentWithStatus } from '../types';

interface AssignmentsPageProps {
  learner: LearnerProfile;
  onOpenCourse?: (courseId: string) => void;
  onNotify: (msg: string) => void;
}

type TabId = 'all' | 'recommended' | 'pending' | 'submitted' | 'overdue';
type SortId = 'recommended' | 'due_date' | 'xp' | 'score' | 'difficulty';

const MIN_SUBMISSION_CHARS = 30;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXTENSIONS = [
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
];
const DIFFICULTY_RANK: Record<string, number> = {
  Beginner: 1,
  Intermediate: 2,
  Advanced: 3,
};

function draftStorageKey(learnerId: string, assignmentId: string) {
  return `skillpath_asg_draft:${learnerId}:${assignmentId}`;
}

function readDraft(learnerId: string, assignmentId: string): string | null {
  try {
    return localStorage.getItem(draftStorageKey(learnerId, assignmentId));
  } catch {
    return null;
  }
}

function writeDraft(learnerId: string, assignmentId: string, text: string) {
  try {
    if (text.trim()) {
      localStorage.setItem(draftStorageKey(learnerId, assignmentId), text);
    } else {
      localStorage.removeItem(draftStorageKey(learnerId, assignmentId));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function clearDraft(learnerId: string, assignmentId: string) {
  try {
    localStorage.removeItem(draftStorageKey(learnerId, assignmentId));
  } catch {
    // Ignore storage errors
  }
}

function getDueMeta(dueDateStr: string, isSubmitted: boolean, nowMs: number) {
  const due = new Date(`${dueDateStr.slice(0, 10)}T23:59:59`);
  const diffDays = Math.ceil((due.getTime() - nowMs) / 86_400_000);
  if (isSubmitted) {
    return {
      isOverdue: false,
      label: `Due ${due.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`,
      tone: 'neutral' as const,
    };
  }
  if (diffDays < 0) {
    const daysAgo = Math.abs(diffDays);
    return {
      isOverdue: true,
      label: `${daysAgo}d overdue`,
      tone: 'danger' as const,
    };
  }
  if (diffDays === 0) {
    return { isOverdue: false, label: 'Due today', tone: 'warning' as const };
  }
  if (diffDays <= 5) {
    return { isOverdue: false, label: `Due in ${diffDays}d`, tone: 'warning' as const };
  }
  return {
    isOverdue: false,
    label: `Due ${due.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`,
    tone: 'neutral' as const,
  };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function AssignmentsPage({ learner, onOpenCourse, onNotify }: AssignmentsPageProps) {
  const [assignments, setAssignments] = useState<LmsAssignmentWithStatus[]>([]);
  const [uploads, setUploads] = useState<AssignmentUploadRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [tab, setTab] = useState<TabId>('all');
  const [search, setSearch] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState<string>('all');
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortId>('recommended');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  const [submissionText, setSubmissionText] = useState('');
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitBanner, setSubmitBanner] = useState<string | null>(null);

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedFeedback, setCopiedFeedback] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nowMs = Date.now();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [ws, uplRes] = await Promise.all([
        api.getLmsWorkspace(learner.id),
        api.getMyUploads().catch(() => ({ uploads: [] as AssignmentUploadRecord[] })),
      ]);
      setAssignments(ws.assignments || []);
      setUploads(uplRes.uploads || []);
      setSelectedId((prev) => {
        if (prev && ws.assignments.some((a) => a.id === prev)) return prev;
        return ws.assignments[0]?.id ?? null;
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load assignments. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [learner.id]);

  useEffect(() => {
    load();
  }, [load]);

  const selected = useMemo(
    () => assignments.find((a) => a.id === selectedId) || null,
    [assignments, selectedId],
  );

  // Restore saved draft or last submission whenever the active assignment changes
  useEffect(() => {
    if (!selected) {
      setSubmissionText('');
      setDraftSavedAt(null);
      return;
    }
    const savedDraft = readDraft(learner.id, selected.id);
    if (savedDraft !== null && savedDraft !== (selected.submission?.submissionText || '')) {
      setSubmissionText(savedDraft);
      setDraftSavedAt('Restored unsaved draft');
    } else {
      setSubmissionText(selected.submission?.submissionText || '');
      setDraftSavedAt(null);
    }
    setSubmitError(null);
    setSubmitBanner(null);
    setUploadError(null);
    setConfirmDeleteId(null);
    setCopiedFeedback(false);
  }, [learner.id, selected?.id]);

  const handleTextChange = (value: string) => {
    setSubmissionText(value);
    setSubmitError(null);
    if (selected) {
      const submittedText = selected.submission?.submissionText || '';
      if (value !== submittedText) {
        writeDraft(learner.id, selected.id, value);
        setDraftSavedAt(
          value.trim()
            ? `Draft saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : null,
        );
      } else {
        clearDraft(learner.id, selected.id);
        setDraftSavedAt(null);
      }
    }
  };

  const courseOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of assignments) {
      map.set(a.courseId, a.courseTitle);
    }
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
  }, [assignments]);

  const uploadCountByAssignment = useMemo(() => {
    const counts = new Map<string, number>();
    for (const u of uploads) {
      counts.set(u.assignmentId, (counts.get(u.assignmentId) || 0) + 1);
    }
    return counts;
  }, [uploads]);

  const stats = useMemo(() => {
    const total = assignments.length;
    const submittedList = assignments.filter((a) => a.status === 'Submitted' && a.submission);
    const completed = submittedList.length;
    const pending = total - completed;
    const overdue = assignments.filter(
      (a) => a.status === 'Pending' && getDueMeta(a.dueDate, false, nowMs).isOverdue,
    ).length;
    const avgScore =
      completed > 0
        ? Math.round(submittedList.reduce((sum, a) => sum + (a.submission?.score || 0), 0) / completed)
        : null;
    const xpEarned = submittedList.reduce((sum, a) => sum + a.xpReward, 0);
    const recommended = assignments.filter((a) => a.recommendedForCareer).length;
    return { total, completed, pending, overdue, avgScore, xpEarned, recommended };
  }, [assignments, nowMs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assignments
      .filter((a) => {
        const dueMeta = getDueMeta(a.dueDate, a.status === 'Submitted', nowMs);
        if (tab === 'recommended' && !a.recommendedForCareer) return false;
        if (tab === 'pending' && a.status !== 'Pending') return false;
        if (tab === 'submitted' && a.status !== 'Submitted') return false;
        if (tab === 'overdue' && !dueMeta.isOverdue) return false;
        if (difficultyFilter !== 'all' && a.difficulty !== difficultyFilter) return false;
        if (courseFilter !== 'all' && a.courseId !== courseFilter) return false;
        if (q) {
          const hay = `${a.title} ${a.courseTitle} ${a.skillName} ${a.instructions}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'due_date') {
          return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
        }
        if (sortBy === 'xp') return b.xpReward - a.xpReward;
        if (sortBy === 'score') return (b.submission?.score ?? -1) - (a.submission?.score ?? -1);
        if (sortBy === 'difficulty') {
          return (DIFFICULTY_RANK[a.difficulty] || 0) - (DIFFICULTY_RANK[b.difficulty] || 0);
        }
        // Recommended: career-recommended first, then pending before submitted, then soonest due date
        const recDiff = Number(Boolean(b.recommendedForCareer)) - Number(Boolean(a.recommendedForCareer));
        if (recDiff !== 0) return recDiff;
        const statusDiff = Number(a.status === 'Submitted') - Number(b.status === 'Submitted');
        if (statusDiff !== 0) return statusDiff;
        return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      });
  }, [assignments, tab, search, difficultyFilter, courseFilter, sortBy, nowMs]);

  const handleSelectAssignment = (assignment: LmsAssignmentWithStatus) => {
    setSelectedId(assignment.id);
    setMobileShowDetail(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const trimmed = submissionText.trim();
    if (trimmed.length < MIN_SUBMISSION_CHARS) {
      setSubmitError(
        `Please write at least ${MIN_SUBMISSION_CHARS} characters (${MIN_SUBMISSION_CHARS - trimmed.length} more needed).`,
      );
      return;
    }

    const previousScore = selected.submission?.score ?? null;
    setSubmitBusy(true);
    setSubmitError(null);
    setSubmitBanner(null);
    try {
      const res = await api.submitLmsAssignment(selected.id, {
        learnerId: learner.id,
        submissionText: trimmed,
      });
      setAssignments(res.workspace.assignments || []);
      clearDraft(learner.id, selected.id);
      setDraftSavedAt(null);
      setSubmissionText(res.submission.submissionText);

      const newScore = res.submission.score;
      let msg = `Assignment evaluated: ${newScore}%`;
      if (previousScore !== null) {
        const delta = newScore - previousScore;
        if (delta > 0) msg = `Resubmission saved: ${newScore}% (+${delta}% improvement!)`;
        else if (delta < 0) msg = `Resubmission saved: ${newScore}% (${delta}% vs previous ${previousScore}%)`;
        else msg = `Resubmission saved: ${newScore}% (unchanged)`;
      } else if (res.awardedXp > 0) {
        msg = `Submitted! Score: ${newScore}% · +${res.awardedXp} XP earned`;
      }
      setSubmitBanner(msg);
      onNotify(msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Submission failed. Please try again.';
      setSubmitError(msg);
      onNotify(msg);
    } finally {
      setSubmitBusy(false);
    }
  };

  const processUploadFile = (file: File) => {
    if (!selected) return;
    setUploadError(null);

    const extIndex = file.name.lastIndexOf('.');
    const ext = extIndex >= 0 ? file.name.slice(extIndex).toLowerCase() : '';
    if (!ext || !ALLOWED_EXTENSIONS.includes(ext)) {
      const msg = `File type "${ext || 'unknown'}" is not supported. Allowed: ${ALLOWED_EXTENSIONS.join(', ')}.`;
      setUploadError(msg);
      onNotify(msg);
      return;
    }
    if (file.size === 0) {
      setUploadError('The selected file is empty.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      const msg = `File is ${formatBytes(file.size)}, which exceeds the 5 MB upload limit.`;
      setUploadError(msg);
      onNotify(msg);
      return;
    }

    setUploading(true);
    const reader = new FileReader();
    reader.onerror = () => {
      setUploading(false);
      setUploadError('Could not read the selected file. Please try again.');
    };
    reader.onload = async () => {
      try {
        const res = await api.uploadAssignmentFile({
          assignmentId: selected.id,
          originalName: file.name,
          mimeType: file.type,
          base64Data: String(reader.result || ''),
        });
        setUploads((prev) => [res.upload, ...prev]);
        onNotify(`Attached ${res.upload.originalName}.`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'File upload was rejected by the server.';
        setUploadError(msg);
        onNotify(msg);
      } finally {
        setUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processUploadFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (uploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) processUploadFile(file);
  };

  const handleDownloadUpload = async (upload: AssignmentUploadRecord) => {
    setDownloadingId(upload.id);
    setUploadError(null);
    try {
      await api.downloadAssignmentUpload(upload.id, upload.originalName);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not download attachment.';
      setUploadError(msg);
      onNotify(msg);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDeleteUpload = async (upload: AssignmentUploadRecord) => {
    setDeletingId(upload.id);
    setUploadError(null);
    try {
      await api.deleteAssignmentUpload(upload.id);
      setUploads((prev) => prev.filter((u) => u.id !== upload.id));
      setConfirmDeleteId(null);
      onNotify(`Removed ${upload.originalName}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not remove attachment.';
      setUploadError(msg);
      onNotify(msg);
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopyFeedback = async () => {
    if (!selected?.submission) return;
    const text = [
      `${selected.title} — Score: ${selected.submission.score}%`,
      `Feedback: ${selected.submission.feedback}`,
      selected.submission.matchedConcepts.length
        ? `Covered concepts: ${selected.submission.matchedConcepts.join(', ')}`
        : '',
      selected.submission.missingConcepts.length
        ? `Missing concepts: ${selected.submission.missingConcepts.join(', ')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedFeedback(true);
      onNotify('Evaluation feedback copied to clipboard.');
      setTimeout(() => setCopiedFeedback(false), 2000);
    } catch {
      onNotify('Unable to access clipboard in this browser.');
    }
  };

  const selectedUploads = selected ? uploads.filter((u) => u.assignmentId === selected.id) : [];
  const trimmedLength = submissionText.trim().length;
  const wordCount = countWords(submissionText);
  const charsRemaining = Math.max(0, MIN_SUBMISSION_CHARS - trimmedLength);
  const isReadyToSubmit = trimmedLength >= MIN_SUBMISSION_CHARS;
  const hasFiltersActive =
    search.trim() !== '' || difficultyFilter !== 'all' || courseFilter !== 'all' || tab !== 'all';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl text-slate-900 dark:text-slate-100">
            Assignments & Submissions
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Complete hands-on technical tasks, attach supporting files, and get structured rubric feedback.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Tasks</p>
          <p className="mt-1 font-display font-bold text-2xl tabular-nums text-slate-900 dark:text-slate-100">
            {stats.total}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Pending</p>
          <p className="mt-1 font-display font-bold text-2xl tabular-nums text-blue-700 dark:text-blue-400">
            {stats.pending}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Submitted</p>
          <p className="mt-1 font-display font-bold text-2xl tabular-nums text-emerald-700 dark:text-emerald-400">
            {stats.completed}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Avg Score</p>
          <p className="mt-1 font-display font-bold text-2xl tabular-nums text-slate-900 dark:text-slate-100">
            {stats.avgScore !== null ? `${stats.avgScore}%` : '—'}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 col-span-2 sm:col-span-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">XP Earned</p>
          <p className="mt-1 font-display font-bold text-2xl tabular-nums text-amber-600 dark:text-amber-400 inline-flex items-center gap-1.5">
            <Award className="w-5 h-5" />
            {stats.xpEarned}
          </p>
        </div>
      </div>

      {/* Status Tabs with live counts */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 dark:border-slate-800">
        {(
          [
            { id: 'all', label: 'All', count: stats.total },
            { id: 'recommended', label: 'Recommended', count: stats.recommended },
            { id: 'pending', label: 'Pending', count: stats.pending },
            { id: 'submitted', label: 'Submitted', count: stats.completed },
            { id: 'overdue', label: 'Overdue', count: stats.overdue },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              tab === t.id
                ? 'border-blue-700 text-blue-700 dark:text-blue-400 dark:border-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <span>{t.label}</span>
            <span
              className={`text-[11px] px-1.5 py-0.5 rounded-full tabular-nums ${
                tab === t.id
                  ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                  : t.id === 'overdue' && t.count > 0
                  ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {/* Filter & Sort Toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, skill, or course..."
            aria-label="Search assignments"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>
        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          aria-label="Filter by course"
          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="all">All Courses</option>
          {courseOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
        <select
          value={difficultyFilter}
          onChange={(e) => setDifficultyFilter(e.target.value)}
          aria-label="Filter by difficulty"
          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="all">All Difficulties</option>
          <option value="Beginner">Beginner</option>
          <option value="Intermediate">Intermediate</option>
          <option value="Advanced">Advanced</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortId)}
          aria-label="Sort assignments"
          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="recommended">Sort: Recommended</option>
          <option value="due_date">Sort: Due Date (Soonest)</option>
          <option value="xp">Sort: Highest XP</option>
          <option value="score">Sort: Highest Score</option>
          <option value="difficulty">Sort: Difficulty</option>
        </select>
      </div>

      {/* Loading Error */}
      {loadError && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex flex-wrap items-center justify-between gap-3 text-sm text-red-800 dark:text-red-200">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {loadError}
          </span>
          <button
            type="button"
            onClick={load}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-700 text-white hover:bg-red-800 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-28 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse border border-slate-200 dark:border-slate-800"
              />
            ))}
          </div>
          <div className="lg:col-span-7 h-96 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse border border-slate-200 dark:border-slate-800" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Assignment List */}
          <div className={`lg:col-span-5 space-y-3 ${mobileShowDetail ? 'hidden lg:block' : 'block'}`}>
            {filtered.length === 0 ? (
              <div className="p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-center space-y-3">
                <FileText className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  No assignments match your current filter.
                </p>
                {hasFiltersActive && (
                  <button
                    type="button"
                    onClick={() => {
                      setTab('all');
                      setSearch('');
                      setDifficultyFilter('all');
                      setCourseFilter('all');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              filtered.map((a) => {
                const isSubmitted = a.status === 'Submitted';
                const dueMeta = getDueMeta(a.dueDate, isSubmitted, nowMs);
                const active = selected?.id === a.id;
                const attachCount = uploadCountByAssignment.get(a.id) || 0;
                const hasLocalDraft = (() => {
                  const d = readDraft(learner.id, a.id);
                  return Boolean(d && d.trim() && d !== (a.submission?.submissionText || ''));
                })();

                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => handleSelectAssignment(a)}
                    className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer space-y-2 ${
                      active
                        ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/70 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {a.recommendedForCareer && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                              <Sparkles className="w-2.5 h-2.5" />
                              Goal Match
                            </span>
                          )}
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {a.difficulty}
                          </span>
                          {hasLocalDraft && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                              Draft
                            </span>
                          )}
                        </div>
                        <p className="font-semibold text-sm text-slate-900 dark:text-slate-100 leading-snug">
                          {a.title}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 tabular-nums ${
                          isSubmitted
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : dueMeta.isOverdue
                            ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                            : 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        }`}
                      >
                        {isSubmitted ? `${a.submission?.score ?? 0}%` : dueMeta.isOverdue ? 'Overdue' : 'Pending'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {a.courseTitle} · {a.skillName}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-3">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            dueMeta.tone === 'danger'
                              ? 'text-red-600 dark:text-red-400 font-medium'
                              : dueMeta.tone === 'warning'
                              ? 'text-amber-600 dark:text-amber-400 font-medium'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          {dueMeta.label}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                          {a.xpReward} XP
                        </span>
                        {attachCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 tabular-nums">
                            <Paperclip className="w-3 h-3" />
                            {attachCount}
                          </span>
                        )}
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 lg:hidden" />
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Detail & Submission Workspace */}
          <div className={`lg:col-span-7 ${mobileShowDetail ? 'block' : 'hidden lg:block'}`}>
            {!selected ? (
              <div className="p-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-center space-y-2">
                <FileText className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Select an assignment to begin
                </p>
                <p className="text-xs text-slate-500">
                  Review instructions, write your solution, and attach supporting files.
                </p>
              </div>
            ) : (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-6">
                {/* Mobile Back */}
                <button
                  type="button"
                  onClick={() => setMobileShowDetail(false)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 lg:hidden cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to assignments
                </button>

                {/* Header */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {selected.recommendedForCareer && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                            <Sparkles className="w-3 h-3" />
                            Recommended for your goal
                          </span>
                        )}
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {selected.difficulty}
                        </span>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {selected.skillName}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-slate-100">
                        {selected.title}
                      </h3>
                    </div>

                    {onOpenCourse && (
                      <button
                        type="button"
                        onClick={() => onOpenCourse(selected.courseId)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                        Open Course
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {selected.courseTitle}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      Due {new Date(`${selected.dueDate.slice(0, 10)}T23:59:59`).toLocaleDateString(undefined, {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                    <span className="tabular-nums">Max {selected.maxScore} marks</span>
                    <span className="tabular-nums text-amber-600 dark:text-amber-400 font-medium">
                      +{selected.xpReward} XP
                    </span>
                  </div>
                </div>

                {/* Instructions */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Instructions
                  </p>
                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    {selected.instructions}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                    Rubric scope: addresses up to {selected.expectedConcepts.length} core technical concepts. Minimum response length is {MIN_SUBMISSION_CHARS} characters.
                  </p>
                </div>

                {/* Evaluation Result Card */}
                {selected.submission && (
                  <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-semibold text-sm">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>
                          Evaluated Score: {selected.submission.score} / {selected.maxScore} ({Math.round((selected.submission.score / selected.maxScore) * 100)}%)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyFeedback}
                        className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/50 cursor-pointer"
                      >
                        {copiedFeedback ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {copiedFeedback ? 'Copied' : 'Copy feedback'}
                      </button>
                    </div>

                    <div className="w-full h-2 rounded-full bg-emerald-100 dark:bg-emerald-900/60 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-300"
                        style={{
                          width: `${Math.min(100, Math.round((selected.submission.score / selected.maxScore) * 100))}%`,
                        }}
                      />
                    </div>

                    <p className="text-sm text-emerald-950 dark:text-emerald-100 leading-relaxed">
                      {selected.submission.feedback}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                          Covered Concepts ({selected.submission.matchedConcepts.length})
                        </p>
                        {selected.submission.matchedConcepts.length === 0 ? (
                          <p className="text-[11px] text-emerald-700/70 dark:text-emerald-300/70">
                            No expected concepts detected yet.
                          </p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {selected.submission.matchedConcepts.map((c) => (
                              <span
                                key={c}
                                className="text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200"
                              >
                                {c}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                          Concepts to Strengthen ({selected.submission.missingConcepts.length})
                        </p>
                        {selected.submission.missingConcepts.length === 0 ? (
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                            All core concepts covered!
                          </p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {selected.submission.missingConcepts.map((c) => (
                              <span
                                key={c}
                                className="text-[11px] font-medium px-2 py-0.5 rounded bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-200"
                              >
                                {c}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                      Last submitted {new Date(selected.submission.submittedAt).toLocaleString()}
                    </p>
                  </div>
                )}

                {/* Submission Form */}
                <form onSubmit={handleSubmit} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="assignment-submission-text"
                      className="text-xs font-semibold text-slate-800 dark:text-slate-100"
                    >
                      {selected.submission ? 'Revise & Resubmit Your Answer' : 'Your Technical Submission'}
                    </label>
                    <div className="flex items-center gap-3">
                      {draftSavedAt && (
                        <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                          {draftSavedAt}
                        </span>
                      )}
                      {(draftSavedAt || (submissionText.trim() && !selected.submission)) && (
                        <button
                          type="button"
                          onClick={() => {
                            clearDraft(learner.id, selected.id);
                            setSubmissionText(selected.submission?.submissionText || '');
                            setDraftSavedAt(null);
                            setSubmitError(null);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          {selected.submission ? 'Revert to submitted' : 'Clear draft'}
                        </button>
                      )}
                    </div>
                  </div>

                  <textarea
                    id="assignment-submission-text"
                    rows={7}
                    value={submissionText}
                    onChange={(e) => handleTextChange(e.target.value)}
                    placeholder="Write a clear, structured solution covering all relevant steps, trade-offs, and technical concepts..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 leading-relaxed"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="text-slate-500 dark:text-slate-400">
                        {wordCount} {wordCount === 1 ? 'word' : 'words'} · {trimmedLength} chars
                      </span>
                      {isReadyToSubmit ? (
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          Ready to submit
                        </span>
                      ) : (
                        <span className="text-amber-700 dark:text-amber-400 font-medium">
                          {charsRemaining} more char{charsRemaining === 1 ? '' : 's'} required
                        </span>
                      )}
                    </div>
                  </div>

                  {submitError && (
                    <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  {submitBanner && (
                    <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2 font-medium">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{submitBanner}</span>
                    </div>
                  )}

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      disabled={submitBusy || !isReadyToSubmit}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      {submitBusy
                        ? 'Evaluating...'
                        : selected.submission
                        ? 'Resubmit & Re-evaluate'
                        : 'Submit Assignment'}
                    </button>
                  </div>
                </form>

                {/* Supporting File Attachments */}
                <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      Supporting Files ({selectedUploads.length})
                    </p>
                    <span className="text-[11px] text-slate-500">Max 5 MB per file</span>
                  </div>

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={handleDrop}
                    className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
                      dragActive
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/30'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={ALLOWED_EXTENSIONS.join(',')}
                      className="hidden"
                      onChange={handleFileInputChange}
                      disabled={uploading}
                    />
                    <Upload className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                    <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                      Drag and drop a file here, or{' '}
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading}
                        className="text-blue-700 dark:text-blue-400 font-semibold underline hover:text-blue-800 disabled:opacity-60 cursor-pointer"
                      >
                        {uploading ? 'uploading...' : 'browse your device'}
                      </button>
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Supported: PDF, PNG, JPG, TXT, MD, CSV, JSON, DOCX, ZIP
                    </p>
                  </div>

                  {uploadError && (
                    <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{uploadError}</span>
                    </div>
                  )}

                  {uploading && (
                    <div className="flex items-center gap-2 text-xs text-blue-700 dark:text-blue-400 font-medium">
                      <FileUp className="w-4 h-4 animate-bounce" />
                      Validating and saving attachment...
                    </div>
                  )}

                  {selectedUploads.length > 0 && (
                    <div className="space-y-2">
                      {selectedUploads.map((u) => (
                        <div
                          key={u.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            <Paperclip className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                            <div className="min-w-0">
                              <p className="font-medium text-slate-800 dark:text-slate-100 truncate">
                                {u.originalName}
                              </p>
                              <p className="text-[11px] text-slate-400 tabular-nums">
                                {formatBytes(u.sizeBytes)} · Uploaded{' '}
                                {new Date(u.uploadedAt).toLocaleDateString()}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleDownloadUpload(u)}
                              disabled={downloadingId === u.id}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              {downloadingId === u.id ? 'Saving...' : 'Download'}
                            </button>

                            {confirmDeleteId === u.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteUpload(u)}
                                  disabled={deletingId === u.id}
                                  className="px-2 py-1.5 rounded-md bg-red-700 text-white hover:bg-red-800 font-semibold disabled:opacity-60 cursor-pointer"
                                >
                                  {deletingId === u.id ? '...' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(u.id)}
                                aria-label={`Remove ${u.originalName}`}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-700 hover:border-red-300 dark:hover:text-red-400 dark:hover:border-red-900 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
