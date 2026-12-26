import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../../api';
import type {
  AdminAssessment,
  AdminAssessmentQuestion,
  AdminQuestionFormat,
  AdminUserRow,
  AssessmentAssignment,
  AssignmentPriority,
  CareerGoal,
  Skill,
} from '../../types';

interface AdminAssessmentsPageProps {
  skills: Skill[];
  careers: CareerGoal[];
  onNotify: (msg: string) => void;
}

type AdminAssessmentRow = AdminAssessment & {
  assignedCount: number;
  pendingCount: number;
  underReviewCount: number;
  evaluatedCount: number;
};

const FORMAT_LABELS: Record<AdminQuestionFormat, string> = {
  mcq: 'Multiple Choice (Single)',
  multi_select: 'Multiple Select',
  true_false: 'True / False',
  short_answer: 'Short Answer',
  scenario: 'Scenario Case (Manual Review)',
  practical: 'Practical Task (Manual Review)',
  project: 'Project Submission (Manual Review)',
};

function makeEmptyQuestion(defaultSkillId: string): AdminAssessmentQuestion {
  return {
    id: `aq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    format: 'mcq',
    prompt: '',
    skillId: defaultSkillId,
    difficulty: 3,
    marks: 10,
    options: ['', '', '', ''],
    correctIndex: 0,
    correctIndices: [0],
    acceptedKeywords: [],
    rubricGuide: '',
  };
}

export function AdminAssessmentsPage({ skills, careers, onNotify }: AdminAssessmentsPageProps) {
  const [assessments, setAssessments] = useState<AdminAssessmentRow[]>([]);
  const [assignments, setAssignments] = useState<AssessmentAssignment[]>([]);
  const [allUsers, setAllUsers] = useState<AdminUserRow[]>([]);
  const [tab, setTab] = useState<'catalog' | 'assignments'>('catalog');
  const [loading, setLoading] = useState(true);

  // Builder Modal
  const [builderOpen, setBuilderOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>(() =>
    skills[0] ? [skills[0].id] : [],
  );
  const [difficulty, setDifficulty] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Intermediate');
  const [passingScore, setPassingScore] = useState(60);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(20);
  const [maxAttempts, setMaxAttempts] = useState(2);
  const [instructions, setInstructions] = useState('Complete all questions to verify your current skill proficiency.');
  const [isReassessment, setIsReassessment] = useState(false);
  const [showFeedbackImmediately, setShowFeedbackImmediately] = useState(true);
  const [questions, setQuestions] = useState<AdminAssessmentQuestion[]>(() => [
    makeEmptyQuestion(skills[0]?.id || ''),
  ]);

  // Assign Modal
  const [assignTarget, setAssignTarget] = useState<AdminAssessmentRow | null>(null);
  const [targetMode, setTargetMode] = useState<'individual' | 'users' | 'department' | 'career' | 'all_students'>('individual');
  const [chosenUserIds, setChosenUserIds] = useState<string[]>([]);
  const [chosenDept, setChosenDept] = useState('');
  const [chosenCareerId, setChosenCareerId] = useState(careers[0]?.id || '');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<AssignmentPriority>('Normal');
  const [assignInstructions, setAssignInstructions] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [asmRes, asgRes, usrRes] = await Promise.all([
        api.adminListAssessments(),
        api.adminListAssignments(),
        api.adminListUsers({ pageSize: 100 }),
      ]);
      setAssessments(asmRes.assessments);
      setAssignments(asgRes.assignments);
      setAllUsers(usrRes.users);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load assessments.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    load();
  }, [load]);

  const resetBuilder = () => {
    setTitle('');
    setDescription('');
    setSelectedSkillIds(skills[0] ? [skills[0].id] : []);
    setDifficulty('Intermediate');
    setPassingScore(60);
    setTimeLimitMinutes(20);
    setMaxAttempts(2);
    setInstructions('Complete all questions to verify your current skill proficiency.');
    setIsReassessment(false);
    setShowFeedbackImmediately(true);
    setQuestions([makeEmptyQuestion(skills[0]?.id || '')]);
  };

  const handleSaveAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.adminSaveAssessment({
        title,
        description,
        skillIds: selectedSkillIds.length ? selectedSkillIds : [questions[0].skillId],
        difficulty,
        passingScore: Number(passingScore),
        timeLimitMinutes: Number(timeLimitMinutes),
        maxAttempts: Number(maxAttempts),
        instructions,
        showFeedbackImmediately,
        isReassessment,
        status: 'Active',
        questions: questions.map((q) => ({
          ...q,
          options:
            q.format === 'true_false'
              ? ['True', 'False']
              : q.format === 'mcq' || q.format === 'multi_select'
                ? (q.options || []).filter((o) => o.trim())
                : undefined,
        })),
      });
      onNotify('Assessment created and ready to assign.');
      setBuilderOpen(false);
      resetBuilder();
      load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save assessment.');
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget) return;
    try {
      const res = await api.adminAssignAssessment(assignTarget.id, {
        targetMode,
        userIds: chosenUserIds,
        department: chosenDept || undefined,
        careerGoalId: chosenCareerId || undefined,
        dueDate: dueDate || undefined,
        priority,
        instructions: assignInstructions || undefined,
        notifyImmediately: true,
      });
      onNotify(`Assigned "${assignTarget.title}" to ${res.assignments.length} learner(s) and sent in-app notification(s).`);
      setAssignTarget(null);
      setChosenUserIds([]);
      setDueDate('');
      setAssignInstructions('');
      load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Assignment failed.');
    }
  };

  const handleLifecycleAction = async (
    assignmentId: string,
    action: 'extend_deadline' | 'reopen_attempt' | 'cancel' | 'send_reminder',
  ) => {
    try {
      if (action === 'extend_deadline') {
        const next = new Date();
        next.setDate(next.getDate() + 7);
        await api.adminAssignmentAction(assignmentId, {
          action,
          newDueDate: next.toISOString(),
          reason: 'Extended by 7 days',
        });
        onNotify('Deadline extended by 7 days.');
      } else if (action === 'reopen_attempt') {
        await api.adminAssignmentAction(assignmentId, {
          action,
          extraAttempts: 1,
          reason: 'Additional attempt granted',
        });
        onNotify('Reopened with +1 attempt and learner notified.');
      } else if (action === 'send_reminder') {
        await api.adminAssignmentAction(assignmentId, {
          action,
          reason: 'Friendly reminder to complete your assigned assessment.',
        });
        onNotify('Reminder notification sent.');
      } else {
        await api.adminAssignmentAction(assignmentId, {
          action,
          reason: 'Cancelled by administrator',
        });
        onNotify('Assignment cancelled.');
      }
      load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const updateQuestion = (idx: number, patch: Partial<AdminAssessmentQuestion>) => {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-xl text-slate-900 dark:text-slate-100">
            Assessment Management
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Create skill assessments or reassessments, assign to learners, and manage deadlines.
          </p>
        </div>
        <button
          type="button"
          onClick={() => { resetBuilder(); setBuilderOpen(true); }}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Create Assessment
        </button>
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1">
        <button
          type="button"
          onClick={() => setTab('catalog')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'catalog' ? 'bg-blue-700 text-white' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          Assessment Library ({assessments.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('assignments')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'assignments' ? 'bg-blue-700 text-white' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          Assigned Lifecycle ({assignments.length})
        </button>
      </div>

      {tab === 'catalog' ? (
        loading && assessments.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">Loading assessments...</p>
        ) : assessments.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              No custom assessments created yet. Create your first skill test or reassessment to assign to learners.
            </p>
            <button
              type="button"
              onClick={() => { resetBuilder(); setBuilderOpen(true); }}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 text-white cursor-pointer"
            >
              Create Assessment
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {assessments.map((asm) => (
              <div
                key={asm.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                      {asm.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {asm.difficulty} · {asm.questions.length} question(s) · {asm.totalMarks} marks · Pass {asm.passingScore}%
                    </p>
                  </div>
                  {asm.isReassessment && (
                    <span className="text-[11px] px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-medium">
                      Reassessment
                    </span>
                  )}
                </div>
                {asm.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-300">{asm.description}</p>
                )}
                <div className="flex flex-wrap gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <span>Assigned: <strong className="text-slate-900 dark:text-slate-100">{asm.assignedCount}</strong></span>
                  <span>Pending: <strong className="text-amber-700 dark:text-amber-400">{asm.pendingCount}</strong></span>
                  <span>Review: <strong className="text-blue-700 dark:text-blue-400">{asm.underReviewCount}</strong></span>
                  <span>Evaluated: <strong className="text-emerald-700 dark:text-emerald-400">{asm.evaluatedCount}</strong></span>
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setAssignTarget(asm);
                      setTargetMode('individual');
                      setChosenUserIds(allUsers.filter((u) => u.role === 'student').slice(0, 1).map((u) => u.id));
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Assign to Learners
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Assessment</th>
                <th className="px-4 py-3 font-medium">Learner</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Attempts</th>
                <th className="px-4 py-3 font-medium">Due</th>
                <th className="px-4 py-3 font-medium text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {assignments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                    No assignments yet.
                  </td>
                </tr>
              ) : (
                assignments.map((asg) => (
                  <tr key={asg.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{asg.assessmentTitle}</p>
                      <p className="text-[11px] text-slate-500">Priority: {asg.priority}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{asg.learnerName}</p>
                      <p className="text-slate-500">{asg.learnerEmail}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium">
                        {asg.status}{asg.latestScorePercent !== undefined ? ` (${asg.latestScorePercent}%)` : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {asg.attemptsUsed}/{asg.maxAttempts}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {asg.dueDate ? asg.dueDate.slice(0, 10) : 'Flexible'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          title="Send reminder"
                          onClick={() => handleLifecycleAction(asg.id, 'send_reminder')}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Extend deadline +7 days"
                          onClick={() => handleLifecycleAction(asg.id, 'extend_deadline')}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Reopen +1 attempt"
                          onClick={() => handleLifecycleAction(asg.id, 'reopen_attempt')}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                        {asg.status !== 'Cancelled' && (
                          <button
                            type="button"
                            title="Cancel assignment"
                            onClick={() => handleLifecycleAction(asg.id, 'cancel')}
                            className="p-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Assessment Builder Modal */}
      {builderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setBuilderOpen(false)} />
          <form
            onSubmit={handleSaveAssessment}
            className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 z-10 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-display font-bold text-lg text-slate-900 dark:text-slate-100">
                Create Skill Assessment
              </h3>
              <button type="button" onClick={() => setBuilderOpen(false)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Assessment title (e.g., Statistics Verification)"
                className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short description / objective"
                className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as 'Beginner' | 'Intermediate' | 'Advanced')}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
              <select
                value={selectedSkillIds[0] || ''}
                onChange={(e) => setSelectedSkillIds([e.target.value])}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {skills.map((s) => (
                  <option key={s.id} value={s.id}>Primary Skill: {s.name}</option>
                ))}
              </select>
              <label className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <span>Passing Score (%)</span>
                <input type="number" min={1} max={100} value={passingScore} onChange={(e) => setPassingScore(Number(e.target.value))} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
              </label>
              <label className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <span>Time Limit (minutes)</span>
                <input type="number" min={5} max={240} value={timeLimitMinutes} onChange={(e) => setTimeLimitMinutes(Number(e.target.value))} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
              </label>
            </div>

            <div className="flex flex-wrap gap-4 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={isReassessment} onChange={(e) => setIsReassessment(e.target.checked)} />
                Skill Reassessment Request
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={showFeedbackImmediately} onChange={(e) => setShowFeedbackImmediately(e.target.checked)} />
                Show Feedback Immediately
              </label>
            </div>

            {/* Questions */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                  Questions ({questions.length})
                </h4>
                <button
                  type="button"
                  onClick={() => setQuestions((q) => [...q, makeEmptyQuestion(selectedSkillIds[0] || skills[0]?.id || '')])}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Question
                </button>
              </div>

              {questions.map((q, idx) => (
                <div key={q.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Question #{idx + 1}
                    </span>
                    {questions.length > 1 && (
                      <button type="button" onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))} className="text-red-500 cursor-pointer">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={q.format}
                      onChange={(e) => updateQuestion(idx, { format: e.target.value as AdminQuestionFormat })}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                    >
                      {Object.entries(FORMAT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                    <select
                      value={q.skillId}
                      onChange={(e) => updateQuestion(idx, { skillId: e.target.value })}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                    >
                      {skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={q.marks}
                      onChange={(e) => updateQuestion(idx, { marks: Number(e.target.value) })}
                      placeholder="Marks"
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <textarea
                    required
                    rows={2}
                    value={q.prompt}
                    onChange={(e) => updateQuestion(idx, { prompt: e.target.value })}
                    placeholder="Enter question prompt..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                  />

                  {(q.format === 'mcq' || q.format === 'multi_select') && (
                    <div className="space-y-2">
                      {(q.options || ['', '', '', '']).map((opt, oIdx) => (
                        <div key={oIdx} className="flex items-center gap-2">
                          <input
                            type={q.format === 'mcq' ? 'radio' : 'checkbox'}
                            name={`q_correct_${idx}`}
                            checked={
                              q.format === 'mcq'
                                ? q.correctIndex === oIdx
                                : (q.correctIndices || []).includes(oIdx)
                            }
                            onChange={() => {
                              if (q.format === 'mcq') updateQuestion(idx, { correctIndex: oIdx });
                              else {
                                const curr = new Set(q.correctIndices || []);
                                if (curr.has(oIdx)) curr.delete(oIdx);
                                else curr.add(oIdx);
                                updateQuestion(idx, { correctIndices: [...curr] });
                              }
                            }}
                          />
                          <input
                            value={opt}
                            onChange={(e) => {
                              const next = [...(q.options || [])];
                              next[oIdx] = e.target.value;
                              updateQuestion(idx, { options: next });
                            }}
                            placeholder={`Option ${oIdx + 1}`}
                            className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {q.format === 'true_false' && (
                    <div className="flex gap-4 text-xs">
                      <label className="inline-flex items-center gap-1.5">
                        <input type="radio" name={`tf_${idx}`} checked={q.correctIndex === 0} onChange={() => updateQuestion(idx, { correctIndex: 0 })} />
                        Correct Answer: True
                      </label>
                      <label className="inline-flex items-center gap-1.5">
                        <input type="radio" name={`tf_${idx}`} checked={q.correctIndex === 1} onChange={() => updateQuestion(idx, { correctIndex: 1 })} />
                        Correct Answer: False
                      </label>
                    </div>
                  )}

                  {(q.format === 'scenario' || q.format === 'practical' || q.format === 'project') && (
                    <input
                      value={q.rubricGuide || ''}
                      onChange={(e) => updateQuestion(idx, { rubricGuide: e.target.value })}
                      placeholder="Evaluation rubric guidance for manual reviewer"
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button type="button" onClick={() => setBuilderOpen(false)} className="px-4 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer">
                Save Assessment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Assign Assessment Modal */}
      {assignTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setAssignTarget(null)} />
          <form
            onSubmit={handleAssignSubmit}
            className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 z-10 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-slate-100">
                  Assign: {assignTarget.title}
                </h3>
                <p className="text-xs text-slate-500">Existing learner roadmap progress is never erased.</p>
              </div>
              <button type="button" onClick={() => setAssignTarget(null)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-200">Target Audience</span>
                <select
                  value={targetMode}
                  onChange={(e) => setTargetMode(e.target.value as typeof targetMode)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="individual">Selected Individual / Users</option>
                  <option value="career">By Career Cohort</option>
                  <option value="department">By Department</option>
                  <option value="all_students">All Active Learners</option>
                </select>
              </label>

              {(targetMode === 'individual' || targetMode === 'users') && (
                <div className="max-h-40 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-lg p-2 space-y-1">
                  {allUsers.map((u) => (
                    <label key={u.id} className="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={chosenUserIds.includes(u.id)}
                        onChange={() =>
                          setChosenUserIds((prev) =>
                            prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id],
                          )
                        }
                      />
                      <span className="font-medium text-slate-800 dark:text-slate-200">{u.displayName}</span>
                      <span className="text-slate-400">({u.email})</span>
                    </label>
                  ))}
                </div>
              )}

              {targetMode === 'career' && (
                <select
                  value={chosenCareerId}
                  onChange={(e) => setChosenCareerId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {careers.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              )}

              {targetMode === 'department' && (
                <input
                  value={chosenDept}
                  onChange={(e) => setChosenDept(e.target.value)}
                  placeholder="Enter exact department name"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-200">Due Date (Optional)</span>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-200">Priority</span>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as AssignmentPriority)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="Low">Low</option>
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </label>
              </div>

              <textarea
                rows={2}
                value={assignInstructions}
                onChange={(e) => setAssignInstructions(e.target.value)}
                placeholder="Additional instructions (optional)"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAssignTarget(null)} className="px-4 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer">
                Assign & Notify
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
