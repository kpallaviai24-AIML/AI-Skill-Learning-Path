import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, X } from 'lucide-react';
import { api } from '../../api';
import type { AdminAssessment, AssessmentSubmission } from '../../types';

interface AdminResultsPageProps {
  onNotify: (msg: string) => void;
}

export function AdminResultsPage({ onNotify }: AdminResultsPageProps) {
  const [submissions, setSubmissions] = useState<AssessmentSubmission[]>([]);
  const [assessments, setAssessments] = useState<AdminAssessment[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [activeSub, setActiveSub] = useState<AssessmentSubmission | null>(null);
  const [scoresDraft, setScoresDraft] = useState<Record<string, { awardedMarks: number; reviewerComment: string }>>({});
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [subRes, asmRes] = await Promise.all([
        api.adminListSubmissions({ status: statusFilter }),
        api.adminListAssessments(),
      ]);
      setSubmissions(subRes.submissions);
      setAssessments(asmRes.assessments);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load submissions.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, onNotify]);

  useEffect(() => {
    load();
  }, [load]);

  const openEvaluation = (sub: AssessmentSubmission) => {
    setActiveSub(sub);
    const draft: Record<string, { awardedMarks: number; reviewerComment: string }> = {};
    for (const ans of sub.answers) {
      draft[ans.questionId] = {
        awardedMarks: ans.awardedMarks,
        reviewerComment: ans.reviewerComment || '',
      };
    }
    setScoresDraft(draft);
    setFeedback(sub.feedback || '');
  };

  const handleEvaluateSubmit = async () => {
    if (!activeSub) return;
    setSaving(true);
    try {
      const res = await api.adminEvaluateSubmission(activeSub.id, {
        questionScores: Object.entries(scoresDraft).map(([questionId, val]) => ({
          questionId,
          awardedMarks: Number(val.awardedMarks) || 0,
          reviewerComment: val.reviewerComment,
        })),
        feedback,
      });
      onNotify(
        `Evaluated "${res.submission.assessmentTitle}" (${res.submission.scorePercent}%). Skill evidence & roadmap updated.`,
      );
      setActiveSub(null);
      load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setSaving(false);
    }
  };

  const activeAssessment = activeSub ? assessments.find((a) => a.id === activeSub.assessmentId) : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-xl text-slate-900 dark:text-slate-100">
            Assessment Results & Manual Review
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Review learner submissions, grade scenario/practical items, and update verified skill evidence.
          </p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="all">All Statuses</option>
          <option value="Under Review">Pending Manual Review</option>
          <option value="Passed">Passed</option>
          <option value="Failed">Failed</option>
        </select>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Assessment</th>
              <th className="px-4 py-3 font-medium">Learner</th>
              <th className="px-4 py-3 font-medium">Score</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Submitted</th>
              <th className="px-4 py-3 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading && submissions.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                  Loading submissions...
                </td>
              </tr>
            ) : submissions.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                  No submissions found yet.
                </td>
              </tr>
            ) : (
              submissions.map((sub) => (
                <tr key={sub.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900 dark:text-slate-100">{sub.assessmentTitle}</p>
                    <p className="text-[11px] text-slate-500">Attempt #{sub.attemptNumber}</p>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-800 dark:text-slate-200">
                    {sub.learnerName}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {sub.totalMarksEarned}/{sub.totalMarksPossible} ({sub.scorePercent}%)
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`text-xs px-2 py-0.5 rounded font-medium ${
                        sub.status === 'Passed'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          : sub.status === 'Failed'
                            ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                            : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {sub.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {new Date(sub.submittedAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEvaluation(sub)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      {sub.requiresManualReview ? 'Evaluate' : 'Review'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {activeSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setActiveSub(null)} />
          <div className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 z-10 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-display font-bold text-lg text-slate-900 dark:text-slate-100">
                  Evaluate: {activeSub.assessmentTitle}
                </h3>
                <p className="text-xs text-slate-500">
                  Learner: {activeSub.learnerName} · Submitted {new Date(activeSub.submittedAt).toLocaleString()}
                </p>
              </div>
              <button type="button" onClick={() => setActiveSub(null)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {activeSub.answers.map((ans, idx) => {
                const q = activeAssessment?.questions.find((qq) => qq.id === ans.questionId);
                const draft = scoresDraft[ans.questionId] || { awardedMarks: ans.awardedMarks, reviewerComment: '' };
                return (
                  <div key={ans.questionId} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        Q{idx + 1}. {q?.prompt || ans.questionId}
                      </span>
                      <span className="text-slate-500 shrink-0">
                        {ans.autoGraded ? 'Auto-graded' : 'Manual review'} · Max {ans.maxMarks}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                      {ans.answerText !== undefined
                        ? ans.answerText || '(No text provided)'
                        : ans.selectedIndices
                          ? `Selected option(s): ${ans.selectedIndices.map((i) => q?.options?.[i] || `#${i + 1}`).join(', ')}`
                          : ans.selectedIndex !== undefined && ans.selectedIndex >= 0
                            ? q?.options?.[ans.selectedIndex] || `Option ${ans.selectedIndex + 1}`
                            : '(Unanswered)'}
                    </div>
                    {q?.rubricGuide && (
                      <p className="text-[11px] text-slate-500 italic">Rubric: {q.rubricGuide}</p>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <label className="space-y-1">
                        <span className="text-slate-600 dark:text-slate-300">Awarded Marks</span>
                        <input
                          type="number"
                          min={0}
                          max={ans.maxMarks}
                          value={draft.awardedMarks}
                          onChange={(e) =>
                            setScoresDraft((prev) => ({
                              ...prev,
                              [ans.questionId]: { ...draft, awardedMarks: Number(e.target.value) },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                        />
                      </label>
                      <label className="sm:col-span-2 space-y-1">
                        <span className="text-slate-600 dark:text-slate-300">Reviewer Comment</span>
                        <input
                          value={draft.reviewerComment}
                          onChange={(e) =>
                            setScoresDraft((prev) => ({
                              ...prev,
                              [ans.questionId]: { ...draft, reviewerComment: e.target.value },
                            }))
                          }
                          placeholder="Optional note for this answer"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="space-y-1.5 text-xs">
              <label className="font-medium text-slate-700 dark:text-slate-200">Overall Evaluator Feedback</label>
              <textarea
                rows={3}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Summarize strengths, gaps, and next steps for the learner..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            {activeSub.skillImpact && activeSub.skillImpact.length > 0 && (
              <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs space-y-1">
                <p className="font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Skill & Roadmap Impact Recorded
                </p>
                {activeSub.roadmapAdaptationSummary && (
                  <p className="text-emerald-700 dark:text-emerald-300">{activeSub.roadmapAdaptationSummary}</p>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button type="button" onClick={() => setActiveSub(null)} className="px-4 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer">
                Close
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleEvaluateSubmit}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Saving Evaluation...' : 'Finalize Evaluation & Update Skill Profile'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
